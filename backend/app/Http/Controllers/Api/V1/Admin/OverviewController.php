<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentResource;
use App\Models\Client;
use App\Models\Document;
use App\Models\Engagement;
use App\Models\Lead;
use App\Models\Payment;
use App\Models\Task;
use App\Models\User;
use App\Services\RetainerBilling;
use App\Support\ClientScope;
use App\Support\InvoicingSettings;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * The first screen: what needs doing, and what is owed.
 *
 * One request, because a dashboard that fires eight is a dashboard that
 * loads in pieces over a connection like this one. The sums are done in
 * PHP over eager-loaded rows rather than in SQL: the same centime
 * arithmetic the invoice itself uses, so the figure here and the figure on
 * the document can never drift apart. That is affordable while the agency
 * has tens of invoices, and would not be at tens of thousands.
 */
class OverviewController extends Controller
{
    private ?User $viewer = null;

    /** Limits a query to the clients the viewer may reach. */
    private function scope(Builder $query, string $column = 'client_id', ?string $area = null): Builder
    {
        // Tasks and works can be picked one by one, so their items count too.
        return ClientScope::apply($query, $this->viewer, $column, null, $area, 1, in_array($area, ['tasks', 'work'], true) && $column === 'client_id');
    }

    public function __invoke(Request $request): JsonResponse
    {
        $now = Carbon::now();
        $user = $request->user();
        $this->viewer = $user;
        $money = $user->can('money.view');

        // A section the viewer may not see is null, not empty: the page hides
        // it instead of saying there is nothing there.
        return response()->json([
            'data' => [
                'money' => $money ? $this->money($now) : null,
                'unbilled' => $money ? $this->unbilledMonths($now) : null,
                'overdue' => $money ? $this->overdue($now) : null,
                'drafts' => $money ? $this->drafts() : null,
                'tasks' => $user->can('tasks.view') ? $this->tasksDue($now) : null,
                'leads' => $user->can('leads.view') ? $this->leads() : null,
                'counts' => $user->can('clients.view') ? $this->counts() : null,
                'as_of' => $now->toIso8601String(),
            ],
        ]);
    }

    /**
     * Money, grouped by currency.
     *
     * Grouped because adding dirhams to euros gives a number that is true
     * of nothing. Almost always there is one row.
     *
     * @return array<int, array<string, mixed>>
     */
    private function money(Carbon $now): array
    {
        $invoices = $this->scope(Document::query(), 'client_id', 'money')
            ->where('type', 'invoice')
            ->whereIn('status', ['sent'])
            ->with('items', 'payments')
            ->get();

        $totals = [];
        $add = function (string $currency, string $key, int $centimes) use (&$totals) {
            $totals[$currency] ??= ['outstanding' => 0, 'overdue' => 0, 'paid_this_month' => 0, 'recurring' => 0, 'came_in' => 0, 'team_paid' => 0];
            $totals[$currency][$key] += $centimes;
        };

        foreach ($invoices as $invoice) {
            $due = $invoice->balanceCentimes();

            if ($due <= 0) {
                continue;
            }

            $add($invoice->currency, 'outstanding', $due);

            if ($invoice->due_date !== null && $invoice->due_date->isBefore($now->copy()->startOfDay())) {
                $add($invoice->currency, 'overdue', $due);
            }
        }

        // Paid this month is about when the money arrived, not when the
        // invoice was written: it is the answer to "what came in".
        $payments = Payment::query()
            ->whereHas('document', fn ($q) => $this->scope($q, 'client_id', 'money')
                ->where('type', 'invoice')
                ->where('status', '!=', 'cancelled'))
            ->whereBetween('paid_on', [$now->copy()->startOfMonth(), $now->copy()->endOfMonth()])
            ->with('document:id,currency')
            ->get();

        foreach ($payments as $payment) {
            $cents = (int) round((float) $payment->amount * 100);
            $currency = (string) ($payment->document?->currency ?? 'MAD');
            // came_in: everything the clients paid. paid_this_month: what the agency keeps.
            $add($currency, 'came_in', $cents);
            $add($currency, 'paid_this_month', $cents);
        }

        // A share paid out to the team this month left again: it is not the agency's money.
        foreach (\App\Support\TeamPayouts::between($this->viewer, $now->copy()->startOfMonth(), $now->copy()->endOfMonth()) as $payout) {
            $add($payout->currency, 'team_paid', $payout->amount_c);
            $add($payout->currency, 'paid_this_month', -$payout->amount_c);
        }

        // What comes in every month if nothing changes.
        $retainers = $this->scope(Engagement::query(), 'client_id', 'money')
            ->where('billing', 'monthly')
            ->running()
            ->with('client:id,currency')
            ->get();

        foreach ($retainers as $retainer) {
            $add(
                (string) ($retainer->client?->currency ?? 'MAD'),
                'recurring',
                (int) round((float) ($retainer->budget ?? 0) * 100),
            );
        }

        /*
         * A day with no invoices still needs the shape of the page: four
         * zeroes say "nothing yet", an empty space says the page is
         * broken. The currency comes from the clients, or the default.
         */
        if ($totals === []) {
            $currency = (string) (Client::query()->value('currency') ?? 'MAD');
            $totals[$currency] = ['outstanding' => 0, 'overdue' => 0, 'paid_this_month' => 0, 'recurring' => 0, 'came_in' => 0, 'team_paid' => 0];
        }

        return collect($totals)
            ->map(fn (array $sums, string $currency) => [
                'currency' => $currency,
                ...collect($sums)->map(fn (int $c) => DocumentResource::amount($c))->all(),
            ])
            ->values()
            ->all();
    }

