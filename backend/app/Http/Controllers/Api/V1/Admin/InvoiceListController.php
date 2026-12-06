<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentResource;
use App\Models\Document;
use App\Models\Payment;
use App\Support\ClientScope;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * Every quote, invoice and credit note in one list, with or without a client.
 *
 * Money is added up in centimes like everywhere else. The summary and the
 * chip counts ignore the status filter on purpose: the chips say how many
 * there are in each state, so they cannot shrink when one is picked.
 */
class InvoiceListController extends Controller
{
    private const LIMIT = 300;

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'status' => ['nullable', 'in:all,owed,late,waiting,paid,draft,quotes,credit_notes'],
            'client_id' => ['nullable', 'integer', 'min:0'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'q' => ['nullable', 'string', 'max:100'],
        ]);

        $base = ClientScope::apply(Document::query(), $request->user(), 'client_id', null, 'money')
            ->when($request->filled('client_id'), fn ($q) => (int) $data['client_id'] === 0
                ? $q->whereNull('client_id')
                : $q->where('client_id', (int) $data['client_id']))
            ->when($data['from'] ?? null, fn ($q, $d) => $q->whereDate('issue_date', '>=', $d))
            ->when($data['to'] ?? null, fn ($q, $d) => $q->whereDate('issue_date', '<=', $d))
            ->when(trim((string) ($data['q'] ?? '')) !== '', function ($q) use ($data) {
                $like = '%'.str_replace(['%', '_'], ['\%', '\_'], trim($data['q'])).'%';
                $q->where(fn ($w) => $w
                    ->where('number', 'like', $like)
                    ->orWhere('subject', 'like', $like)
                    ->orWhereHas('client', fn ($c) => $c->where('name', 'like', $like)));
            });

        $docs = $base->clone()
            ->with('items', 'payments', 'client:id,name')
            ->orderByDesc('issue_date')->orderByDesc('id')
            ->limit(self::LIMIT * 3)->get();

        $rows = $docs->map(fn (Document $d) => $this->row($d));

        $counts = [
            'all' => $rows->count(),
            'owed' => $rows->whereIn('state', ['late', 'waiting'])->count(),
            'late' => $rows->where('state', 'late')->count(),
            'waiting' => $rows->where('state', 'waiting')->count(),
            'paid' => $rows->where('state', 'paid')->count(),
            'draft' => $rows->where('state', 'draft')->count(),
            'quotes' => $rows->where('type', 'quote')->count(),
            'credit_notes' => $rows->where('type', 'credit_note')->count(),
        ];

        $status = $data['status'] ?? 'all';
        $shown = match ($status) {
            'quotes' => $rows->where('type', 'quote'),
            'credit_notes' => $rows->where('type', 'credit_note'),
            'all' => $rows,
            'owed' => $rows->whereIn('state', ['late', 'waiting']),
            default => $rows->where('state', $status),
        };

        return response()->json([
            'data' => $shown->take(self::LIMIT)->values(),
            'meta' => ['total' => $shown->count(), 'counts' => $counts],
            'summary' => $this->summary($request),
        ]);
    }

    /** @return array<string, mixed> */
    private function row(Document $d): array
    {
        $total = $d->totalCentimes();
        $balance = $d->type === 'invoice' && $d->status === 'sent' ? $d->balanceCentimes() : 0;
        $late = $d->type === 'invoice' && $d->status === 'sent' && $balance > 0
            && $d->due_date !== null && $d->due_date->isPast();

        $state = match (true) {
            $d->type === 'quote' => 'quote',
            $d->type === 'credit_note' => $d->status === 'draft' ? 'draft' : 'credit_note',
            $d->status === 'draft' => 'draft',
            $d->status === 'cancelled' => 'cancelled',
            $late => 'late',
            $balance > 0 => 'waiting',
            default => 'paid',
        };

        return [
            'id' => $d->id,
            'number' => $d->number,
            'type' => $d->type,
            'status' => $d->status,
            'state' => $state,
            'client_id' => $d->client_id,
            'client' => $d->client?->name,
            'bill_to' => $d->client_id === null ? ($d->bill_to['name'] ?? null) : null,
            'subject' => $d->subject,
            'issue_date' => $d->issue_date?->toDateString(),
            'due_date' => $d->due_date?->toDateString(),
            'days_late' => $late ? (int) $d->due_date->diffInDays(now()->startOfDay()) : 0,
            'currency' => (string) $d->currency,
            'total' => DocumentResource::amount(($d->type === 'credit_note' ? -1 : 1) * $total),
            'balance' => DocumentResource::amount($balance),
        ];
    }

    /** @return array<string, mixed> */
    private function summary(Request $request): array
    {
        $open = ClientScope::apply(Document::query(), $request->user(), 'client_id', null, 'money')
            ->where('type', 'invoice')->where('currency', 'MAD')
            ->whereIn('status', ['sent', 'draft'])
            ->with('items', 'payments')->get();

        $owed = 0;
        $owedCount = 0;
        $late = 0;
        $lateCount = 0;
        $drafts = 0;
        $draftCount = 0;

        foreach ($open as $d) {
            if ($d->status === 'draft') {
                $drafts += $d->totalCentimes();
                $draftCount++;

                continue;
            }
            $balance = $d->balanceCentimes();
            if ($balance <= 0) {
                continue;
            }
            $owed += $balance;
            $owedCount++;
            if ($d->due_date !== null && $d->due_date->isPast()) {
                $late += $balance;
                $lateCount++;
            }
        }

        $monthStart = Carbon::now()->startOfMonth()->toDateString();
        $payments = Payment::query()
            ->where('paid_on', '>=', $monthStart)
            ->whereHas('document', fn ($q) => ClientScope::apply($q, $request->user(), 'client_id', null, 'money')
                ->where('type', 'invoice')->where('currency', 'MAD')->where('status', '!=', 'cancelled'))
            ->get();

        $amt = fn (int $c) => DocumentResource::amount($c);

        return [
            'currency' => 'MAD',
            'owed' => $amt($owed), 'owed_count' => $owedCount,
            'late' => $amt($late), 'late_count' => $lateCount,
            'paid_month' => $amt($payments->sum(fn (Payment $p) => (int) round((float) $p->amount * 100))),
            'paid_month_count' => $payments->pluck('document_id')->unique()->count(),
            'drafts' => $amt($drafts), 'draft_count' => $draftCount,
        ];
    }
}
