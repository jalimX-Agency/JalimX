<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Facades\DB;

/**
 * Item by item access, for an area an owner set to "selected" on a client.
 *
 * Only items with a row are reachable; anything new has none, so it is
 * hidden until ticked. Areas that are not "selected" never come here.
 */
final class ItemAccess
{
    /** area => item kind */
    public const KINDS = ['work' => 'engagement', 'files' => 'attachment', 'tasks' => 'task', 'logins' => 'credential'];

    /** @var array<int, array<string, array<int, array<int, int>>>> user => kind => client => item => rank */
    private static array $cache = [];

    public static function forget(): void
    {
        self::$cache = [];
    }

    /** @return array<string, array<int, array<int, int>>> */
    private static function load(User $user): array
    {
        if (! isset(self::$cache[$user->id])) {
            $out = [];
            foreach (DB::table('client_item_access')->where('user_id', $user->id)->get() as $row) {
                $rank = ClientScope::RANK[$row->level] ?? 0;
                $out[$row->kind][(int) $row->client_id][(int) $row->item_id] = $rank;
                if ($row->kind === 'engagement') {
                    // Tasks and files of a work: their own level, else the work's.
                    foreach (['tasks', 'files'] as $area) {
                        $own = $row->{$area.'_level'} ?? null;
                        $out['engagement:'.$area][(int) $row->client_id][(int) $row->item_id] = $own === null ? $rank : (ClientScope::RANK[$own] ?? 0);
                    }
                }
            }
            self::$cache[$user->id] = $out;
        }

        return self::$cache[$user->id];
    }

    /** The rank of one item for this person: 0 when never granted. */
    public static function rank(?User $user, string $kind, int $clientId, int $itemId): int
    {
        if (! $user) {
            return 0;
        }

        return self::load($user)[$kind][$clientId][$itemId] ?? 0;
    }

    /**
     * Granted item ids of a kind, only on clients where the area is still
     * "selected": a grant left behind after the area changed grants nothing.
     *
     * @return list<int>
     */
    public static function ids(?User $user, string $area, int $minRank = 1): array
    {
        if (! $user || ClientScope::ids($user) === null) {
            return [];
        }
        $kind = self::KINDS[$area] ?? null;
        $out = [];
        foreach (self::load($user)[$kind] ?? [] as $clientId => $items) {
            if (ClientScope::mode($user, $clientId, $area) !== 'selected') {
                continue;
            }
            foreach ($items as $id => $rank) {
                if ($rank >= $minRank) {
                    $out[] = $id;
                }
            }
        }

        return $out;
    }

    /**
     * The works this person was given, one by one, whose tasks or files they
     * follow: only where both the works and the area are picked item by item.
     *
     * @return array<int, int> work id => rank
     */
    public static function workRanks(?User $user, int $clientId, string $area): array
    {
        if (! $user || ! in_array($area, ['tasks', 'files'], true)
            || ClientScope::mode($user, $clientId, 'work') !== 'selected'
            || ClientScope::mode($user, $clientId, $area) !== 'selected') {
            return [];
        }

        return array_filter(self::load($user)['engagement:'.$area][$clientId] ?? [], fn ($rank) => $rank >= 1);
    }

    /** The rank a task or file gets from its work's team, 0 when none. */
    public static function viaWork(?User $user, int $clientId, string $area, ?int $workId): int
    {
        return $workId ? (self::workRanks($user, $clientId, $area)[$workId] ?? 0) : 0;
    }

    /** Work ids to follow for tasks or files, across every client, at least this rank. @return list<int> */
    public static function followedWorkIds(?User $user, string $area, int $minRank = 1): array
    {
        if (! $user || ClientScope::ids($user) === null) {
            return [];
        }
        $out = [];
        foreach (self::load($user)['engagement'] ?? [] as $clientId => $items) {
            foreach (self::workRanks($user, (int) $clientId, $area) as $id => $rank) {
                if ($rank >= $minRank) {
                    $out[] = $id;
                }
            }
        }

        return $out;
    }

    /**
     * Narrows a query of one client's items to what this person may reach in
     * the area: everything, only the granted ones, or nothing.
     */
    public static function visible(Builder|Relation $query, ?User $user, int $clientId, string $area, string $column = 'id'): Builder
    {
        // Eager loading hands a constraint closure the relation, not a builder.
        if ($query instanceof Relation) {
            $query = $query->getQuery();
        }
        $level = ClientScope::level($user, $clientId, $area);
        if ($level >= 1) {
            return $query;
        }
        if (ClientScope::mode($user, $clientId, $area) === 'selected') {
            $ids = array_keys(self::load($user)[self::KINDS[$area]][$clientId] ?? []);

            $via = array_keys(self::workRanks($user, $clientId, $area));
            if ($via !== []) {
                return $query->where(fn ($q) => $q->whereIn($column, $ids === [] ? [0] : $ids)->orWhereIn('engagement_id', $via));
            }

            return $query->whereIn($column, $ids === [] ? [0] : $ids);
        }

        return $query->whereRaw('1 = 0');
    }
}