    /**
     * Months of a retainer that are to be paid and have not been invoiced.
     *
     * A month still running is not missing an invoice: it joins the list the
     * day it is due. Work done for free (a price of 0) never owes one; work
     * with no price at all stays, so that the price gets written.
     *
     * Looks back six months and no further: a year-old gap is not
     * something a reminder on a dashboard is going to fix, and a list that
     * grows forever stops being read.
     *
     * @return array<int, array<string, mixed>>
     */
    private function unbilledMonths(Carbon $now): array
    {
        $retainers = $this->scope(Engagement::query(), 'client_id', 'money')
            ->where('billing', 'monthly')
            ->whereIn('status', RetainerBilling::BILLABLE_STATUSES)
            ->where(fn (Builder $q) => $q->whereNull('budget')->orWhere('budget', '>', 0))
            ->with('client:id,name,currency')
            ->get();

        // A cancelled invoice does not count: that month is owed again.
        $billed = RetainerBilling::billedKeys($retainers->pluck('id'));
        $lookback = (int) InvoicingSettings::get('unbilled_lookback_months');
        $out = [];

        foreach ($retainers as $retainer) {
            foreach (RetainerBilling::months($retainer, $now, $lookback) as $month) {
                if (! RetainerBilling::isDue($retainer, $month, $now)
                    || $billed->has($retainer->id.'|'.$month->toDateString())) {
                    continue;
                }

                $worth = RetainerBilling::amountFor($retainer, $month);

                $out[] = [
                    'engagement_id' => $retainer->id,
                    'client_id' => $retainer->client_id,
                    'client' => (string) ($retainer->client?->name ?? ''),
                    'title' => (string) $retainer->title,
                    'period' => $month->toDateString(),
                    'amount' => $retainer->budget !== null ? DocumentResource::amount($worth['amount']) : null,
                    'prorated' => $worth['prorated'],
                    'currency' => (string) ($retainer->client?->currency ?? 'MAD'),
                ];
            }
        }

        // Oldest first: the month you forgot matters more than this one.
        usort($out, fn ($a, $b) => $a['period'] <=> $b['period']);

        return $out;
    }

    /** @return array<int, array<string, mixed>> */
    private function overdue(Carbon $now): array
    {
        return $this->scope(Document::query(), 'client_id', 'money')
            ->where('type', 'invoice')
            ->where('status', 'sent')
            ->whereNotNull('due_date')
            ->whereDate('due_date', '<', $now->toDateString())
            ->with('items', 'payments', 'client:id,name')
            ->get()
            ->filter(fn (Document $d) => $d->balanceCentimes() > 0)
            ->map(fn (Document $d) => [
                'id' => $d->id,
                'number' => $d->number,
                'client_id' => $d->client_id,
                'client' => (string) ($d->client?->name ?? ''),
                'due_date' => $d->due_date?->toDateString(),
                'days_late' => $d->due_date ? $d->due_date->diffInDays($now->copy()->startOfDay()) : 0,
                'due' => DocumentResource::amount($d->balanceCentimes()),
                'currency' => (string) $d->currency,
            ])
            ->sortByDesc('days_late')
            ->values()
            ->all();
    }

