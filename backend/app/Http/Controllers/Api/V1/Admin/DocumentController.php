<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentResource;
use App\Models\Client;
use App\Models\Document;
use App\Models\DocumentRevision;
use App\Models\Engagement;
use App\Services\RetainerBilling;
use App\Support\BillingProfile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Quotes and invoices, always opened from the client they belong to.
 *
 * The rule that shapes this controller: a draft is a piece of paper you are
 * still writing, an issued document is a piece of paper you have handed
 * over. Drafts can be edited and deleted; issued ones can only be paid or
 * cancelled, and they keep their number either way.
 */
class DocumentController extends Controller
{
    public function store(Request $request, Client $client): JsonResponse
    {
        $data = $request->validate([
            // A credit note is written from the invoice it corrects, never from scratch.
            'type' => ['required', Rule::in(['quote', 'invoice'])],
            'engagement_id' => [
                'nullable', 'integer',
                // Someone else's engagement on this client's invoice would be
                // a quiet data leak between two businesses.
                Rule::exists('engagements', 'id')->where('client_id', $client->id),
            ],
            // A 50/50 build is the usual arrangement, so the two halves are
            // one click rather than arithmetic done twice. "month" bills one
            // month of a retainer.
            'preset' => ['nullable', Rule::in(['deposit', 'balance', 'full', 'month'])],
            // Which month a retainer invoice covers, as any date inside it.
            'period' => ['nullable', 'date'],
            // Sent again after the person saw the duplicate warning.
            'confirm_duplicate' => ['nullable', 'boolean'],
        ]);

        $profile = BillingProfile::current();
        $engagement = isset($data['engagement_id'])
            ? Engagement::find($data['engagement_id'])
            : null;

        $period = isset($data['period'])
            ? Carbon::parse($data['period'])->startOfMonth()
            : null;

        /*
         * A retainer's month is dated by its own cycle, never by the day the
         * invoice happens to be written: dated the first day of the month
         * it covers, and due on the day the work started each month — at
         * that month's end (default) or its start.
         */
        $cycle = ($data['preset'] ?? null) === 'month' && $engagement && $period
            ? $engagement->billingCycle($period)
            : null;

        // One invoice per cycle. A second one is a decision, not an accident.
        if ($cycle && $data['type'] === 'invoice' && ! ($data['confirm_duplicate'] ?? false)) {
            $existing = RetainerBilling::existingFor($engagement, $period);

            if ($existing) {
                return response()->json([
                    'message' => 'An invoice for these dates already exists.',
                    'code' => 'duplicate_cycle',
                    'existing' => ['id' => $existing->id, 'number' => $existing->number, 'status' => $existing->status],
                ], 422);
            }
        }

        $issueDate = $cycle ? $cycle['start'] : now();
        $dueDate = $cycle ? $cycle['due'] : now()->addDays(30);

        $document = DB::transaction(function () use ($request, $client, $data, $engagement, $profile, $period, $cycle, $issueDate, $dueDate) {
            $document = $client->documents()->create([
                'type' => $data['type'],
                'engagement_id' => $engagement?->id,
                'created_by' => $request->user()?->id,
                'status' => 'draft',
                'period' => $period?->toDateString(),
                'issue_date' => $issueDate->toDateString(),
                'due_date' => $data['type'] === 'invoice'
                    ? $dueDate->toDateString()
                    : null,
                'currency' => $client->currency,
                'tva_rate' => $profile['tva_rate'],
                'subject' => $engagement?->title,
                'terms' => $profile['payment_terms'] ?: null,
            ]);

            $line = $this->presetLine($data['preset'] ?? null, $engagement, $period, $cycle);
            if ($line) {
                $document->items()->create($line);
            }

            return $document;
        });

        return response()->json([
            'data' => new DocumentResource($document->load('items', 'payments', 'creator')),
        ], 201);
    }

