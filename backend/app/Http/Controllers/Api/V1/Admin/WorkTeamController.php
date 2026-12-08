<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Engagement;
use App\Models\User;
use App\Support\ClientScope;
use App\Support\ItemAccess;
use App\Support\WorkShares;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The team of one work: who sees it and works on it.
 *
 * It is the same record as the per-member picker on the Team page (a row in
 * client_item_access for the work), seen from the work. View is "see", Edit
 * is "manage". Tasks and files of the work follow the team; logins do not.
 */
class WorkTeamController extends Controller
{
    private const LEVELS = ['see', 'manage'];

    public function index(Request $request, Engagement $engagement): JsonResponse
    {
        ClientScope::forget();
        $clientId = (int) $engagement->client_id;
        $rows = DB::table('client_item_access')
            ->where(['client_id' => $clientId, 'kind' => 'engagement', 'item_id' => $engagement->id])
            ->get()->keyBy('user_id');

        $sum = WorkShares::summary($engagement);
        $team = [];
        $candidates = [];
        foreach (User::with(['roles', 'clients'])->orderBy('name')->get() as $u) {
            if ($u->status() === 'disabled') {
                continue;
            }
            $base = ['id' => $u->id, 'name' => $u->name, 'email' => $u->email, 'role' => $u->roles->first()?->name, 'is_you' => $u->is($request->user())];
            if ($u->isOwner()) {
                $team[] = $base + ['source' => 'owner', 'level' => 'manage'];
            } elseif ($u->seesAllClients()) {
                $team[] = $base + ['source' => 'client', 'level' => null];
            } elseif ($u->clients->contains('id', $clientId) && ClientScope::level($u, $clientId, 'work') >= 1) {
                $team[] = $base + ['source' => 'client', 'level' => null];
            } elseif ($rows->has($u->id) && $u->clients->contains('id', $clientId)) {
                $row = $rows[$u->id];
                $team[] = $base + [
                    'source' => 'work',
                    'level' => $row->level,
                    'tasks' => $row->tasks_level ?? $row->level,
                    'files' => $row->files_level ?? $row->level,
                    'share' => $row->share_percent !== null ? (float) $row->share_percent : null,
                    'share_amount' => $row->share_percent !== null ? WorkShares::amount($sum['base'], (float) $row->share_percent) / 100 : null,
                    'paid_out_at' => $row->paid_out_at ? \Illuminate\Support\Carbon::parse($row->paid_out_at)->toDateString() : null,
                    'owed' => $row->share_percent !== null && $sum['fully_paid'],
                    'max' => ['work' => 'manage', 'tasks' => $this->ceiling($u, 'tasks'), 'files' => $this->ceiling($u, 'files')],
                ];
            } elseif ($u->can('clients.view')) {
                $candidates[] = $base;
            }
        }

        $shares = $request->user()?->can('money.view') ? [
            'supported' => $sum['supported'],
            'basis' => $sum['basis'],
            'price' => $sum['price'] / 100,
            'expenses' => $sum['expenses'] / 100,
            'base' => $sum['base'] / 100,
            'fully_paid' => $sum['fully_paid'],
            'total_percent' => (float) collect($team)->sum(fn ($p) => $p['share'] ?? 0),
        ] : null;

        return response()->json(['data' => ['team' => $team, 'candidates' => $candidates, 'shares' => $shares]]);
    }

    public function add(Request $request, Engagement $engagement): JsonResponse
    {
        $data = $request->validate([
            'user_ids' => ['required', 'array', 'min:1', 'max:50'],
            'user_ids.*' => ['integer', 'exists:users,id'],
            'level' => ['nullable', 'in:see,manage'],
        ]);
        $level = $data['level'] ?? 'see';
        $this->guardLevel($request->user(), $engagement, $level);
        $clientId = (int) $engagement->client_id;

        foreach (User::with(['roles', 'clients'])->whereIn('id', $data['user_ids'])->get() as $u) {
            if ($u->isOwner() || $u->seesAllClients()) {
                continue;
            }
            if (! $u->can('clients.view')) {
                throw ValidationException::withMessages(['user_ids' => $u->name.' has a role that cannot open clients.']);
            }
            DB::transaction(function () use ($u, $engagement, $clientId, $level) {
                $assigned = $u->clients->firstWhere('id', $clientId);
                if (! $assigned) {
                    // New on this client: only this work, with its tasks and files.
                    $u->clients()->attach($clientId, ['access' => json_encode(['work' => 'selected', 'files' => 'selected', 'tasks' => 'selected', 'logins' => 'none', 'money' => 'none', 'whatsapp' => 'none'])]);
                } else {
                    $raw = $assigned->pivot->access;
                    $map = is_string($raw) ? (json_decode($raw, true) ?: null) : $raw;
                    if ($map !== null && ($map['work'] ?? 'manage') === 'none') {
                        $map['work'] = 'selected';
                        foreach (['files', 'tasks'] as $area) {
                            if (($map[$area] ?? 'manage') === 'none') {
                                $map[$area] = 'selected';
                            }
                        }
                        $u->clients()->updateExistingPivot($clientId, ['access' => json_encode($map)]);
                    }
                }
                // Already has the whole client: nothing to add here.
                ClientScope::forget();
                if (ClientScope::level($u->fresh(), $clientId, 'work') >= 1) {
                    return;
                }
                DB::table('client_item_access')->updateOrInsert(
                    ['user_id' => $u->id, 'kind' => 'engagement', 'item_id' => $engagement->id],
                    ['client_id' => $clientId, 'level' => $level, 'created_at' => now(), 'updated_at' => now()],
                );
            });
        }
        ClientScope::forget();

        return $this->index($request, $engagement);
    }

