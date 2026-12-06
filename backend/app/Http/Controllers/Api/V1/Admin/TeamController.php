<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Mail\TeamInviteMail;
use App\Models\Client;
use App\Models\User;
use App\Support\Permissions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;
use Throwable;

/**
 * The people who can sign in to the dashboard.
 *
 * Someone is invited with a role, gets a one-time link to choose their own
 * password, and can be switched off later without being deleted, so what
 * they did keeps a name. Three rules hold throughout: nobody changes their
 * own role or switches themselves off, only an owner can make or touch an
 * owner, and an invite is the only way in: there is no password set here.
 */
class TeamController extends Controller
{
    private const INVITE_DAYS = 7;

    public function index(Request $request): JsonResponse
    {
        $members = User::query()->with('roles', 'clients:id')->orderBy('name')->get();

        return response()->json([
            'data' => [
                'members' => $members->map(fn (User $u) => $this->shape($u, $request->user()))->values(),
                'roles' => RoleController::rolesPayload(),
                'permissions' => Permissions::catalog(),
                // For choosing which clients someone on a limited role works on.
                'clients' => Client::query()->orderBy('name')->get(['id', 'name'])
                    ->map(fn (Client $c) => ['id' => $c->id, 'name' => (string) $c->name])->values(),
            ],
        ]);
    }

