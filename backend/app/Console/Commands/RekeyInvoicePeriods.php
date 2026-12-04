<?php

namespace App\Console\Commands;

use App\Models\Document;
use App\Services\RetainerBilling;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

/**
 * Moves old retainer invoices onto the current month key.
 *
 * Dry run by default: it only lists what it would change. Nothing is written
 * without --apply, and cancelled invoices are never touched.
 */
class RekeyInvoicePeriods extends Command
{
    protected $signature = 'invoices:rekey-periods {--apply : Write the changes}';

    protected $description = 'List (or fix with --apply) retainer invoices whose month key predates the cycle change';

    public function handle(): int
    {
        $rows = [];

        Document::query()
            ->where('type', 'invoice')
            ->where('status', '!=', 'cancelled')
            ->whereNotNull('engagement_id')
            ->whereNotNull('period')
            ->with('engagement')
            ->get()
            ->each(function (Document $d) use (&$rows) {
                if (! $d->engagement || ! $d->issue_date) {
                    return;
                }

                $base = $d->issue_date->copy()->startOfMonth();
                foreach ([-1, 0, 1, 2] as $shift) {
                    $month = $base->copy()->addMonthsNoOverflow($shift);
                    if (RetainerBilling::sameCycle($d->engagement, $month, $d)) {
                        if (! $d->period->isSameDay($month)) {
                            $rows[] = [$d, $month];
                        }

                        return;
                    }
                }
            });

        if (! $rows) {
            $this->info('Every invoice already carries the current key.');

            return self::SUCCESS;
        }

        $this->table(['Invoice', 'Period now', 'Period would be'], array_map(
            fn ($r) => [$r[0]->number ?? '#'.$r[0]->id, $r[0]->period->toDateString(), $r[1]->toDateString()],
            $rows,
        ));

        if (! $this->option('apply')) {
            $this->warn('Dry run. Nothing written. Add --apply to write.');

            return self::SUCCESS;
        }

        foreach ($rows as [$d, $month]) {
            $d->forceFill(['period' => $month->toDateString()])->save();
        }
        $this->info(count($rows).' invoice(s) re-keyed.');

        return self::SUCCESS;
    }
}
