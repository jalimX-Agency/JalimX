<?php

namespace App\Console\Commands;

use App\Models\Engagement;
use App\Services\RetainerBilling;
use App\Support\InvoicingSettings;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

/**
 * Writes the draft invoice for each retainer month that has none.
 *
 * Drafts only. Nothing is numbered, issued or sent: a person reads each
 * one on Today and issues it. A month already covered by any invoice that
 * is not cancelled is left alone, so running this twice, or after the
 * invoice was written by hand, creates nothing new.
 */
class GenerateMonthlyInvoices extends Command
{
    protected $signature = 'invoices:generate-monthly {--dry-run : List what would be created, create nothing}';

    protected $description = 'Create draft invoices for retainer months that are due and not yet invoiced';

    public function handle(): int
    {
        if (! InvoicingSettings::get('auto_drafts')) {
            $this->info('Automatic drafts are switched off in the invoicing settings.');

            return self::SUCCESS;
        }

        $now = Carbon::now();
        $lookback = (int) InvoicingSettings::get('draft_lookback_months');

        $retainers = Engagement::query()
            ->where('billing', 'monthly')
            ->whereIn('status', RetainerBilling::BILLABLE_STATUSES)
            ->whereNotNull('budget')
            ->where('budget', '>', 0)
            ->with('client')
            ->get();

        $billed = RetainerBilling::billedKeys($retainers->pluck('id'));
        $created = 0;

        foreach ($retainers as $retainer) {
            foreach (RetainerBilling::months($retainer, $now, $lookback) as $month) {
                // The month's cycle has to have begun: nothing is drafted
                // for a month that has not started.
                if ($retainer->billingCycle($month)['start']->gt($now->copy()->startOfDay())) {
                    continue;
                }

                if ($billed->has($retainer->id.'|'.$month->toDateString())) {
                    continue;
                }

                if ($this->option('dry-run')) {
                    $this->line("Would draft {$retainer->title} for {$month->format('Y-m')}.");
                    $created++;

                    continue;
                }

                $document = RetainerBilling::draftFor($retainer, $month, true);
                $this->line("Drafted invoice #{$document->id}: {$retainer->title}, {$month->format('Y-m')}.");
                $created++;
            }
        }

        $this->info("{$created} draft(s) ".($this->option('dry-run') ? 'would be ' : '').'created.');

        return self::SUCCESS;
    }
}
