<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Engagement;
use App\Models\User;
use App\Support\ClientScope;
use App\Support\ItemAccess;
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
                    'max' => ['work' => 'manage', 'tasks' => $this->ceiling($u, 'tasks'), 'files' => $this->ceiling($u, 'files')],
                ];
            } elseif ($u->can('clients.view')) {
                $candidates[] = $base;
            }
        }

        return response()->json(['data' => ['team' => $team, 'candidates' => $candidates]]);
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
        ]);
        $set = ['updated_at' => now()];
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
}
