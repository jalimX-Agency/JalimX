<?php

namespace App\Services;

use App\Models\Document;
use App\Models\Engagement;
use App\Support\BillingProfile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Which months of a retainer are owed, what each is worth, and the draft
 * invoice for one.
 *
 * One place, because the dashboard list, the monthly generator and the
 * "bill this month" button must agree on every one of those answers.
 */
class RetainerBilling
{
    /** Retainers that can owe a month: running ones, and ones that ended. */
    public const BILLABLE_STATUSES = ['active', 'done'];

    /**
     * The months (first days) this retainer owes an invoice for, from its
     * first to `$through`, never earlier than `$lookback` months back.
     *
     * A month is owed when its cycle has a day inside the retainer's life:
     * not before it started, not after it ended.
     *
     * @return list<Carbon>
     */
    public static function months(Engagement $retainer, Carbon $through, int $lookback): array
    {
        $through = $through->copy()->startOfMonth();
        $floor = $through->copy()->subMonthsNoOverflow(max(0, $lookback - 1));

        // With a start date the first cycle closes a month later (see
        // Engagement::billingCycle); without one, months are calendar
        // months and the retainer's first is the one it was written in.
        $first = $retainer->starts_on
            ? $retainer->starts_on->copy()->startOfMonth()->addMonthNoOverflow()
            : ($retainer->created_at ?? $through)->copy()->startOfMonth();

        $from = $first->greaterThan($floor) ? $first : $floor;
        $out = [];

        for ($month = $from->copy(); $month->lessThanOrEqualTo($through); $month->addMonthNoOverflow()) {
            $cycle = $retainer->billingCycle($month);

            if ($retainer->ends_on && $retainer->ends_on->lt($cycle['start'])) {
                break;
            }

            $out[] = $month->copy();
        }

        return $out;
    }

    /**
     * True once a month is to be paid: when its cycle closes, when it
     * opens for a retainer paid in advance, or as soon as the work ended.
     */
    public static function isDue(Engagement $retainer, Carbon $month, Carbon $now): bool
    {
        $today = $now->copy()->startOfDay();

        return $retainer->billingCycle($month)['due']->lte($today)
            || ($retainer->ends_on && $retainer->ends_on->lt($today));
    }

    /**
     * What a month is worth in centimes, and the days it covers.
     *
     * A retainer that ends inside a cycle is billed for the days it ran:
     * budget x days run / days in the cycle, rounded to the centime.
     *
     * @return array{amount: int, days: int, of: int, prorated: bool}
     */
    public static function amountFor(Engagement $retainer, Carbon $month): array
    {
        $budget = (int) round((float) ($retainer->budget ?? 0) * 100);
        $cycle = $retainer->billingCycle($month);
        $of = (int) $cycle['start']->diffInDays($cycle['end']) + 1;

        if ($retainer->ends_on && $retainer->ends_on->lt($cycle['end'])) {
            $days = max(1, (int) $cycle['start']->diffInDays($retainer->ends_on) + 1);

            return ['amount' => (int) round($budget * $days / $of), 'days' => $days, 'of' => $of, 'prorated' => true];
        }

        return ['amount' => $budget, 'days' => $of, 'of' => $of, 'prorated' => false];
    }

    /** The invoice line for a month: the title, the dates, the prorata. */
    public static function lineFor(Engagement $retainer, Carbon $month): array
    {
        $cycle = $retainer->billingCycle($month);
        $worth = self::amountFor($retainer, $month);

        $end = $worth['prorated'] ? $retainer->ends_on : $cycle['end'];
        $description = $retainer->title.' — du '.$cycle['start']->format('d/m/Y').' au '.$end->format('d/m/Y');

        if ($worth['prorated']) {
            $description .= " (prorata {$worth['days']}/{$worth['of']} jours)";
        }

        return [
            'position' => 0,
            'description' => $description,
            'quantity' => 1,
            'unit_price' => $worth['amount'] / 100,
        ];
    }

    /**
     * Months already covered by an invoice that is not cancelled.
     *
     * @return Collection<string, int> keyed "engagementId|YYYY-MM-DD"
     */
    public static function billedKeys(?Collection $engagementIds = null): Collection
    {
        $invoices = Document::query()
            ->where('type', 'invoice')
            ->where('status', '!=', 'cancelled')
            ->whereNotNull('engagement_id')
            ->when($engagementIds, fn ($q) => $q->whereIn('engagement_id', $engagementIds))
            ->get(['engagement_id', 'period', 'issue_date', 'due_date']);

        $engagements = Engagement::query()
            ->whereIn('id', $invoices->pluck('engagement_id')->unique())
            ->get()
            ->keyBy('id');

        $keys = [];

        foreach ($invoices as $invoice) {
            if ($invoice->period) {
                $keys[$invoice->engagement_id.'|'.$invoice->period->toDateString()] = true;
            }

            // Invoices written before the month key changed carry the old
            // key. They are still the same cycle: same dates.
            $engagement = $engagements->get($invoice->engagement_id);
            if ($engagement && $invoice->issue_date) {
                $base = $invoice->issue_date->copy()->startOfMonth();

                foreach ([-1, 0, 1, 2] as $shift) {
                    $month = $base->copy()->addMonthsNoOverflow($shift);
                    if (self::sameCycle($engagement, $month, $invoice)) {
                        $keys[$invoice->engagement_id.'|'.$month->toDateString()] = true;
                    }
                }
            }
        }

        return collect($keys);
    }

    /** True when the invoice carries the dates of this month's cycle. */
    public static function sameCycle(Engagement $retainer, Carbon $month, Document $invoice): bool
    {
        $cycle = $retainer->billingCycle($month->copy()->startOfMonth());

        return $invoice->issue_date
            && $invoice->due_date
            && $invoice->issue_date->toDateString() === $cycle['start']->toDateString()
            && $invoice->due_date->toDateString() === $cycle['due']->toDateString();
    }

    /**
     * The live invoice already covering this month of a retainer, if any:
     * same month key, or same dates.
     */
    public static function existingFor(Engagement $retainer, Carbon $month): ?Document
    {
        $month = $month->copy()->startOfMonth();

        return Document::query()
            ->where('type', 'invoice')
            ->where('status', '!=', 'cancelled')
            ->where('engagement_id', $retainer->id)
            ->get()
            ->first(fn (Document $d) => ($d->period && $d->period->isSameDay($month))
                || self::sameCycle($retainer, $month, $d));
    }

    /**
     * The draft invoice for one month of a retainer. Always a draft: the
     * numbering, the issue and the sending stay a person's decision.
     */
    public static function draftFor(Engagement $retainer, Carbon $month, bool $auto = false): Document
    {
        $month = $month->copy()->startOfMonth();
        $retainer->loadMissing('client');
        $profile = BillingProfile::current();
        $cycle = $retainer->billingCycle($month);

        return DB::transaction(function () use ($retainer, $month, $profile, $cycle, $auto) {
            $document = $retainer->client->documents()->create([
                'type' => 'invoice',
                'engagement_id' => $retainer->id,
                'status' => 'draft',
                'auto_generated' => $auto,
                'created_by' => $auto ? null : auth()->id(),
                'period' => $month->toDateString(),
                'issue_date' => $cycle['start']->toDateString(),
                'due_date' => $cycle['due']->toDateString(),
                'currency' => $retainer->client->currency,
                'tva_rate' => $profile['tva_rate'],
                'subject' => $retainer->title,
                'terms' => $profile['payment_terms'] ?: null,
            ]);

            $document->items()->create(self::lineFor($retainer, $month));

            return $document;
        });
    }
}