    public function setLevel(Request $request, Engagement $engagement, User $user): JsonResponse
    {
        $data = $request->validate([
            'level' => ['nullable', 'in:see,manage'],
            'tasks' => ['nullable', 'in:none,see,manage'],
            'files' => ['nullable', 'in:none,see,manage'],
            'share' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'paid' => ['nullable', 'boolean'],
        ]);
        $set = ['updated_at' => now()];
        if ($request->has('paid')) {
            $this->setPayout($request, $engagement, $user, (bool) $data['paid'], $set);
        }
        if ($request->has('share')) {
            $this->setShare($request, $engagement, $user, $data['share'] ?? null, $set);
        }
        if (isset($data['level'])) {
            $this->guardLevel($request->user(), $engagement, $data['level']);
            $set['level'] = $data['level'];
        }
        foreach (['tasks', 'files'] as $area) {
            if (isset($data[$area])) {
                if (ClientScope::RANK[$data[$area]] > ClientScope::RANK[$this->ceiling($user, $area)]) {
                    throw ValidationException::withMessages([$area => $user->name."'s role does not allow that for ".$area.'.']);
                }
                $this->guardArea($request->user(), $engagement, $area, $data[$area]);
                $set[$area.'_level'] = $data[$area];
            }
        }
        $done = DB::table('client_item_access')
            ->where(['user_id' => $user->id, 'kind' => 'engagement', 'item_id' => $engagement->id])
            ->update($set);
        abort_if($done === 0, 404);
        ClientScope::forget();

        return $this->index($request, $engagement);
    }

    public function remove(Request $request, Engagement $engagement, User $user): JsonResponse
    {
        DB::table('client_item_access')
            ->where(['user_id' => $user->id, 'kind' => 'engagement', 'item_id' => $engagement->id])
            ->delete();
        ClientScope::forget();

        return $this->index($request, $engagement);
    }

    /** Nobody gives more on a work than they hold on it. */
    private function guardLevel(User $me, Engagement $engagement, string $level): void
    {
        $clientId = (int) $engagement->client_id;
        $mine = ClientScope::level($me, $clientId, 'work');
        $have = $mine >= 1 ? $mine : ItemAccess::rank($me, 'engagement', $clientId, $engagement->id);
        if (ClientScope::RANK[$level] > $have) {
            throw ValidationException::withMessages(['level' => 'You can only give what you have yourself.']);
        }
    }

    /** The most a person's role lets them do in an area: none, see or manage. */
    private function ceiling(User $u, string $area): string
    {
        $manage = $area === 'tasks' ? 'tasks.manage' : 'clients.manage';
        $view = $area === 'tasks' ? 'tasks.view' : 'clients.view';

        return $u->can($manage) ? 'manage' : ($u->can($view) ? 'see' : 'none');
    }

    /** Nobody gives more on tasks or files than they hold themselves. */
    private function guardArea(User $me, Engagement $engagement, string $area, string $level): void
    {
        if ($me->isOwner() || $me->seesAllClients()) {
            return;
        }
        if (ClientScope::RANK[$level] > ClientScope::RANK[$this->ceiling($me, $area)]) {
            throw ValidationException::withMessages([$area => 'You can only give what you have yourself.']);
        }
    }

