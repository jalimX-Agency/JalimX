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
        return Document::query()
            ->where('type', 'invoice')
            ->whereNotNull('period')
            ->where('status', '!=', 'cancelled')
            ->when($engagementIds, fn ($q) => $q->whereIn('engagement_id', $engagementIds))
            ->get(['engagement_id', 'period'])
            ->map(fn (Document $d) => $d->engagement_id.'|'.$d->period->toDateString())
            ->flip();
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
