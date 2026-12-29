<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\ClientResource;
use App\Http\Resources\DocumentResource;
use App\Models\Client;
use App\Models\Document;
use App\Models\Lead;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * The agency's clients.
 */
class ClientController extends Controller
{
    /** @return array<string, mixed> */
    private function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'legal_name' => ['nullable', 'string', 'max:160'],
            // Morocco's ICE is 15 digits. Loose enough for a foreign client's
            // equivalent, strict enough to catch a pasted phone number.
            'ice' => ['nullable', 'string', 'max:20', 'regex:/^[0-9A-Za-z\-\/ ]*$/'],
            'contact_name' => ['nullable', 'string', 'max:120'],
            'email' => ['nullable', 'email:rfc', 'max:190'],
            'phone' => ['nullable', 'string', 'max:40', 'regex:/^[0-9+()\s.-]*$/'],
            // The numbers, when the form sends them. The single `phone` above
            // stays for older callers; it is set from the primary afterwards.
            'phones' => ['sometimes', 'array', 'max:8'],
            'phones.*.id' => ['nullable', 'integer'],
            'phones.*.label' => ['nullable', 'string', 'max:40'],
            'phones.*.number' => ['required', 'string', 'max:40', 'regex:/^[0-9+()\s.-]*$/'],
            'phones.*.is_primary' => ['sometimes', 'boolean'],
            'website' => ['nullable', 'url:https,http', 'max:190'],
            'address' => ['nullable', 'string', 'max:190'],
            'city' => ['nullable', 'string', 'max:80'],
            'country' => ['required', 'string', 'max:80'],
            'currency' => ['required', 'string', 'size:3'],
            'notes' => ['nullable', 'string', 'max:5000'],
        ];
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate(['q' => ['nullable', 'string', 'max:120']]);

        $clients = \App\Support\ClientScope::apply(Client::query(), $request->user(), 'id', null, 'work', \App\Support\ClientScope::SELECTED)
            ->withCount('engagements')
            ->when($validated['q'] ?? null, function ($query, $term) {
                // whereLike ignores capitals, on Postgres too: nobody types a
                // client's name with the ones it was saved with.
                $like = '%'.addcslashes($term, '%_\\').'%';
                $query->where(fn ($w) => $w
                    ->whereLike('name', $like)
                    ->orWhereLike('legal_name', $like)
                    ->orWhereLike('contact_name', $like)
                    ->orWhereLike('email', $like)
                    ->orWhereLike('city', $like));
            })
            ->orderBy('name')
            // One page: the list, its counts and the pickers all show everyone,
            // and the fifty-first client must not quietly go missing.
            ->paginate(1000)
            ->withQueryString();

        if ($request->user()->can('money.view')) {
            $owed = $this->owed($request);
            $clients->getCollection()->each(fn (Client $c) => $c->setAttribute('owed_summary', $owed[$c->id] ?? []));
        }

        return ClientResource::collection($clients);
    }

    /**
     * What each client still owes on issued invoices, per currency, and how
     * much of it is past due. Same arithmetic as the invoice itself; the
     * credit notes are read in one go rather than once per invoice.
     *
     * @return array<int, list<array{currency: string, due: string, late: string}>>
     */
    private function owed(Request $request): array
    {
        $invoices = \App\Support\ClientScope::apply(Document::query(), $request->user(), 'client_id', null, 'money')
            ->whereNotNull('client_id')
            ->where('type', 'invoice')
            ->where('status', 'sent')
            ->with('items', 'payments')
            ->get();

        $credited = Document::query()
            ->where('type', 'credit_note')
            ->where('status', 'sent')
            ->whereIn('credit_for_id', $invoices->pluck('id'))
            ->with('items')
            ->get()
            ->groupBy('credit_for_id')
            ->map(fn ($notes) => $notes->sum(fn (Document $n) => $n->totalCentimes()));

        $today = now()->startOfDay();
        $sums = [];

        foreach ($invoices as $invoice) {
            $due = $invoice->totalCentimes() - $invoice->paidCentimes() - (int) ($credited[$invoice->id] ?? 0);
            if ($due <= 0) {
                continue;
            }
            $sums[$invoice->client_id][$invoice->currency] ??= ['due' => 0, 'late' => 0];
            $sums[$invoice->client_id][$invoice->currency]['due'] += $due;
            if ($invoice->due_date?->isBefore($today)) {
                $sums[$invoice->client_id][$invoice->currency]['late'] += $due;
            }
        }

        return array_map(fn (array $byCurrency) => array_map(
            fn (string $currency, array $s) => [
                'currency' => $currency,
                'due' => DocumentResource::amount($s['due']),
                'late' => DocumentResource::amount($s['late']),
            ],
            array_keys($byCurrency),
            $byCurrency,
        ), $sums);
    }

    public function store(Request $request): JsonResponse
    {
        $client = Client::create($request->validate($this->rules()));
        $client->forceFill(['created_by' => $request->user()->id])->save();

        $this->assignToCreator($request, $client);

        return response()->json(['data' => new ClientResource($client->refresh())], 201);
    }

    public function show(Request $request, Client $client): ClientResource
    {
        $user = $request->user();

        // Money and logins are loaded only for someone allowed to see them,
        // so a role without them gets nothing, not just a hidden tab.
        // The same goes for what the assignment allows on this client: whole
        // areas, or only the items picked one by one.
        $S = \App\Support\ClientScope::SELECTED;
        $lvl = fn (string $area) => \App\Support\ClientScope::level($user, $client->id, $area);
        $only = fn (string $area) => fn ($q) => \App\Support\ItemAccess::visible($q, $user, $client->id, $area);

        $relations = [
            // The numbers are contact details, like `phone` itself: the invoice
            // send flow needs them wherever the client page is open.
            'phones' => fn () => null,
            'engagements' => $only('work'),
            'engagements.caseStudy' => null,
            'engagements.workTypes' => null,
        ];
        if ($lvl('files') >= $S) {
            $relations['engagements.attachments'] = $only('files');
        }
        if ($lvl('tasks') >= $S) {
            $relations['engagements.tasks'] = $only('tasks');
            $relations[] = 'engagements.tasks.reminders';
        }
        if ($user->can('money.view') && $lvl('money') >= 1) {
            array_push($relations, 'documents.items', 'documents.payments', 'documents.latestWhatsApp');
        }
        if ($user->can('logins.view') && $lvl('logins') >= $S) {
            $relations['credentials'] = $only('logins');
        }
        $relations = collect($relations)->mapWithKeys(fn ($v, $k) => is_int($k) ? [$v => fn () => null] : [$k => $v ?? fn () => null])->all();

        return new ClientResource($client->loadCount(['engagements' => $only('work')])->load($relations));
    }

    public function update(Request $request, Client $client): ClientResource
    {
        $validated = $request->validate($this->rules());
        $phones = $validated['phones'] ?? null;
        unset($validated['phones']);

        $client->update($validated);

        if (is_array($phones)) {
            $this->syncPhones($client, $phones);
        }

        return new ClientResource($client->fresh()->load('phones'));
    }

    public function destroy(Client $client): JsonResponse
    {
        /*
         * Checked here rather than left to the foreign key, which would
         * answer a plain 500. An invoice is a record of money and outlives
         * the working relationship, so the client stays as long as it does.
         */
        if ($client->documents()->exists()) {
            return response()->json([
                'message' => 'This client has quotes or invoices. They have to stay, so the client does too.',
            ], 409);
        }

        $client->delete();

        return response()->json(null, 204);
    }

    /**
     * Turn an enquiry into a client, carrying over what the form already
     * asked for so the same details are not typed twice.
     *
     * Idempotent by lead: converting the same enquiry twice returns the
     * client already made from it rather than creating a duplicate.
     */
    public function convertLead(Request $request, Lead $lead): JsonResponse
    {
        $existing = Client::where('lead_id', $lead->id)->first();

        if ($existing) {
            return response()->json(['data' => new ClientResource($existing)], 200);
        }

        $client = Client::create([
            // The company if they gave one, otherwise the person: a client
            // needs a name, and "Ahmed" is better than an empty row.
            'name' => $lead->company ?: $lead->name,
            'contact_name' => $lead->name,
            'email' => $lead->email,
            'phone' => $lead->phone,
            'lead_id' => $lead->id,
        ]);

        /*
         * Refreshed before serialising: country and currency come from column
         * defaults, which the freshly built model has never read, so without
         * this the dashboard is handed empty strings for both — and saving
         * that form would write the blanks back over the real values.
         */
        $this->assignToCreator($request, $client);

        return response()->json(['data' => new ClientResource($client->refresh())], 201);
    }

    /** Someone limited to their own clients keeps the client they just made. */
    private function assignToCreator(Request $request, Client $client): void
    {
        if (\App\Support\ClientScope::limited($request->user())) {
            $request->user()->clients()->syncWithoutDetaching([$client->id]);
            \App\Support\ClientScope::forget();
        }
    }

    /**
     * Write the client's numbers: update the ones sent with an id, add the new
     * ones, drop the ones left out, and keep exactly one primary. The single
     * `phone` column follows the primary, so e-mails, documents and anything
     * else that still reads one number keep working.
     *
     * @param  array<int, array<string, mixed>>  $rows
     */
    private function syncPhones(Client $client, array $rows): void
    {
        $keep = [];

        foreach (array_values($rows) as $position => $row) {
            $number = trim((string) ($row['number'] ?? ''));
            if ($number === '') {
                continue;
            }

            $attributes = [
                'label' => ($row['label'] ?? null) ?: null,
                'number' => $number,
                'is_primary' => (bool) ($row['is_primary'] ?? false),
                'position' => $position,
            ];

            $existing = isset($row['id'])
                ? $client->phones()->whereKey($row['id'])->first()
                : null;

            if ($existing) {
                $existing->fill($attributes)->save();
                $keep[] = $existing->id;
            } else {
                $keep[] = $client->phones()->create($attributes)->id;
            }
        }

        $client->phones()->whereNotIn('id', $keep ?: [0])->delete();

        $primary = $client->phones()->orderByDesc('is_primary')->orderBy('position')->first();
        if ($primary) {
            $client->phones()->whereKeyNot($primary->id)->update(['is_primary' => false]);
            $primary->forceFill(['is_primary' => true])->save();
            $client->forceFill(['phone' => $primary->number])->save();
        } else {
            $client->forceFill(['phone' => null])->save();
        }
    }
}