    public function invite(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email:rfc', 'max:190', Rule::unique('users', 'email')],
            'role' => ['required', 'string', Rule::exists('roles', 'name')],
            'client_ids' => ['sometimes', 'array'],
            'client_ids.*' => ['integer', 'exists:clients,id'],
        ]);

        $this->guardRole($request->user(), $data['role']);
        $this->guardClients($request->user(), $data['client_ids'] ?? []);

        $member = DB::transaction(function () use ($data, $request) {
            $member = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                // Unusable until the invite is accepted and they choose their own.
                'password' => Hash::make(Str::random(48)),
                'invited_by' => $request->user()->id,
            ]);
            $member->syncRoles([$data['role']]);
            $member->clients()->sync($data['client_ids'] ?? []);

            return $member;
        });

        [$url, $mailed, $error] = $this->sendInvite($member, $request->user());

        return response()->json([
            'data' => [
                'member' => $this->shape($member->fresh(['roles', 'clients:id']), $request->user()),
                'invite_url' => $url,
                'emailed' => $mailed,
                'email_error' => $error,
            ],
        ], 201);
    }

    /** A new link (the old one stops working), sent again. */
    public function resend(Request $request, User $user): JsonResponse
    {
        if ($user->invite_accepted_at !== null) {
            throw ValidationException::withMessages(['user' => 'This person has already joined.']);
        }
        $this->guardMember($request->user(), $user);

        [$url, $mailed, $error] = $this->sendInvite($user, $request->user());

        return response()->json([
            'data' => [
                'member' => $this->shape($user->fresh(['roles', 'clients:id']), $request->user()),
                'invite_url' => $url,
                'emailed' => $mailed,
                'email_error' => $error,
            ],
        ]);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'role' => ['sometimes', 'string', Rule::exists('roles', 'name')],
            'is_active' => ['sometimes', 'boolean'],
            // The clients this person works on, for a role limited to assigned clients.
            'client_ids' => ['sometimes', 'array'],
            'client_ids.*' => ['integer', 'exists:clients,id'],
            // What they may do on each of those clients, by area: {"12": {"money": "none", ...}}
            'client_access' => ['sometimes', 'array'],
            'client_access.*' => ['nullable', 'array'],
            'client_access.*.*' => ['string', Rule::in(array_keys(\App\Support\ClientScope::RANK))],
            // For areas set to "selected": {"12": {"logins": [{"id": 5, "level": "see"}]}}
            'client_items' => ['sometimes', 'array'],
            'client_items.*' => ['nullable', 'array'],
            'client_items.*.*' => ['array'],
            'client_items.*.*.*.id' => ['required', 'integer'],
            'client_items.*.*.*.level' => ['required', Rule::in(['see', 'reveal', 'manage'])],
        ]);

        $me = $request->user();
        $this->guardMember($me, $user);

        // Your own clients are yours to choose only if you are an owner.
        if ($user->is($me) && ! $me->isOwner() && array_key_exists('client_ids', $data)) {
            throw ValidationException::withMessages([
                'user' => 'You cannot change your own clients. Ask an owner.',
            ]);
        }

        if ($user->is($me) && (array_key_exists('role', $data) || array_key_exists('is_active', $data))) {
            throw ValidationException::withMessages([
                'user' => 'You cannot change your own role or switch yourself off. Ask another owner.',
            ]);
        }

        if (array_key_exists('role', $data)) {
            $this->guardRole($me, $data['role']);
            $user->syncRoles([$data['role']]);
        }

        if (array_key_exists('is_active', $data)) {
            $user->is_active = $data['is_active'];
            if (! $data['is_active']) {
                // Signed out everywhere: database sessions and "remember me" alike.
                $user->setRememberToken(Str::random(60));
                DB::table('sessions')->where('user_id', $user->id)->delete();
            }
        }

        if (array_key_exists('name', $data)) {
            $user->name = $data['name'];
        }

        if (array_key_exists('client_ids', $data)) {
            $this->guardClients($me, $data['client_ids']);
            $user->clients()->sync($data['client_ids']);
        }

        if (array_key_exists('client_access', $data)) {
            if ($user->is($me) && ! $me->isOwner()) {
                throw ValidationException::withMessages(['user' => 'You cannot change your own access. Ask an owner.']);
            }
            $this->saveAccess($me, $user, $data['client_access'], $data['client_items'] ?? []);
        }

        $user->save();

        return response()->json(['data' => $this->shape($user->fresh(['roles', 'clients:id']), $me)]);
    }

    /**
     * Only an invite nobody accepted can be removed. Anyone who has signed in
     * is switched off instead, so their name stays on what they did.
     */
    public function destroy(Request $request, User $user): JsonResponse
    {
        $me = $request->user();
        $this->guardMember($me, $user);

        // An invite nobody accepted is just cancelled.
        if ($user->invite_accepted_at === null) {
            $user->delete();

            return response()->json(null, 204);
        }

        /*
         * Deleting someone who has worked here is permanent, so it is the
         * owner's call, never for yourself or another owner, and the owner
         * types the person's address to prove it is the right one. What they
         * did stays in the history under their name: every record that points
         * at them is set to "nobody" by the database, not deleted.
         */
        abort_unless($me->isOwner(), 403, 'Only an owner can delete a person for good.');
        if ($user->is($me)) {
            throw ValidationException::withMessages(['user' => 'You cannot delete yourself.']);
        }
        if ($user->isOwner()) {
            throw ValidationException::withMessages(['user' => 'Make them a non-owner first. An owner cannot be deleted.']);
        }
        $request->validate(['confirm_email' => ['required', 'string']]);
        if (mb_strtolower(trim((string) $request->input('confirm_email'))) !== mb_strtolower((string) $user->email)) {
            throw ValidationException::withMessages(['confirm_email' => 'That is not their email address.']);
        }

        DB::transaction(function () use ($user) {
            // Out everywhere first: browser sessions, "remember me" and API tokens.
            $user->forceFill(['is_active' => false, 'remember_token' => Str::random(60)])->save();
            if (config('session.driver') === 'database') {
                DB::table(config('session.table', 'sessions'))->where('user_id', $user->id)->delete();
            }
            $user->tokens()->delete();
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            $user->delete();
        });

        return response()->json(null, 204);
    }

    /** @return array{0: string, 1: bool, 2: ?string} */
    private function sendInvite(User $member, User $by): array
    {
        $token = Str::random(48);
        $member->forceFill([
            'invite_token' => hash('sha256', $token),
            'invite_expires_at' => now()->addDays(self::INVITE_DAYS),
        ])->save();

        $url = rtrim((string) config('services.frontend.url'), '/').'/admin/invite?token='.$token;
        $role = $member->getRoleNames()->first() ?? 'member';

        try {
            Mail::to($member->email)->send(new TeamInviteMail($member, $url, $by->name, $role));

            return [$url, true, null];
        } catch (Throwable $e) {
            report($e);

            // The link is still good: it is shown so it can be sent another way.
            return [$url, false, Str::limit($e->getMessage(), 200)];
        }
    }

    /**
     * Only an owner can give the owner role. Anyone else can hand out only
     * roles that do no more than their own: nobody can lift another person,
     * or themselves, above what they hold.
     */
    private function guardRole(User $me, string $role): void
    {
        if ($role === Permissions::OWNER_ROLE && ! $me->isOwner()) {
            throw ValidationException::withMessages(['role' => 'Only an owner can make someone an owner.']);
        }
        if ($me->isOwner()) {
            return;
        }

        $target = Role::findByName($role, 'web');
        $mine = $me->permissionNames();
        $beyond = $target->permissions->pluck('name')->diff($mine);
        $widerScope = ($target->client_scope ?? 'all') !== 'assigned' && ! $me->seesAllClients();

        if ($beyond->isNotEmpty() || $widerScope) {
            throw ValidationException::withMessages([
                'role' => 'That role can do more than you can. Ask an owner to give it.',
            ]);
        }
    }

    /**
     * Narrows what someone may do on a client they are assigned to. Only
     * clients already assigned, only known areas, and nobody can hand out
     * more than they hold on that client themselves.
     *
     * @param  array<int|string, array<string, string>|null>  $map
     * @param  array<int|string, array<string, list<array{id: int, level: string}>>|null>  $items
     */
    private function saveAccess(User $me, User $member, array $map, array $items = []): void
    {
        $assigned = $member->clients()->pluck('clients.id')->map(fn ($id) => (int) $id)->all();
        $areas = \App\Support\ClientScope::AREAS;
        $rank = \App\Support\ClientScope::RANK;

        foreach ($map as $clientId => $levels) {
            $clientId = (int) $clientId;
            if (! in_array($clientId, $assigned, true)) {
                throw ValidationException::withMessages(['client_access' => 'Assign the client first.']);
            }
            $levels = collect($levels ?? [])->only($areas)->all();

            foreach ($levels as $area => $level) {
                if ($rank[$level] > \App\Support\ClientScope::level($me, $clientId, $area)) {
                    throw ValidationException::withMessages(['client_access' => 'You can only give what you have on this client.']);
                }
                if ($level === 'reveal' && $area !== 'logins') {
                    throw ValidationException::withMessages(['client_access' => 'Show passwords only applies to logins.']);
                }
            }

            foreach ($levels as $area => $level) {
                if ($level === 'selected' && ! isset(\App\Support\ItemAccess::KINDS[$area])) {
                    throw ValidationException::withMessages(['client_access' => 'That area cannot be picked item by item.']);
                }
            }
            $this->saveItems($me, $member, $clientId, $levels, $items[$clientId] ?? []);

            // Nothing narrowed means "as the role allows", stored as empty.
            $narrowed = collect($levels)->contains(fn ($level) => $level !== 'manage');
            $member->clients()->updateExistingPivot($clientId, ['access' => $narrowed ? json_encode($levels) : null]);
        }
        \App\Support\ClientScope::forget();
    }

    /**
     * The items picked one by one on a client, for areas set to "selected".
     * An item must belong to that client, and nobody gives more on an item
     * than they hold on it. Areas that are not "selected" keep no items.
     *
     * @param  array<string, string>  $levels
     * @param  array<string, list<array{id: int, level: string}>>  $picked
     */
    private function saveItems(User $me, User $member, int $clientId, array $levels, array $picked): void
    {
        $owners = [
            'work' => fn () => \App\Models\Engagement::query()->where('client_id', $clientId),
            'files' => fn () => \App\Models\Attachment::query()->whereHas('engagement', fn ($q) => $q->where('client_id', $clientId)),
            'tasks' => fn () => \App\Models\Task::query()->where(fn ($q) => $q->where('client_id', $clientId)->orWhereHas('engagement', fn ($e) => $e->where('client_id', $clientId))),
            'logins' => fn () => \App\Models\Credential::query()->where('client_id', $clientId),
        ];

        foreach (\App\Support\ItemAccess::KINDS as $area => $kind) {
            $selected = ($levels[$area] ?? null) === 'selected';
            if (! $selected && ! array_key_exists($area, $picked)) {
                // Left "selected": nothing stays granted.
                if (array_key_exists($area, $levels)) {
                    DB::table('client_item_access')->where(['user_id' => $member->id, 'client_id' => $clientId, 'kind' => $kind])->delete();
                }
                continue;
            }
            if (! $selected || ! array_key_exists($area, $picked)) {
                // Not "selected", or no list sent: what was granted stays as it is.
                continue;
            }
            $rows = collect($picked[$area] ?? [])->unique('id')->values();
            $valid = $owners[$area]()->whereIn('id', $rows->pluck('id'))->pluck('id')->map(fn ($id) => (int) $id)->all();
            if (count($valid) !== $rows->count()) {
                throw ValidationException::withMessages(['client_items' => 'One of those does not belong to this client.']);
            }
            $mine = \App\Support\ClientScope::level($me, $clientId, $area);
            foreach ($rows as $row) {
                $have = $mine >= 1 ? $mine : \App\Support\ItemAccess::rank($me, $kind, $clientId, (int) $row['id']);
                if (\App\Support\ClientScope::RANK[$row['level']] > $have) {
                    throw ValidationException::withMessages(['client_items' => 'You can only give what you have yourself.']);
                }
                if ($row['level'] === 'reveal' && $area !== 'logins') {
                    throw ValidationException::withMessages(['client_items' => 'Show passwords only applies to logins.']);
                }
            }
            DB::transaction(function () use ($member, $clientId, $kind, $rows) {
                DB::table('client_item_access')->where(['user_id' => $member->id, 'client_id' => $clientId, 'kind' => $kind])->delete();
                foreach ($rows as $row) {
                    DB::table('client_item_access')->insert([
                        'user_id' => $member->id, 'client_id' => $clientId, 'kind' => $kind,
                        'item_id' => (int) $row['id'], 'level' => $row['level'], 'created_at' => now(), 'updated_at' => now(),
                    ]);
                }
            });
        }
        \App\Support\ClientScope::forget();
    }

    /** What can be picked on one client, and what this member already has. */
    public function items(Request $request, User $user, \App\Models\Client $client): JsonResponse
    {
        $me = $request->user();
        $lookup = fn (string $area, $query) => \App\Support\ItemAccess::visible($query, $me, $client->id, $area);

        $granted = DB::table('client_item_access')->where(['user_id' => $user->id, 'client_id' => $client->id])->get()
            ->groupBy('kind')->map(fn ($g) => $g->map(fn ($r) => ['id' => (int) $r->item_id, 'level' => $r->level])->values());

        $taskQuery = \App\Models\Task::query()->where(fn ($q) => $q->where('client_id', $client->id)->orWhereHas('engagement', fn ($e) => $e->where('client_id', $client->id)));

        return response()->json(['data' => [
            'work' => $lookup('work', \App\Models\Engagement::query()->where('client_id', $client->id))->orderBy('title')->get(['id', 'title'])
                ->map(fn ($e) => ['id' => $e->id, 'name' => (string) $e->title]),
            'files' => $lookup('files', \App\Models\Attachment::query()->whereHas('engagement', fn ($q) => $q->where('client_id', $client->id)))
                ->with('engagement:id,title')->orderBy('name')->get(['id', 'name', 'engagement_id'])
                ->map(fn ($a) => ['id' => $a->id, 'name' => (string) $a->name, 'group' => (string) $a->engagement?->title]),
            'tasks' => $lookup('tasks', $taskQuery)->orderBy('id')->get(['id', 'title'])
                ->map(fn ($t) => ['id' => $t->id, 'name' => (string) $t->title]),
            'logins' => $lookup('logins', \App\Models\Credential::query()->where('client_id', $client->id))->orderBy('label')->get(['id', 'label'])
                ->map(fn ($c) => ['id' => $c->id, 'name' => (string) $c->label]),
            'granted' => [
                'work' => $granted['engagement'] ?? [], 'files' => $granted['attachment'] ?? [],
                'tasks' => $granted['task'] ?? [], 'logins' => $granted['credential'] ?? [],
            ],
        ]]);
    }

    /** Someone limited to their own clients can only share those clients. */
    private function guardClients(User $me, array $ids): void
    {
        $mine = \App\Support\ClientScope::ids($me);
        if ($mine === null || array_diff(array_map('intval', $ids), $mine) === []) {
            return;
        }
        throw ValidationException::withMessages(['client_ids' => 'You can only share the clients you have yourself.']);
    }

    /** Only an owner can change an owner. */
    private function guardMember(User $me, User $member): void
    {
        if ($member->isOwner() && ! $me->isOwner()) {
            abort(403, 'Only an owner can change an owner.');
        }
    }

    private function shape(User $u, User $me): array
    {
        return [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'role' => $u->roles->first()?->name,
            'sees_all_clients' => $u->seesAllClients(),
            'client_ids' => $u->clients->pluck('id')->values(),
            'client_access' => (object) $u->clients->mapWithKeys(function ($c) {
                $raw = $c->pivot->access;
                $map = is_string($raw) ? json_decode($raw, true) : $raw;

                return [(string) $c->id => $map ?: null];
            })->all(),
            'status' => $u->status(),
            'is_you' => $u->is($me),
            'invite_expires_at' => $u->invite_accepted_at === null ? $u->invite_expires_at?->toIso8601String() : null,
            'last_login_at' => $u->last_login_at?->toIso8601String(),
            'created_at' => $u->created_at?->toIso8601String(),
        ];
    }
}
