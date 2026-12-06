<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Checked every minute so "15 minutes before" actually means 15 minutes.
// Needs something on the host actually running `php artisan schedule:run`
// each minute — Railway does not do this on its own; see docs/SETUP.md.
Schedule::command('tasks:send-reminders')->everyMinute()->withoutOverlapping();

// Work past its end date becomes "done", before the drafts are written.
Schedule::command('work:end-expired')->dailyAt('05:30')->withoutOverlapping();

// Draft the retainer invoices that are due, early each morning. Drafts only.
Schedule::command('invoices:generate-monthly')->dailyAt('06:00')->withoutOverlapping();

// Monthly expenses write their next month once it is due.
Schedule::command('expenses:repeat')->dailyAt('06:15')->withoutOverlapping();

// Overdue reminders to clients. The command does nothing unless the
// invoicing setting "reminders_enabled" has been turned on.
Schedule::command('invoices:send-reminders')->dailyAt('10:00')->withoutOverlapping();

// Proof that the host really runs `schedule:run` every minute: the status
// endpoint reads this. Without it a missing cron is invisible.
Schedule::call(fn () => Cache::forever('scheduler.heartbeat', now()->toIso8601String()))
    ->name('scheduler-heartbeat')
    ->everyMinute();

// The activity log keeps 12 months.
Schedule::command('activity:prune')->dailyAt('03:30')->withoutOverlapping();
