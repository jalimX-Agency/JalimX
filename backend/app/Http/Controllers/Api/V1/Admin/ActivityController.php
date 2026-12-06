<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The owner's view of who did what. Read only: nothing here can edit or delete history. */
class ActivityController extends Controller
{
    private const PAGE = 50;

    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'category' => ['nullable', 'string'],
            'user_id' => ['nullable', 'integer'],
            'before' => ['nullable', 'integer'],
        ]);

        $query = $this->filtered($request)->orderByDesc('id');
        $total = (clone $query)->count();
        $rows = (clone $query)
            ->when($request->filled('before'), fn ($q) => $q->where('id', '<', (int) $request->input('before')))
            ->limit(self::PAGE + 1)
            ->get();

        $more = $rows->count() > self::PAGE;
        $rows = $rows->take(self::PAGE);

        return response()->json([
            'data' => $rows->map(fn (ActivityLog $r) => self::shape($r))->values(),
            'meta' => [
                'total' => $total,
                'next' => $more ? $rows->last()->id : null,
                'categories' => ActivityLog::CATEGORIES,
                'people' => User::query()->orderBy('name')->get(['id', 'name'])
                    ->map(fn (User $u) => ['id' => $u->id, 'name' => $u->name])->values(),
            ],
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        $query = $this->filtered($request)->orderByDesc('id')->limit(5000);

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['When (UTC)', 'Who', 'What', 'Record', 'Group', 'Sensitive', 'IP', 'Device']);
            foreach ($query->cursor() as $r) {
                // A cell that starts with = + - @ would run as a formula in a spreadsheet.
                $safe = fn (?string $v) => $v !== null && preg_match('/^[=+\-@\t\r]/', $v) ? "'".$v : $v;
                fputcsv($out, [
                    $r->created_at?->utc()->format('Y-m-d H:i:s'), $safe($r->actor), $safe($r->summary), $safe($r->subject),
                    ActivityLog::CATEGORIES[$r->category] ?? $r->category, $r->sensitive ? 'yes' : 'no', $r->ip, $safe($r->device),
                ]);
            }
            fclose($out);
        }, 'activity.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function filtered(Request $request)
    {
        return ActivityLog::query()
            ->when($request->filled('category'), fn ($q) => $q->where('category', $request->input('category')))
            ->when($request->filled('user_id'), fn ($q) => $q->where('user_id', (int) $request->input('user_id')));
    }

    private static function shape(ActivityLog $r): array
    {
        return [
            'id' => $r->id,
            'actor' => $r->actor,
            'user_id' => $r->user_id,
            'action' => $r->action,
            'summary' => $r->summary,
            'subject' => $r->subject,
            'category' => $r->category,
            'sensitive' => $r->sensitive,
            'ip' => $r->ip,
            'device' => $r->device,
            'at' => $r->created_at?->toIso8601String(),
        ];
    }
}