    /**
     * Open tasks that are late or due within the week, across every
     * client. Undated tasks are left out on purpose: they are "some day",
     * and a list that includes some day never gets short enough to finish.
     *
     * @return array<int, array<string, mixed>>
     */
    private function tasksDue(Carbon $now): array
    {
        $today = $now->copy()->startOfDay();
        $open = fn () => $this->scope(Task::query(), 'client_id', 'tasks')
            ->whereNull('done_at')
            ->whereNotNull('due_on');

        // Asked apart, so a long pile of late tasks cannot push this week off the list.
        $late = $open()->whereDate('due_on', '<', $today->toDateString());
        $ahead = $open()
            ->whereDate('due_on', '>=', $today->toDateString())
            ->whereDate('due_on', '<=', $today->copy()->addDays(7)->toDateString());

        return $this->taskRows($late, $today)->concat($this->taskRows($ahead, $today))->all();
    }

    /** @return \Illuminate\Support\Collection<int, array<string, mixed>> */
    private function taskRows(Builder $query, Carbon $today): \Illuminate\Support\Collection
    {
        return $query
            ->with('engagement:id,title', 'client:id,name')
            ->orderBy('due_on')
            // Within a day, the urgent ones first.
            ->orderByRaw("case priority when 'high' then 0 when 'normal' then 1 else 2 end")
            ->orderBy('id')
            ->limit(50)
            ->get()
            ->toBase()
            ->map(fn (Task $task) => [
                'id' => $task->id,
                'title' => (string) $task->title,
                'due_on' => $task->due_on->toDateString(),
                // Negative when late, zero today, positive ahead.
                'days' => (int) $today->diffInDays($task->due_on, false),
                'status' => (string) $task->status,
                'priority' => (string) $task->priority,
                'progress' => (int) $task->progress,
                // All three may be empty: a task can stand on its own.
                'engagement_id' => $task->engagement_id,
                'work' => $task->engagement?->title,
                'client_id' => $task->client_id,
                'client' => $task->client?->name,
            ]);
    }

    /** Written but never sent — the pile that quietly costs money. */
    private function drafts(): array
    {
        return $this->scope(Document::query(), 'client_id', 'money')
            ->where('status', 'draft')
            ->with('items', 'client:id,name')
            ->latest('id')
            ->get()
            ->map(fn (Document $d) => [
                'id' => $d->id,
                'type' => (string) $d->type,
                'auto' => (bool) $d->auto_generated,
                'client_id' => $d->client_id,
                'client' => (string) ($d->client?->name ?? ''),
                'subject' => $d->subject,
                'total' => DocumentResource::amount($d->totalCentimes()),
                'currency' => (string) $d->currency,
                'created_at' => $d->created_at?->toIso8601String(),
            ])
            ->all();
    }

    /** @return array<string, mixed> */
    private function leads(): array
    {
        return [
            'unread' => Lead::whereNull('read_at')->count(),
            'recent' => Lead::query()
                ->latest()
                ->limit(5)
                ->get(['id', 'name', 'company', 'status', 'read_at', 'created_at'])
                ->map(fn (Lead $lead) => [
                    'id' => $lead->id,
                    'name' => (string) $lead->name,
                    'company' => $lead->company,
                    'status' => (string) $lead->status,
                    'is_read' => $lead->read_at !== null,
                    'created_at' => $lead->created_at?->toIso8601String(),
                ])
                ->all(),
        ];
    }

    /** @return array<string, int> */
    private function counts(): array
    {
        return [
            'clients' => $this->scope(Client::query(), 'id', 'work')->count(),
            // Without an ICE a Moroccan invoice is not compliant, so this
            // is the one missing field worth counting.
            'clients_without_ice' => $this->scope(Client::query(), 'id', 'work')->where(fn ($q) => $q->whereNull('ice')->orWhere('ice', ''))->count(),
            'active_work' => $this->scope(Engagement::query(), 'client_id', 'work')->running()->count(),
            'planned_work' => $this->scope(Engagement::query(), 'client_id', 'work')->where('status', 'planned')->count(),
        ];
    }
}
