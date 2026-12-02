<?php

namespace App\Console\Commands;

use App\Models\Engagement;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;

/**
 * Work whose end date has passed becomes "done" by itself.
 *
 * The end date is the last day, so work ending today is still running.
 * Only active work moves; planned, paused and cancelled are left as they
 * are. Done work still owes the months it ran (prorated for the last one),
 * so nothing is lost from billing. Every change is written to the log.
 */
class EndExpiredWork extends Command
{
    protected $signature = 'work:end-expired {--dry-run : List what would end, change nothing}';

    protected $description = 'Mark active work as done once its end date has passed';

    public function handle(): int
    {
        $today = Carbon::today();
        $expired = Engagement::query()
            ->where('status', 'active')
            ->whereNotNull('ends_on')
            ->whereDate('ends_on', '<', $today->toDateString())
            ->with('client:id,name')
            ->get();

        foreach ($expired as $work) {
            $line = sprintf('#%d "%s" (%s) ended on %s', $work->id, $work->title, $work->client?->name, $work->ends_on->toDateString());
            $this->line(($this->option('dry-run') ? 'Would end ' : 'Ended ').$line);

            if (! $this->option('dry-run')) {
                $work->update(['status' => 'done']);
                Log::info('work:end-expired set status active -> done: '.$line);
            }
        }

        $this->info($expired->count().' expired');

        return self::SUCCESS;
    }
}
