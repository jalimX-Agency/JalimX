<?php

namespace App\Console\Commands;

use App\Models\Expense;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

/**
 * Writes the next month of every expense marked "repeats every month".
 *
 * Only the newest entry of a chain repeats: its copy takes over the flag
 * and the old one loses it, so running this twice creates nothing new and
 * stopping a repeat is one edit on the newest entry.
 */
class RepeatExpenses extends Command
{
    protected $signature = 'expenses:repeat';

    protected $description = 'Create the next month of repeating expenses that have come due';

    public function handle(): int
    {
        $today = Carbon::today();
        $made = 0;

        Expense::query()->where('repeats', true)->orderBy('id')->each(function (Expense $latest) use ($today, &$made) {
            // Catch up if the job missed some days, but never run away.
            for ($i = 0; $i < 12; $i++) {
                $next = $latest->spent_on->copy()->addMonthNoOverflow();
                if ($next->gt($today)) {
                    break;
                }

                $copy = $latest->replicate(['repeats']);
                $copy->spent_on = $next;
                $copy->repeats = true;
                $copy->repeat_of = $latest->repeat_of ?? $latest->id;
                $copy->save();

                $latest->forceFill(['repeats' => false])->save();
                $latest = $copy;
                $made++;
            }
        });

        $this->info("Created $made repeating expense(s).");

        return self::SUCCESS;
    }
}