    /**
     * A quick invoice: billed to a name typed on the spot, no client record.
     *
     * Written and issued in one go, because the point is a PDF now. It takes
     * the next number in the same sequence as every other invoice, so the
     * numbering has no gap and no second series.
     */
    public function storeQuick(Request $request): JsonResponse
    {
        $data = $request->validate([
            'bill_to.name' => ['required', 'string', 'max:190'],
            'bill_to.address' => ['nullable', 'string', 'max:500'],
            'bill_to.ice' => ['nullable', 'string', 'max:40'],
            'subject' => ['nullable', 'string', 'max:190'],
            'issue_date' => ['nullable', 'date'],
            'items' => ['required', 'array', 'min:1', 'max:60'],
            'items.*.description' => ['required', 'string', 'max:500'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'max:99999'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0', 'max:99999999.99'],
        ], [], [
            'bill_to.name' => 'name',
            'items.*.description' => 'line',
            'items.*.unit_price' => 'price',
        ]);

        $profile = BillingProfile::current();
        $issued = isset($data['issue_date']) ? Carbon::parse($data['issue_date']) : now();

        $document = DB::transaction(function () use ($request, $data, $profile, $issued) {
            $document = Document::create([
                'client_id' => null,
                'created_by' => $request->user()?->id,
                'type' => 'invoice',
                'status' => 'sent',
                'issue_date' => $issued->toDateString(),
                'due_date' => $issued->copy()->addDays(30)->toDateString(),
                'currency' => 'MAD',
                'tva_rate' => $profile['tva_rate'],
                'subject' => $data['subject'] ?? null,
                'terms' => $profile['payment_terms'] ?: null,
            ]);

            foreach (array_values($data['items']) as $position => $item) {
                $document->items()->create([
                    'position' => $position,
                    'description' => $item['description'],
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unit_price'],
                ]);
            }

            $billTo = $data['bill_to'];
            $document->bill_to = [
                'name' => trim($billTo['name']),
                'contact_name' => null,
                'address' => filled($billTo['address'] ?? null) ? trim($billTo['address']) : null,
                'city' => null,
                'country' => null,
                'ice' => filled($billTo['ice'] ?? null) ? trim($billTo['ice']) : null,
                'email' => null,
            ];
            $document->issued_by = $profile;
            $document->save();
            $document->assignNumber();

            return $document;
        });

        return response()->json([
            'data' => new DocumentResource($document->fresh()->load('items', 'payments')),
        ], 201);
    }

    /**
     * The whole document, lines included: the editor holds one form, and
     * sending it a line at a time would let a half-saved invoice exist.
     */
    public function update(Request $request, Document $document): DocumentResource
    {
        $this->refuseUnlessDraft($document);

        $data = $request->validate([
            'engagement_id' => [
                'nullable', 'integer',
                Rule::exists('engagements', 'id')->where('client_id', $document->client_id),
            ],
            'issue_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date', 'after_or_equal:issue_date'],
            'period' => ['nullable', 'date'],
            'tva_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'discount_type' => ['nullable', Rule::in(Document::DISCOUNT_TYPES)],
            'discount_value' => [
                'nullable', 'numeric', 'min:0', 'max:99999999.99',
                Rule::when($request->input('discount_type') === 'percent', ['max:100']),
            ],
            'discount_label' => ['nullable', 'string', 'max:120'],
            'subject' => ['nullable', 'string', 'max:190'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'terms' => ['nullable', 'string', 'max:2000'],
            'items' => ['present', 'array', 'max:60'],
            'items.*.description' => ['required', 'string', 'max:500'],
            'items.*.quantity' => ['required', 'numeric', 'min:0', 'max:99999'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0', 'max:99999999.99'],
        ], [], [
            'issue_date' => 'issue date',
            'due_date' => 'due date',
            'tva_rate' => 'VAT rate',
            'discount_value' => 'discount',
            'items.*.description' => 'line description',
            'items.*.quantity' => 'quantity',
            'items.*.unit_price' => 'price',
        ]);

        /*
         * A fixed discount bigger than the lines would print a negative
         * total; said here, where it can still be corrected.
         */
        $discount = (float) ($data['discount_value'] ?? 0);
        if (($data['discount_type'] ?? null) === 'amount' && $discount > 0) {
            $gross = collect($data['items'])->sum(
                fn ($i) => (int) round((float) $i['quantity'] * (float) $i['unit_price'] * 100)
            );
            if ((int) round($discount * 100) > $gross) {
                throw ValidationException::withMessages([
                    'discount_value' => 'The discount is more than the lines add up to.',
                ]);
            }
        }
        $hasDiscount = ! empty($data['discount_type']) && $discount > 0;

        DB::transaction(function () use ($document, $data, $hasDiscount, $discount) {
            $document->update([
                'engagement_id' => $data['engagement_id'] ?? null,
                'issue_date' => $data['issue_date'] ?? null,
                'due_date' => $data['due_date'] ?? null,
                'period' => isset($data['period'])
                    ? Carbon::parse($data['period'])->startOfMonth()->toDateString()
                    : null,
                'tva_rate' => $data['tva_rate'],
                // No value, no discount: an empty "10 %" is not left behind.
                'discount_type' => $hasDiscount ? $data['discount_type'] : null,
                'discount_value' => $hasDiscount ? $discount : null,
                'discount_label' => $hasDiscount ? ($data['discount_label'] ?? null) : null,
                'subject' => $data['subject'] ?? null,
                'notes' => $data['notes'] ?? null,
                'terms' => $data['terms'] ?? null,
            ]);

            /*
             * Replaced wholesale rather than matched up by id. The lines of a
             * draft have no life of their own - nothing points at them - so
             * the simple thing is also the correct one.
             */
            $document->items()->delete();
            foreach (array_values($data['items']) as $position => $item) {
                $document->items()->create([
                    'position' => $position,
                    'description' => $item['description'],
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unit_price'],
                ]);
            }
        });

        return new DocumentResource($document->fresh()->load('items', 'payments'));
    }

    /**
     * Hand it over: give it its number, freeze who it is from and to, and
     * stop it being editable.
     */
    public function issue(Document $document): DocumentResource
    {
        $this->refuseUnlessDraft($document);

        $document->load('items', 'client');

        if ($document->items->isEmpty()) {
            throw ValidationException::withMessages([
                'items' => 'Add at least one line before issuing this.',
            ]);
        }

        $client = $document->client;

        if (! $client) {
            throw ValidationException::withMessages([
                'document' => 'A document with no client is issued when it is created.',
            ]);
        }

        if ($document->type === 'credit_note') {
            $this->refuseOverCredit($document);
        }

        /*
         * All of it or none of it. Issuing is three writes - the status, the
         * frozen details, the number - and a document left sent without a
         * number is the one state nothing downstream knows how to read.
         */
        DB::transaction(function () use ($document, $client) {
            if ($document->type === 'credit_note' && $document->credit_for_id) {
                /*
                 * The check above ran before anything was locked. With the
                 * invoice's row held, run it again on fresh figures so two
                 * notes issued at the same moment cannot both fit under the
                 * cap.
                 */
                Document::whereKey($document->credit_for_id)->lockForUpdate()->first();
                $this->refuseOverCredit($document->fresh());
            }

            $document->fill([
                'status' => 'sent',
                'issue_date' => $document->issue_date ?? now()->toDateString(),
            ]);

            $document->bill_to = Document::billToFor($client);
            $document->issued_by = BillingProfile::current();
            $document->save();

            $document->assignNumber();
        });

        return new DocumentResource($document->fresh()->load('items', 'payments'));
    }

    /**
     * Copies the client's current details into an issued document — for
     * the ICE or address that was missing when it was issued. Only who it
     * is billed to changes: the number, the date and the lines stay.
     */
    public function refreshClient(Document $document): DocumentResource
    {
        if ($document->status === 'draft') {
            throw ValidationException::withMessages([
                'document' => 'A draft already uses the client as they are now.',
            ]);
        }

        $document->load('client');

        if (! $document->client) {
            throw ValidationException::withMessages([
                'document' => 'This invoice has no client to copy details from.',
            ]);
        }

        $document->bill_to = Document::billToFor($document->client);
        $document->save();

        return new DocumentResource($document->fresh()->load('items', 'payments'));
    }

    /** Accepted, declined or cancelled — the states that follow issuing. */
    public function status(Request $request, Document $document): DocumentResource
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['sent', 'accepted', 'declined', 'cancelled'])],
        ]);

        if ($document->status === 'draft') {
            throw ValidationException::withMessages([
                'status' => 'Issue this first.',
            ]);
        }

        $document->update(['status' => $data['status']]);

        return new DocumentResource($document->fresh()->load('items', 'payments'));
    }

    /**
     * Deleting one, whatever state it is in.
     *
     * Cancelling is still the better answer for an issued document: the
     * number stays in the sequence, and a sequence with a hole in it is
     * the first thing an inspector asks about. But it is the owner's
     * paperwork, and a mistake issued at the wrong client should be
     * removable — so the dashboard spells out what goes and this deletes
     * it, payments and all.
     */
    public function destroy(Document $document): JsonResponse
    {
        /*
         * Money that was recorded, or a credit note that was written, is
         * part of the books. Deleting it would take the payments with it
         * and leave a hole in the numbering, so the answer is a credit
         * note (or cancelling), never a delete.
         */
        if ($document->status !== 'draft') {
            $document->loadMissing('payments');

            if ($document->payments->isNotEmpty()) {
                return response()->json([
                    'message' => 'This invoice has payments recorded against it, so it cannot be deleted. Cancel it, or write a credit note.',
                ], 409);
            }

            if ($document->creditNotes()->exists()) {
                return response()->json([
                    'message' => 'A credit note refers to this invoice, so it cannot be deleted.',
                ], 409);
            }
        }

        $document->delete();

        return response()->json(null, 204);
    }

    /**
     * Change the prices or dates of an issued invoice, keeping its number.
     *
     * Allowed: lines, discount, issue and due dates. Not allowed: the
     * number, the client, the billed-to details. The new total may not fall
     * below what has already been paid plus what credit notes took off (that
     * would make the client a creditor: write a credit note or refund
     * instead). Every change is recorded with who made it and the figures
     * before and after.
     */
    public function amend(Request $request, Document $document): DocumentResource
    {
        if ($document->type !== 'invoice' || $document->status !== 'sent' || ! $document->number) {
            throw ValidationException::withMessages([
                'status' => 'Only an issued invoice that is not cancelled can be amended. Drafts are edited directly.',
            ]);
        }

        $data = $request->validate([
            'issue_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date', 'after_or_equal:issue_date'],
            'discount_type' => ['nullable', Rule::in(Document::DISCOUNT_TYPES)],
            'discount_value' => [
                'nullable', 'numeric', 'min:0', 'max:99999999.99',
                Rule::when($request->input('discount_type') === 'percent', ['max:100']),
            ],
            'discount_label' => ['nullable', 'string', 'max:120'],
            'reason' => ['nullable', 'string', 'max:190'],
            'items' => ['required', 'array', 'min:1', 'max:60'],
            'items.*.description' => ['required', 'string', 'max:500'],
            'items.*.quantity' => ['required', 'numeric', 'min:0', 'max:99999'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0', 'max:99999999.99'],
        ]);

        $discount = (float) ($data['discount_value'] ?? 0);
        $hasDiscount = ! empty($data['discount_type']) && $discount > 0;

        DB::transaction(function () use ($request, $document, $data, $hasDiscount, $discount) {
            /*
             * Lock the row before reading a single figure. Two amends at
             * once, or an amend while a credit note is being issued, would
             * otherwise each check the floor against figures the other has
             * already changed.
             */
            $document = Document::whereKey($document->id)->lockForUpdate()->firstOrFail();
            if ($document->status !== 'sent') {
                throw ValidationException::withMessages([
                    'status' => 'This invoice was changed by someone else a moment ago. Reload it and try again.',
                ]);
            }
            $document->load('items', 'payments');
            $before = $document->snapshot();
            $paid = $document->paidCentimes();
            $credited = $document->creditedCentimes();

            $document->fill([
                'issue_date' => $data['issue_date'] ?? $document->issue_date,
                'due_date' => $data['due_date'] ?? $document->due_date,
                'discount_type' => $hasDiscount ? $data['discount_type'] : null,
                'discount_value' => $hasDiscount ? $discount : null,
                'discount_label' => $hasDiscount ? ($data['discount_label'] ?? null) : null,
            ])->save();

            $document->items()->delete();
            foreach (array_values($data['items']) as $position => $item) {
                $document->items()->create([
                    'position' => $position,
                    'description' => $item['description'],
                    'quantity' => $item['quantity'],
                    'unit_price' => $item['unit_price'],
                ]);
            }

            $document->unsetRelation('items');
            $document->load('items');

            // Checked on the saved figures, so the discount, VAT and
            // rounding are the real ones; thrown inside the transaction so
            // the whole edit is rolled back.
            if ($document->totalCentimes() < $paid + $credited) {
                throw ValidationException::withMessages([
                    'items' => 'The new total is less than what has already been paid or credited on this invoice. Write a credit note or refund the difference instead.',
                ]);
            }

            $after = $document->snapshot();

            if ($after !== $before) {
                DocumentRevision::create([
                    'document_id' => $document->id,
                    'user_id' => $request->user()?->id,
                    'reason' => $data['reason'] ?? null,
                    'before' => $before,
                    'after' => $after,
                ]);
            }
        });

        return new DocumentResource($document->fresh()->load('items', 'payments'));
    }

    /** Who changed what on an issued invoice, newest first. */
    public function revisions(Document $document): JsonResponse
    {
        return response()->json(['data' => $document->revisions()->with('user:id,name')->get()->map(fn (DocumentRevision $r) => [
            'id' => $r->id,
            'at' => $r->created_at?->toIso8601String(),
            'by' => $r->user?->name,
            'reason' => $r->reason,
            'before' => $r->before,
            'after' => $r->after,
        ])]);
    }

    /**
     * A credit note against an issued invoice: a draft that copies its lines
     * (or a share of them), to be edited and issued like any document. This
     * is how an issued invoice is corrected: it is never edited in place.
     *
     * `amount` credits a single sum instead of every line.
     */
    public function creditNote(Request $request, Document $document): JsonResponse
    {
        $data = $request->validate([
            'amount' => ['nullable', 'numeric', 'min:0.01', 'max:99999999.99'],
            'reason' => ['nullable', 'string', 'max:190'],
        ]);

        $note = DB::transaction(fn () => $this->makeCreditNote($document, $data['amount'] ?? null, $data['reason'] ?? null));

        return response()->json(['data' => new DocumentResource($note->load('items', 'payments'))], 201);
    }

    /**
     * "Edit" an issued invoice: a full credit note that cancels it out, and
     * a fresh draft copy to fix and issue. Both are drafts; the original
     * stays as it was issued, with its number.
     */
    public function correct(Document $document): JsonResponse
    {
        $this->refuseWithoutClient($document);

        [$note, $copy] = DB::transaction(function () use ($document) {
            $note = $this->makeCreditNote($document, null, 'Correction');

            $copy = $document->client->documents()->create([
                'type' => 'invoice',
                'engagement_id' => $document->engagement_id,
                'status' => 'draft',
                'period' => $document->period?->toDateString(),
                'issue_date' => now()->toDateString(),
                'due_date' => now()->addDays(30)->toDateString(),
                'currency' => $document->currency,
                'tva_rate' => $document->tva_rate,
                'discount_type' => $document->discount_type,
                'discount_value' => $document->discount_value,
                'discount_label' => $document->discount_label,
                'subject' => $document->subject,
                'notes' => $document->notes,
                'terms' => $document->terms,
            ]);

            foreach ($document->items as $i => $item) {
                $copy->items()->create([
                    'position' => $i,
                    'description' => $item->description,
                    'quantity' => $item->quantity,
                    'unit_price' => $item->unit_price,
                ]);
            }

            return [$note, $copy];
        });

        return response()->json(['data' => [
            'credit_note' => new DocumentResource($note->load('items', 'payments')),
            'replacement' => new DocumentResource($copy->load('items', 'payments')),
        ]], 201);
    }

    private function makeCreditNote(Document $invoice, ?string $amount, ?string $reason): Document
    {
        if ($invoice->type !== 'invoice' || $invoice->status !== 'sent' || ! $invoice->number) {
            throw ValidationException::withMessages([
                'document' => 'Only an issued invoice can be credited.',
            ]);
        }

        // Re-read under a lock: a cancel or amend by someone else must not
        // slip between the check above and the note being written.
        $invoice = Document::whereKey($invoice->id)->lockForUpdate()->firstOrFail();
        if ($invoice->status !== 'sent') {
            throw ValidationException::withMessages([
                'document' => 'Only an issued invoice can be credited.',
            ]);
        }
        $invoice->load('items', 'client');
        $this->refuseWithoutClient($invoice);

        $note = $invoice->client->documents()->create([
            'type' => 'credit_note',
            'credit_for_id' => $invoice->id,
            'engagement_id' => $invoice->engagement_id,
            'status' => 'draft',
            'issue_date' => now()->toDateString(),
            'currency' => $invoice->currency,
            'tva_rate' => $invoice->tva_rate,
            'subject' => 'Avoir sur '.$invoice->number,
            'notes' => $reason,
        ]);

        if ($amount !== null) {
            $note->items()->create([
                'position' => 0,
                'description' => 'Avoir sur la facture '.$invoice->number,
                'quantity' => 1,
                'unit_price' => (float) $amount,
            ]);

            return $note;
        }

        foreach ($invoice->items as $i => $item) {
            $note->items()->create([
                'position' => $i,
                'description' => $item->description,
                'quantity' => $item->quantity,
                'unit_price' => $item->unit_price,
            ]);
        }

        // The invoice's own discount comes off too, or the note would
        // credit more than the client was ever charged.
        $note->update([
            'discount_type' => $invoice->discount_type,
            'discount_value' => $invoice->discount_value,
            'discount_label' => $invoice->discount_label,
        ]);

        return $note;
    }

    /** A credit note may not credit more than the invoice came to. */
    private function refuseOverCredit(Document $note): void
    {
        $invoice = $note->creditFor;

        if (! $invoice) {
            return;
        }

        $invoice->load('items');
        $room = $invoice->totalCentimes() - $invoice->creditedCentimes();

        if ($note->totalCentimes() > $room) {
            throw ValidationException::withMessages([
                'items' => 'This credit note is more than what is left of the invoice it corrects.',
            ]);
        }
    }

    /** @return array<string, mixed>|null */
    /** @param  array{start: Carbon, end: Carbon, due: Carbon}|null  $cycle */
    private function presetLine(?string $preset, ?Engagement $engagement, ?Carbon $period = null, ?array $cycle = null): ?array
    {
        if ($preset === null || $engagement === null || $engagement->budget === null) {
            return null;
        }

        $budget = (int) round((float) $engagement->budget * 100);

        return match ($preset) {
            'deposit' => [
                'position' => 0,
                'description' => "Deposit — 50% of {$engagement->title}",
                'quantity' => 1,
                // Halved in centimes so an odd budget splits exactly, with
                // the stray centime landing on the balance rather than
                // vanishing between the two invoices.
                'unit_price' => intdiv($budget, 2) / 100,
            ],
            'balance' => $this->balanceLine($engagement, $budget),
            'full' => [
                'position' => 0,
                'description' => $engagement->title,
                'quantity' => 1,
                'unit_price' => $budget / 100,
            ],
            // A retainer's month, with the dates it covers so the client
            // sees exactly which one this is.
            'month' => $period
                ? RetainerBilling::lineFor($engagement, $period)
                : [
                    'position' => 0,
                    'description' => $cycle
                        ? $engagement->title.' — du '.$cycle['start']->format('d/m/Y').' au '.$cycle['end']->format('d/m/Y')
                        : $engagement->title.' — '.($period ?? now())->translatedFormat('F Y'),
                    'quantity' => 1,
                    'unit_price' => $budget / 100,
                ],
            default => null,
        };
    }

    /**
     * The rest of the budget. Usually the other half; when something else was
     * billed on this work already, what is really left of it.
     *
     * @return array<string, mixed>
     */
    private function balanceLine(Engagement $engagement, int $budget): array
    {
        $half = $budget - intdiv($budget, 2);

        // Drafts count: they are about to be sent. Before any discount, because
        // a discount given is not budget still to bill.
        $invoices = Document::query()
            ->where('engagement_id', $engagement->id)
            ->where('type', 'invoice')
            ->where('status', '!=', 'cancelled')
            ->with('items')
            ->get();
        $credits = Document::query()
            ->whereIn('credit_for_id', $invoices->pluck('id'))
            ->where('type', 'credit_note')
            ->where('status', 'sent')
            ->with('items')
            ->get();
        $billed = $invoices->sum(fn (Document $d) => $d->grossCentimes()) - $credits->sum(fn (Document $d) => $d->grossCentimes());
        $left = $billed > 0 && $billed < $budget ? $budget - $billed : $half;

        return [
            'position' => 0,
            'description' => $left === $half
                ? "Balance — 50% of {$engagement->title}"
                : "Balance of {$engagement->title}",
            'quantity' => 1,
            'unit_price' => $left / 100,
        ];
    }

    private function refuseUnlessDraft(Document $document): void
    {
        if ($document->isEditable()) {
            return;
        }

        throw ValidationException::withMessages([
            'status' => 'This has been issued. Cancel it and write a new one instead.',
        ]);
    }

    /** A quick invoice has nobody to write a correction to: cancel it instead. */
    private function refuseWithoutClient(Document $document): void
    {
        if ($document->client_id === null) {
            throw ValidationException::withMessages([
                'document' => 'This invoice has no client. Cancel it and write a new one.',
            ]);
        }
    }
}
