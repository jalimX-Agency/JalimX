<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Shares paid out to the team: money that came in from a client and went
 * straight out to the person who did the work.
 *
 * It counts on the day it was marked as paid, in the client's currency, and
 * comes off what the agency keeps: on Today's "Came in" and in the reports'
 * profit. A share that is only owed is not money out yet and changes nothing.
 */
final class TeamPayouts
{
    /**
     * Payouts marked between two moments, on clients whose money the viewer may see.
     *
     * @return Collection<int, object{user_id:int, person:string, engagement_id:int, title:string, client_id:int, client:string, currency:string, paid_at:string, amount_c:int}>
     */
    public static function between(?User $viewer, Carbon $from, Carbon $to): Collection
    {
        $rows = DB::table('client_item_access as a')
            ->join('engagements as e', 'e.id', '=', 'a.item_id')
            ->join('clients as c', 'c.id', '=', 'e.client_id')
            ->join('users as u', 'u.id', '=', 'a.user_id')
            ->where('a.kind', 'engagement')
            ->whereNotNull('a.paid_out_at')
            ->whereNotNull('a.paid_out_amount')
            ->whereBetween('a.paid_out_at', [$from, $to])
            ->orderByDesc('a.paid_out_at')
            ->get([
                'a.user_id', 'u.name as person', 'e.id as engagement_id', 'e.title',
                'c.id as client_id', 'c.name as client', 'c.currency', 'a.paid_out_at', 'a.paid_out_amount',
            ]);

        // Someone limited to their clients sees only those clients' payouts.
        $ids = ClientScope::idsFor($viewer, 'money');

        return $rows
            ->filter(fn ($r) => $ids === null || in_array((int) $r->client_id, $ids, true))
            ->map(fn ($r) => (object) [
                'user_id' => (int) $r->user_id,
                'person' => (string) $r->person,
                'engagement_id' => (int) $r->engagement_id,
                'title' => (string) $r->title,
                'client_id' => (int) $r->client_id,
                'client' => (string) $r->client,
                'currency' => (string) ($r->currency ?: 'MAD'),
                'paid_at' => Carbon::parse($r->paid_out_at)->toDateString(),
                'amount_c' => (int) $r->paid_out_amount,
            ])
            ->values();
    }
}