    /** Setting a share is money work: it needs money.manage, and the shares of a work stay within 100%. */
    /** Records, or undoes, that this person's share was paid out. Only an explicit press of "Mark as paid". */
    private function setPayout(Request $request, Engagement $engagement, User $user, bool $paid, array &$set): void
    {
        abort_unless($request->user()->can('money.manage'), 403);
        if (! $paid) {
            $set['paid_out_at'] = null;
            $set['paid_out_amount'] = null;

            return;
        }
        $row = DB::table('client_item_access')->where(['user_id' => $user->id, 'kind' => 'engagement', 'item_id' => $engagement->id])->first();
        abort_if($row === null, 404);
        $sum = WorkShares::summary($engagement);
        if ($row->share_percent === null || (float) $row->share_percent <= 0) {
            throw ValidationException::withMessages(['paid' => $user->name.' has no share on this work.']);
        }
        if (! $sum['fully_paid']) {
            throw ValidationException::withMessages(['paid' => 'The share is not owed yet: the client has not paid the whole work.']);
        }
        $set['paid_out_at'] = now();
        $set['paid_out_amount'] = WorkShares::amount($sum['base'], (float) $row->share_percent);
    }

    private function setShare(Request $request, Engagement $engagement, User $user, ?float $percent, array &$set): void
    {
        abort_unless($request->user()->can('money.manage'), 403);
        $paidRow = DB::table('client_item_access')->where(['user_id' => $user->id, 'kind' => 'engagement', 'item_id' => $engagement->id])->first();
        if ($paidRow?->paid_out_at) {
            throw ValidationException::withMessages(['share' => 'This share was already paid out. Undo the payout first.']);
        }
        if ($percent !== null && $percent > 0) {
            if (! WorkShares::supported($engagement)) {
                throw ValidationException::withMessages(['share' => 'Shares need a work with a fixed price.']);
            }
            $others = (float) DB::table('client_item_access')
                ->where(['kind' => 'engagement', 'item_id' => $engagement->id])->where('user_id', '!=', $user->id)->sum('share_percent');
            if ($others + $percent > 100) {
                throw ValidationException::withMessages(['share' => 'The shares of one work cannot add up to more than 100%.']);
            }
        }
        $set['share_percent'] = $percent !== null && $percent > 0 ? $percent : null;
    }

    /** Which amount the shares are worked out on: the price, or the price less the work's expenses. */
    public function basis(Request $request, Engagement $engagement): JsonResponse
    {
        abort_unless($request->user()->can('money.manage'), 403);
        $data = $request->validate(['basis' => ['required', 'in:price,net']]);
        $engagement->forceFill(['share_basis' => $data['basis']])->save();

        return $this->index($request, $engagement);
    }

    /** What the signed-in person is owed on a work: only their own line, never the price, the expenses or others. */
    public function mine(Request $request, Engagement $engagement): JsonResponse
    {
        $share = WorkShares::forUser($engagement, $request->user()->id);
        abort_if($share === null, 404);

        return response()->json(['data' => ['work' => $engagement->title] + $share]);
    }

    /**
     * Everything the signed-in person is owed across works: their own lines
     * only. Never the price, the costs or anyone else's share.
     */
    public function earnings(Request $request): JsonResponse
    {
        $rows = DB::table('client_item_access')
            ->where(['user_id' => $request->user()->id, 'kind' => 'engagement'])
            ->where('share_percent', '>', 0)->get();
        $works = Engagement::with('client:id,name')->whereIn('id', $rows->pluck('item_id'))->get()->keyBy('id');

        $out = [];
        $tot = ['owed' => 0, 'waiting' => 0, 'paid' => 0];
        foreach ($rows as $r) {
            $e = $works->get($r->item_id);
            if (! $e) {
                continue;
            }
            $s = WorkShares::summary($e);
            if ($r->paid_out_at) {
                $status = 'paid';
                $cents = (int) ($r->paid_out_amount ?? WorkShares::amount($s['base'], (float) $r->share_percent));
            } else {
                $status = $s['fully_paid'] ? 'owed' : 'waiting';
                $cents = WorkShares::amount($s['base'], (float) $r->share_percent);
            }
            $tot[$status] += $cents;
            $out[] = [
                'work_id' => $e->id,
                'work' => (string) $e->title,
                'client_id' => $e->client_id,
                'client' => (string) $e->client?->name,
                'percent' => (float) $r->share_percent,
                'amount' => $cents / 100,
                'status' => $status,
                'paid_at' => $r->paid_out_at ? \Illuminate\Support\Carbon::parse($r->paid_out_at)->toDateString() : null,
            ];
        }

        return response()->json(['data' => [
            'rows' => $out,
            'totals' => ['owed' => $tot['owed'] / 100, 'waiting' => $tot['waiting'] / 100, 'paid' => $tot['paid'] / 100],
        ]]);
    }
}
