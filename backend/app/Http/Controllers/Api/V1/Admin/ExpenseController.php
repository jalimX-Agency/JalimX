<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentResource;
use App\Models\Expense;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Money out: written by hand, listed newest first, in MAD. */
class ExpenseController extends Controller
{
    public static function present(Expense $e): array
    {
        return [
            'id' => $e->id,
            'title' => $e->title,
            'spent_on' => $e->spent_on->toDateString(),
            'amount' => DocumentResource::amount($e->amountCentimes()),
            'tva_rate' => (string) (float) $e->tva_rate,
            'tva' => DocumentResource::amount($e->tvaCentimes()),
            'net' => DocumentResource::amount($e->netCentimes()),
            'tva_deductible' => $e->tva_deductible,
            'category' => $e->category,
            'category_label' => Expense::CATEGORIES[$e->category] ?? $e->category,
            'note' => $e->note,
            'repeats' => $e->repeats,
            'engagement_id' => $e->engagement_id,
            'engagement_title' => $e->engagement_id ? \App\Models\Engagement::find($e->engagement_id)?->title : null,
        ];
    }

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'category' => ['nullable', Rule::in(array_keys(Expense::CATEGORIES))],
            'limit' => ['nullable', 'integer', 'min:1', 'max:500'],
            'client_id' => ['nullable', 'integer'],
        ]);

        $query = Expense::query()
            ->when($data['from'] ?? null, fn ($q, $d) => $q->whereDate('spent_on', '>=', $d))
            ->when($data['to'] ?? null, fn ($q, $d) => $q->whereDate('spent_on', '<=', $d))
            ->when($data['category'] ?? null, fn ($q, $c) => $q->where('category', $c))
            ->when($data['client_id'] ?? null, fn ($q, $c) => $q->whereIn('engagement_id', \App\Models\Engagement::where('client_id', $c)->select('id')));

        $total = (clone $query)->count();
        $rows = $query->orderByDesc('spent_on')->orderByDesc('id')->limit($data['limit'] ?? 100)->get();

        return response()->json([
            'data' => $rows->map(fn (Expense $e) => self::present($e))->values(),
            'meta' => ['total' => $total],
        ]);
    }

    private function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:120'],
            'spent_on' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'min:0.01', 'max:99999999'],
            'tva_rate' => ['nullable', 'numeric', Rule::in(Expense::TVA_RATES)],
            'category' => ['required', Rule::in(array_keys(Expense::CATEGORIES))],
            'note' => ['nullable', 'string', 'max:500'],
            'tva_deductible' => ['nullable', 'boolean'],
            'repeats' => ['nullable', 'boolean'],
            'engagement_id' => ['nullable', 'integer', 'exists:engagements,id'],
        ];
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules());
        $data['tva_rate'] = $data['tva_rate'] ?? 0;
        $data['repeats'] = (bool) ($data['repeats'] ?? false);
        $data['tva_deductible'] = (bool) ($data['tva_deductible'] ?? true);

        $expense = new Expense($data);
        $expense->user_id = $request->user()->id;
        $expense->save();

        return response()->json(['data' => self::present($expense)], 201);
    }

    public function update(Request $request, Expense $expense): JsonResponse
    {
        $data = $request->validate($this->rules());
        $data['tva_rate'] = $data['tva_rate'] ?? 0;
        $data['repeats'] = (bool) ($data['repeats'] ?? false);
        $data['tva_deductible'] = (bool) ($data['tva_deductible'] ?? true);
        $expense->update($data);

        return response()->json(['data' => self::present($expense)]);
    }

    public function destroy(Expense $expense): JsonResponse
    {
        $expense->delete();

        return response()->json(['data' => ['deleted' => true]]);
    }
}
