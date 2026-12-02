<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentResource;
use App\Models\Client;
use App\Models\Document;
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
        return ClientScope::apply(Document::query(), $request->user())
            ->whereIn('type', ['invoice', 'credit_note'])
            ->where('status', 'sent')
            ->whereBetween('issue_date', [$from->toDateString(), $to->toDateString()])
            ->when($request->query('client_id'), fn ($q, $id) => $q->where('client_id', $id))
            ->with('items', 'client:id,name');
    }

    private function payments(Request $request, Carbon $from, Carbon $to)
    {
        return Payment::query()
            ->whereBetween('paid_on', [$from->toDateString(), $to->toDateString()])
            ->whereHas('document', fn ($q) => ClientScope::apply($q, $request->user())
                ->where('type', 'invoice')
                ->where('status', '!=', 'cancelled')
                ->when($request->query('client_id'), fn ($q2, $id) => $q2->where('client_id', $id)))
            ->with('document:id,currency,client_id');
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

        return response()->json(['data' => [
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'by_month' => $flatten($months, fn ($m) => ['month' => $m])->sortBy('month')->values(),
            'by_client' => $flatten($clients, fn ($id) => ['client_id' => (int) $id, 'client' => (string) ($names[$id] ?? '')])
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
