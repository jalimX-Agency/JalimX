<?php

namespace App\Support;

use App\Models\Document;
use App\Models\Engagement;
use App\Models\Expense;
use Illuminate\Support\Facades\DB;

/**
 * What the people on a work are owed out of its price.
 *
 * A share is a percent of the work price (or of the price less the work's
 * expenses). It is owed only once the client has fully paid the work: the
 * work has invoices, they add up to its price, and every one is settled.
 * Shares sit beside the money numbers and change none of them.
 */
final class WorkShares
{
    /** Works with a fixed price only: a retainer has no single price to share. */
    public static function supported(Engagement $e): bool
    {
        return $e->billing === 'one_off' && $e->budget !== null;
    }

    /** @return array{price:int,expenses:int,base:int,basis:string,fully_paid:bool,supported:bool,invoices:int,invoiced:int,paid:int} centimes */
    public static function summary(Engagement $e): array
    {
        $price = (int) round((float) $e->budget * 100);
        $expenses = (int) Expense::where('engagement_id', $e->id)->get()->sum(fn (Expense $x) => $x->amountCentimes());
        $basis = $e->share_basis === 'net' ? 'net' : 'price';
        $base = $basis === 'net' ? max(0, $price - $expenses) : $price;

        $invoices = Document::where('engagement_id', $e->id)->where('type', 'invoice')
            ->whereNotIn('status', ['draft', 'cancelled'])->with(['items', 'payments'])->get();
        $invoiced = $invoices->sum(fn (Document $d) => $d->totalCentimes() - $d->creditedCentimes());
        $paid = $invoices->sum(fn (Document $d) => $d->paidCentimes());
        $fully = self::supported($e) && $price > 0 && $invoices->isNotEmpty()
            && $invoiced >= $price && $invoices->every(fn (Document $d) => $d->balanceCentimes() === 0);

        return [
            'price' => $price, 'expenses' => $expenses, 'base' => $base, 'basis' => $basis,
            'invoices' => $invoices->count(), 'fully_paid' => $fully, 'supported' => self::supported($e), 'invoiced' => (int) $invoiced, 'paid' => (int) $paid,
        ];
    }

    public static function amount(int $base, float $percent): int
    {
        return (int) round($base * $percent / 100);
    }

    /** One person's share of one work, or null when they have none. */
    public static function forUser(Engagement $e, int $userId): ?array
    {
        $row = DB::table('client_item_access')->where(['user_id' => $userId, 'kind' => 'engagement', 'item_id' => $e->id])->first();
        $pct = $row?->share_percent;
        if ($pct === null || (float) $pct <= 0) {
            return null;
        }
        $s = self::summary($e);

        return ['percent' => (float) $pct, 'amount' => self::amount($s['base'], (float) $pct) / 100, 'owed' => $s['fully_paid']];
    }
}
