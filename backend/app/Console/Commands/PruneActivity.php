<?php

namespace App\Console\Commands;

use App\Models\ActivityLog;
use Illuminate\Console\Command;

/** The activity log is kept for 12 months, then forgotten. */
class PruneActivity extends Command
{
    protected $signature = 'activity:prune';

    protected $description = 'Delete activity older than 12 months';

    public function handle(): int
    {
        $n = ActivityLog::query()->where('created_at', '<', now()->subMonths(12))->delete();
        $this->info("Removed {$n} old rows.");

        return self::SUCCESS;
    }
}
