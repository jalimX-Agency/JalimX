<?php

namespace App\Console\Commands;

use App\Services\InvoiceReminders;
use App\Support\InvoicingSettings;
use Illuminate\Console\Command;

/** Sends overdue-invoice reminders, if they are switched on. */
class SendInvoiceReminders extends Command
{
    protected $signature = 'invoices:send-reminders';

    protected $description = 'WhatsApp the clients whose invoices are overdue (off unless enabled in settings)';

    public function handle(InvoiceReminders $reminders): int
    {
        if (! InvoicingSettings::get('reminders_enabled')) {
            $this->info('Invoice reminders are switched off in the invoicing settings.');

            return self::SUCCESS;
        }

        $result = $reminders->run();
        $this->info("{$result['sent']} reminder(s) sent, {$result['failed']} failed.");

        return self::SUCCESS;
    }
}
