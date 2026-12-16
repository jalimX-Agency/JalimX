<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentResource;
use App\Models\Document;
use App\Models\Engagement;
use App\Models\Payment;
use App\Support\ClientScope;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * Where each figure on the Today page comes from.
 *
 * The same rows, the same scoping and the same arithmetic as the cards in
 * OverviewController, listed one by one, so the total on top of each list
 * is the card's figure and nothing else.
 */
class MoneyDetailController extends Controller
{
    public function owed(Request $request): JsonResponse
    {
        $now = Carbon::now();
        $rows = ClientScope::apply(Document::query(), $request->user(), 'client_id', null, 'money')
            ->where('type', 'invoice')->where('status', 'sent')
            ->with('items', 'payments', 'client:id,name')
            ->get()
            ->filter(fn (Document $d) => $d->balanceCentimes() > 0)
            ->map(fn (Document $d) => [
                'document_id' => $d->id,
                'number' => $d->number,
                'subject' => $d->subject,
                'client_id' => $d->client_id,
                'client' => (string) ($d->client?->name ?? ''),
                'currency' => (string) $d->currency,
                'due_date' => $d->due_date?->toDateString(),
                'days_late' => ($d->due_date && $d->due_date->isBefore($now->copy()->startOfDay()))
                    ? $d->due_date->diffInDays($now->copy()->startOfDay()) : 0,
                'total_c' => $d->totalCentimes(),
                'paid_c' => $d->paidCentimes(),
                'credited_c' => $d->creditedCentimes(),
                'balance_c' => $d->balanceCentimes(),
            ])
            ->sortBy([['days_late', 'desc'], ['client', 'asc']])
            ->values();

        return $this->respond('owed', $rows, ['total_c', 'paid_c', 'credited_c', 'balance_c'], 'balance_c');
    }

    public function cameIn(Request $request): JsonResponse
    {
        $now = Carbon::now();
        $rows = Payment::query()
            ->whereHas('document', fn ($q) => ClientScope::apply($q, $request->user(), 'client_id', null, 'money')
                ->where('type', 'invoice')->where('status', '!=', 'cancelled'))
            ->whereBetween('paid_on', [$now->copy()->startOfMonth(), $now->copy()->endOfMonth()])
            ->with('document:id,number,subject,currency,client_id', 'document.client:id,name')
            ->orderByDesc('paid_on')->orderByDesc('id')
            ->get()
            ->map(fn (Payment $p) => [
                'payment_id' => $p->id,
                'document_id' => $p->document_id,
                'number' => $p->document?->number,
                'subject' => $p->document?->subject,
                'client_id' => $p->document?->client_id,
                'client' => (string) ($p->document?->client?->name ?? ''),
                'currency' => (string) ($p->document?->currency ?? 'MAD'),
                'paid_on' => $p->paid_on?->toDateString(),
                'method' => $p->method,
                'reference' => $p->reference,
                'amount_c' => (int) round((float) $p->amount * 100),
            ]);

        // Shares paid out this month, as money going back out, so the list
        // adds up to the card: what came in, less what went to the team.
        $payouts = \App\Support\TeamPayouts::between($request->user(), $now->copy()->startOfMonth(), $now->copy()->endOfMonth())
            ->map(fn ($p) => [
                'payment_id' => null,
                'document_id' => null,
                'number' => null,
                'subject' => $p->title.' — share paid to '.$p->person,
                'client_id' => $p->client_id,
                'client' => $p->client,
                'currency' => $p->currency,
                'paid_on' => $p->paid_at,
                'method' => 'team',
                'reference' => null,
                'amount_c' => -$p->amount_c,
                'engagement_id' => $p->engagement_id,
                'user_id' => $p->user_id,
                'team_payout' => true,
            ]);

        $rows = $rows->map(fn ($r) => $r + ['team_payout' => false])
            ->concat($payouts)
            ->sortByDesc('paid_on')
            ->values();

        return $this->respond('came_in', $rows, ['amount_c'], 'amount_c');
    }

    public function monthly(Request $request): JsonResponse
    {
        $rows = ClientScope::apply(Engagement::query(), $request->user(), 'client_id', null, 'money')
            ->where('billing', 'monthly')->running()
            ->with('client:id,name,currency')
            ->get()
            ->map(fn (Engagement $e) => [
                'engagement_id' => $e->id,
                'title' => $e->title,
                'client_id' => $e->client_id,
                'client' => (string) ($e->client?->name ?? ''),
                'currency' => (string) ($e->client?->currency ?? 'MAD'),
                'starts_on' => $e->starts_on?->toDateString(),
                'amount_c' => (int) round((float) ($e->budget ?? 0) * 100),
            ])
            ->sortBy('client')->values();

        return $this->respond('monthly', $rows, ['amount_c'], 'amount_c');
    }

    /** Rows plus one total per currency, amounts as decimal strings. */
    private function respond(string $kind, $rows, array $sumFields, string $totalField): JsonResponse
    {
        $fmt = fn (array $row) => collect($row)->map(
            fn ($v, $k) => in_array($k, $sumFields, true) ? DocumentResource::amount((int) $v) : $v
        )->mapWithKeys(fn ($v, $k) => [in_array($k, $sumFields, true) ? preg_replace('/_c$/', '', $k) : $k => $v]);

        $totals = $rows->groupBy('currency')->map(fn ($g, $currency) => [
            'currency' => $currency,
            'total' => DocumentResource::amount((int) $g->sum($totalField)),
            'count' => $g->count(),
        ])->values();

        return response()->json(['data' => [
            'kind' => $kind,
            'rows' => $rows->map($fmt)->values(),
            'totals' => $totals,
        ]]);
    }
}
