<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentResource;
use App\Models\Client;
use App\Models\Document;
use App\Models\Expense;
use App\Support\BillingProfile;
use App\Models\Payment;
use App\Support\ClientScope;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * What was billed and what came in, by month and by client, with a CSV for
 * the accountant.
 *
 * Expenses are the MAD paid out, with the VAT inside each. The headline
 * figures are in MAD, the currency expenses are kept in; other currencies
 * stay in the rows below and are flagged.
 *
 * Billed = issued invoices by issue date, less issued credit notes.
 * Collected = payments by the day the money arrived. Cancelled invoices
 * count in neither. Amounts are centimes summed as integers, grouped by
 * currency, like the figures on Today.
 */
class ReportController extends Controller
{
    /** @return array{0: Carbon, 1: Carbon} */
    private function range(Request $request): array
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'client_id' => ['nullable', 'integer'],
        ]);

        $to = isset($data['to']) ? Carbon::parse($data['to'])->endOfDay() : now()->endOfMonth();
        $from = isset($data['from']) ? Carbon::parse($data['from'])->startOfDay() : $to->copy()->subMonthsNoOverflow(11)->startOfMonth();

        return [$from, $to];
    }

    private function documents(Request $request, Carbon $from, Carbon $to)
    {
        return ClientScope::apply(Document::query(), $request->user(), 'client_id', null, 'money')
            ->whereIn('type', ['invoice', 'credit_note'])
            ->where('status', 'sent')
            ->whereBetween('issue_date', [$from->toDateString(), $to->toDateString()])
            ->when($request->filled('client_id'), fn ($q) => (string) $request->query('client_id') === '0'
                ? $q->whereNull('client_id')
                : $q->where('client_id', (int) $request->query('client_id')))
            ->with('items', 'client:id,name');
    }

    private function payments(Request $request, Carbon $from, Carbon $to)
    {
        return Payment::query()
            ->whereBetween('paid_on', [$from->toDateString(), $to->toDateString()])
            ->whereHas('document', fn ($q) => ClientScope::apply($q, $request->user(), 'client_id', null, 'money')
                ->where('type', 'invoice')
                ->where('status', '!=', 'cancelled')
                ->when($request->filled('client_id'), fn ($q2) => (string) $request->query('client_id') === '0'
                    ? $q2->whereNull('client_id')
                    : $q2->where('client_id', (int) $request->query('client_id'))))
            ->with('document.items');
    }

    /**
     * The headline figures for a stretch, in MAD centimes.
     *
     * @return array<string, int>
     */
    private function totals(Request $request, Carbon $from, Carbon $to): array
    {
        $t = ['billed' => 0, 'collected' => 0, 'expenses' => 0, 'team' => 0, 'tva_collected' => 0, 'tva_paid' => 0];

        foreach ($this->documents($request, $from, $to)->where('currency', 'MAD')->get() as $doc) {
            $sign = $doc->type === 'credit_note' ? -1 : 1;
            $t['billed'] += $sign * $doc->totalCentimes();
        }

        foreach ($this->payments($request, $from, $to)->get() as $payment) {
            $doc = $payment->document;
            if (($doc?->currency ?? 'MAD') !== 'MAD') {
                continue;
            }
            $paid = (int) round((float) $payment->amount * 100);
            $t['collected'] += $paid;
            // The VAT inside what came in: the invoice's share of VAT, pro rata.
            $total = $doc?->totalCentimes() ?? 0;
            if ($total > 0) {
                $t['tva_collected'] += (int) round($paid * $doc->tvaCentimes() / $total);
            }
        }

        // Shares paid out to the team: collected from the client, then passed on.
        foreach (\App\Support\TeamPayouts::between($request->user(), $from, $to) as $payout) {
            if ($payout->currency === 'MAD' && (! $request->filled('client_id') || (int) $request->query('client_id') === $payout->client_id)) {
                $t['team'] += $payout->amount_c;
            }
        }

        $registered = self::registered();
        foreach (Expense::query()->whereBetween('spent_on', [$from->toDateString(), $to->toDateString()])->get() as $e) {
            $t['expenses'] += $e->amountCentimes();
            // Only a VAT-registered business can take VAT off; otherwise it is part of the cost.
            if ($registered) {
                $t['tva_paid'] += $e->deductibleTvaCentimes();
            }
        }

        return $t;
    }

    /** VAT registered: the VAT rate in Settings > Invoicing is above zero. */
    private static function registered(): bool
    {
        return (float) (BillingProfile::current()['tva_rate'] ?? 0) > 0;
    }

    /** What clients still owe now, in MAD centimes: issued invoices, all time. */
    private function owedNow(Request $request): int
    {
        return ClientScope::apply(Document::query(), $request->user(), 'client_id', null, 'money')
            ->where('type', 'invoice')->where('status', 'sent')->where('currency', 'MAD')
            ->with('items', 'payments')
            ->get()
            ->sum(fn (Document $d) => $d->balanceCentimes());
    }

    /** The money-out side: by month, by category, and the VAT inside it. */
    private function expenseBlock(Carbon $from, Carbon $to): array
    {
        $rows = Expense::query()->whereBetween('spent_on', [$from->toDateString(), $to->toDateString()])->get();
        $total = $rows->sum(fn (Expense $e) => $e->amountCentimes());

        $months = $rows->groupBy(fn (Expense $e) => $e->spent_on->format('Y-m'))
            ->map(fn ($g, $m) => ['month' => $m, 'amount' => DocumentResource::amount($g->sum(fn (Expense $e) => $e->amountCentimes()))])
            ->sortKeys()->values();

        $cats = $rows->groupBy('category')
            ->map(fn ($g, $c) => [
                'category' => $c,
                'label' => Expense::CATEGORIES[$c] ?? $c,
                'amount' => DocumentResource::amount($g->sum(fn (Expense $e) => $e->amountCentimes())),
                'cents' => $g->sum(fn (Expense $e) => $e->amountCentimes()),
                'count' => $g->count(),
            ])
            ->sortByDesc('cents')->values()
            ->map(fn (array $c) => [
                ...collect($c)->except('cents')->all(),
                'share' => $total > 0 ? round($c['cents'] * 100 / $total, 1) : 0,
            ]);

        return ['by_month' => $months, 'by_category' => $cats];
    }

    /** One line per issued document behind a month or a client. */
    public function lines(Request $request): JsonResponse
    {
        $request->validate(['month' => ['nullable', 'regex:/^\d{4}-\d{2}$/']]);
        [$from, $to] = $this->range($request);
        $month = $request->query('month');

        $rows = $this->documents($request, $from, $to)
            ->when($month, fn ($q, $m) => $q->where('issue_date', '>=', $m.'-01')
                ->where('issue_date', '<=', Carbon::parse($m.'-01')->endOfMonth()->toDateString()))
            ->with('payments')
            ->orderBy('issue_date')->orderBy('id')->get();

        return response()->json(['data' => $rows->map(function (Document $d) {
            $sign = $d->type === 'credit_note' ? -1 : 1;

            return [
                'id' => $d->id,
                'number' => $d->number,
                'type' => $d->type,
                'client_id' => $d->client_id,
                'client' => (string) ($d->client?->name ?? ''),
                'issue_date' => $d->issue_date?->toDateString(),
                'currency' => (string) $d->currency,
                'total' => DocumentResource::amount($sign * $d->totalCentimes()),
                'balance' => DocumentResource::amount($d->type === 'invoice' ? $d->balanceCentimes() : 0),
            ];
        })->values()]);
    }

    public function revenue(Request $request): JsonResponse
    {
        [$from, $to] = $this->range($request);

        $months = [];
        $clients = [];
        $add = function (array &$bucket, string $key, string $currency, string $field, int $centimes) {
            $bucket[$key][$currency] ??= ['billed' => 0, 'collected' => 0];
            $bucket[$key][$currency][$field] += $centimes;
        };

        foreach ($this->documents($request, $from, $to)->get() as $doc) {
            $sign = $doc->type === 'credit_note' ? -1 : 1;
            $cents = $sign * $doc->totalCentimes();
            $add($months, $doc->issue_date->format('Y-m'), (string) $doc->currency, 'billed', $cents);
            $add($clients, (string) $doc->client_id, (string) $doc->currency, 'billed', $cents);
        }

        foreach ($this->payments($request, $from, $to)->get() as $payment) {
            $cents = (int) round((float) $payment->amount * 100);
            $currency = (string) ($payment->document?->currency ?? 'MAD');
            $add($months, $payment->paid_on->format('Y-m'), $currency, 'collected', $cents);
            $add($clients, (string) $payment->document->client_id, $currency, 'collected', $cents);
        }

        $names = Client::query()->whereIn('id', array_keys($clients))->pluck('name', 'id');

        $flatten = fn (array $bucket, callable $label) => collect($bucket)
            ->flatMap(fn (array $byCurrency, string $key) => collect($byCurrency)->map(fn (array $sums, string $currency) => [
                ...$label($key),
                'currency' => $currency,
                'billed' => DocumentResource::amount($sums['billed']),
                'collected' => DocumentResource::amount($sums['collected']),
            ])->values())
            ->values();

        $now = $this->totals($request, $from, $to);
        $days = (int) $from->copy()->startOfDay()->diffInDays($to->copy()->startOfDay()) + 1;
        $prevTo = $from->copy()->subDay()->endOfDay();
        $prevFrom = $prevTo->copy()->subDays($days - 1)->startOfDay();
        $before = $this->totals($request, $prevFrom, $prevTo);
        $amt = fn (int $c) => DocumentResource::amount($c);

        $otherCurrencies = collect($months)->flatMap(fn (array $byCurrency) => array_keys($byCurrency))
            ->reject(fn ($c) => $c === 'MAD')->unique()->values();

        return response()->json(['data' => [
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'summary' => [
                'currency' => 'MAD',
                'billed' => $amt($now['billed']),
                'collected' => $amt($now['collected']),
                'expenses' => $amt($now['expenses']),
                // Shares paid out to the team in this stretch: not the agency's money.
                'team_paid' => $amt($now['team']),
                // What the agency keeps of what came in.
                'kept' => $amt($now['collected'] - $now['team']),
                // Cash view. When VAT applies it is left out of both sides.
                'profit' => $amt($now['collected'] - $now['tva_collected'] - $now['team'] - ($now['expenses'] - $now['tva_paid'])),
                'registered' => self::registered(),
                'owed' => $amt($this->owedNow($request)),
                'tva_collected' => $amt($now['tva_collected']),
                'tva_paid' => $amt($now['tva_paid']),
                'tva_due' => $amt($now['tva_collected'] - $now['tva_paid']),
                'previous' => [
                    'from' => $prevFrom->toDateString(),
                    'to' => $prevTo->toDateString(),
                    'billed' => $amt($before['billed']),
                    'collected' => $amt($before['collected']),
                    'expenses' => $amt($before['expenses']),
                    'team_paid' => $amt($before['team']),
                    'kept' => $amt($before['collected'] - $before['team']),
                ],
                'other_currencies' => $otherCurrencies,
            ],
            'expenses' => $this->expenseBlock($from, $to),
            'by_month' => $flatten($months, fn ($m) => ['month' => $m])->sortBy('month')->values(),
            'by_client' => $flatten($clients, fn ($id) => ['client_id' => (int) $id, 'client' => $id === '' ? '' : (string) ($names[$id] ?? '')])
                ->sortBy('client')->values(),
        ]]);
    }

    /** Every issued invoice and credit note in the range, one row each. */
    public function export(Request $request): StreamedResponse
    {
        [$from, $to] = $this->range($request);
        $rows = $this->documents($request, $from, $to)->orderBy('issue_date')->orderBy('id')->get();

        $name = 'invoices-'.$from->toDateString().'-'.$to->toDateString().'.csv';

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            // The byte-order mark lets Excel read the accents correctly.
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['number', 'type', 'issue_date', 'due_date', 'client', 'currency', 'subtotal', 'tva', 'total', 'paid', 'credited', 'balance', 'status']);

            foreach ($rows as $doc) {
                $doc->loadMissing('payments');
                $sign = $doc->type === 'credit_note' ? -1 : 1;
                fputcsv($out, [
                    self::safe($doc->number),
                    $doc->type,
                    $doc->issue_date?->toDateString(),
                    $doc->due_date?->toDateString(),
                    self::safe($doc->client?->name),
                    $doc->currency,
                    DocumentResource::amount($sign * $doc->subtotalCentimes()),
                    DocumentResource::amount($sign * $doc->tvaCentimes()),
                    DocumentResource::amount($sign * $doc->totalCentimes()),
                    DocumentResource::amount($doc->paidCentimes()),
                    DocumentResource::amount($doc->creditedCentimes()),
                    DocumentResource::amount($doc->type === 'invoice' ? $doc->balanceCentimes() : 0),
                    $doc->status,
                ]);
            }

            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** A cell that starts like a formula would run in a spreadsheet. */
    private static function safe(?string $value): string
    {
        $value = (string) $value;

        return $value !== '' && in_array($value[0], ['=', '+', '-', '@'], true) ? "'".$value : $value;
    }
}
