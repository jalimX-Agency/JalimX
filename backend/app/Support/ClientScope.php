<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * Which clients the signed-in person may reach.
 *
 * A role set to "assigned clients" limits everything tied to a client (its
 * work, invoices, logins, tasks and WhatsApp conversations) to the clients
 * assigned to that person on the Team page. Everyone else sees every client.
 *
 * Asked many times per request, so the answer is kept for the request.
 */
final class ClientScope
{
    /** @var array<int, list<int>|null> */
    private static array $cache = [];

    /** @var array<int, array<int, array<string, string>|null>> client id => access map, per person */
    private static array $access = [];

    /** What each person may do on one assigned client, by area. */
    public const AREAS = ['work', 'files', 'tasks', 'logins', 'money', 'whatsapp'];

    /** none < see < reveal (logins only) < manage. */
    public const RANK = ['none' => 0, 'selected' => 0.5, 'see' => 1, 'reveal' => 2, 'manage' => 3];

    /** Below "see": some items of the area, picked one by one. */
    public const SELECTED = 0.5;

    /** Null means every client. */
    public static function ids(?User $user): ?array
    {
        if (! $user) {
            return [];
        }

        return self::$cache[$user->id] ??= $user->seesAllClients()
            ? null
            : $user->clients()->pluck('clients.id')->map(fn ($id) => (int) $id)->all();
    }

    public static function forget(): void
    {
        self::$cache = [];
        self::$access = [];
        ItemAccess::forget();
    }

    /**
     * The area and level a permission stands for. Null: not tied to a client area.
     *
     * @return array{0: string, 1: int}|null
     */
    public static function requirement(string $permission, string $uri = ''): ?array
    {
        [$group, $verb] = array_pad(explode('.', $permission, 2), 2, '');
        $rank = match ($verb) {
            'view' => 1,
            'reveal' => 2,
            'manage', 'reply' => 3,
            default => null,
        };
        $area = match ($group) {
            'clients' => str_contains($uri, 'attachments') ? 'files' : 'work',
            'tasks' => 'tasks',
            'logins' => 'logins',
            'money' => 'money',
            'inbox' => 'whatsapp',
            default => null,
        };

        return $area && $rank ? [$area, $rank] : null;
    }

    /**
     * The level this person has on one client in one area, as a rank.
     * Everyone who sees every client has full say, as their role allows.
     * An assignment nobody has narrowed (no access map) leaves the role as is.
     */
    public static function level(?User $user, int $clientId, string $area): int|float
    {
        if (! $user) {
            return 0;
        }
        if (self::ids($user) === null) {
            return self::RANK['manage'];
        }
        if (! isset(self::$access[$user->id])) {
            self::$access[$user->id] = [];
            foreach ($user->clients()->get() as $client) {
                $raw = $client->pivot->access ?? null;
                self::$access[$user->id][(int) $client->id] = is_string($raw) ? (json_decode($raw, true) ?: null) : (is_array($raw) ? $raw : null);
            }
        }
        if (! array_key_exists($clientId, self::$access[$user->id])) {
            return 0;
        }
        $map = self::$access[$user->id][$clientId];

        return self::RANK[$map[$area] ?? 'manage'] ?? 0;
    }

    /** "selected" when the area is picked item by item on this client, else null. */
    public static function mode(?User $user, int $clientId, string $area): ?string
    {
        if (! $user || self::ids($user) === null) {
            return null;
        }
        self::level($user, $clientId, $area);

        return (self::$access[$user->id][$clientId][$area] ?? null) === 'selected' ? 'selected' : null;
    }

    /** Client ids where the person has at least this rank in the area. Null: every client. */
    public static function idsFor(?User $user, string $area, int|float $rank = 1): ?array
    {
        $ids = self::ids($user);
        if ($ids === null) {
            return null;
        }

        return array_values(array_filter($ids, fn ($id) => self::level($user, $id, $area) >= $rank));
    }

    /** Like allows(), and the person's level on that client in the area is high enough. */
    public static function allowsArea(?User $user, ?int $clientId, string $area, int|float $rank = 1, ?string $unlinkedPermission = null): bool
    {
        if (! self::allows($user, $clientId, $unlinkedPermission)) {
            return false;
        }

        return $clientId === null || self::level($user, $clientId, $area) >= $rank;
    }

    public static function limited(?User $user): bool
    {
        return self::ids($user) !== null;
    }

    /**
     * Whether a record tied to this client (null: tied to none) is reachable.
     * A record tied to no client is reachable by a limited role only when
     * it says so: WhatsApp conversations with `inbox.unlinked`.
     */
    public static function allows(?User $user, ?int $clientId, ?string $unlinkedPermission = null): bool
    {
        $ids = self::ids($user);
        if ($ids === null) {
            return true;
        }
        if ($clientId === null) {
            return $unlinkedPermission !== null && $user->can($unlinkedPermission);
        }

        return in_array($clientId, $ids, true);
    }

    /** Narrows a query to the reachable clients, on the given column. */
    public static function apply(Builder $query, ?User $user, string $column = 'client_id', ?string $unlinkedPermission = null, ?string $area = null, int|float $rank = 1, bool $items = false): Builder
    {
        $ids = $area ? self::idsFor($user, $area, $rank) : self::ids($user);
        if ($ids === null) {
            return $query;
        }

        $withUnlinked = $unlinkedPermission !== null && $user->can($unlinkedPermission);

        // Items picked one by one on clients set to "selected".
        $granted = $area && $items ? ItemAccess::ids($user, $area, (int) ceil($rank)) : [];

        $followed = $area && $items ? ItemAccess::followedWorkIds($user, $area, (int) ceil($rank)) : [];

        return $query->where(function (Builder $q) use ($ids, $column, $withUnlinked, $granted, $followed) {
            $q->whereIn($column, $ids === [] ? [0] : $ids);
            if ($granted !== []) {
                $q->orWhereIn('id', $granted);
            }
            if ($followed !== []) {
                $q->orWhereIn('engagement_id', $followed);
            }
            if ($withUnlinked) {
                $q->orWhereNull($column);
            }
        });
    }
}
