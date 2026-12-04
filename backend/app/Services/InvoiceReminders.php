<?php

namespace App\Services;

use App\Models\Document;
use App\Support\DocumentPdf;
use App\Support\InvoicingSettings;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Throwable;

/**
 * Chases overdue invoices on WhatsApp.
 *
 * Reuses the approved "invoice" client template (it already carries the
 * amount still to pay and the due date), so no new Meta approval is
 * needed. Nothing is sent unless reminders are switched on in the
 * invoicing settings; a person can still send one by hand.
 */
class InvoiceReminders
{
    /** @param Closure(Document): void|null $send Sends one reminder; throws on failure. */
    public function __construct(private readonly ?Closure $send = null) {}

    /** Overdue, issued, still owing, and due another reminder under the settings. */
    public function due(?Carbon $now = null): Collection
    {
        $now ??= Carbon::now();
        $first = (int) InvoicingSettings::get('reminder_first_after_days');
        $every = (int) InvoicingSettings::get('reminder_every_days');
        $max = (int) InvoicingSettings::get('reminder_max');

        return Document::query()
            ->where('type', 'invoice')
            ->where('status', 'sent')
            ->whereNotNull('client_id')
            ->whereNotNull('due_date')
            ->whereDate('due_date', '<=', $now->copy()->subDays($first)->toDateString())
            ->where('reminder_count', '<', $max)
            ->with('client', 'items', 'payments')
            ->get()
            ->filter(fn (Document $d) => $d->balanceCentimes() > 0)
            ->filter(fn (Document $d) => $d->last_reminded_at === null
                || $d->last_reminded_at->copy()->addDays($every)->lte($now))
            ->values();
    }

    /** Sends one reminder and records it. Throws when it did not go. */
    public function remind(Document $document): void
    {
        $send = $this->send ?? self::viaWhatsApp(...);
        $send($document);

        $document->forceFill([
            'reminder_count' => $document->reminder_count + 1,
            'last_reminded_at' => now(),
        ])->save();
    }

    /** @return array{sent: int, failed: int} */
    public function run(?Carbon $now = null): array
    {
        $result = ['sent' => 0, 'failed' => 0];

        if (! InvoicingSettings::get('reminders_enabled')) {
            return $result;
        }

        foreach ($this->due($now) as $document) {
            try {
                $this->remind($document);
                $result['sent']++;
            } catch (Throwable $e) {
                // A client without a number, or WhatsApp being down, must
                // not stop the others. Retried on the next run.
                report($e);
                $result['failed']++;
            }
        }

        return $result;
    }

    private static function viaWhatsApp(Document $document): void
    {
        $document->loadMissing('client', 'items', 'payments');
        $client = $document->client;
        $to = ClientMessenger::number(null, $client->phone);
        $due = $document->balanceCentimes();

        ClientMessenger::make()->send(
            'invoice',
            $to,
            [
                $client->contact_name ?: $client->name,
                $document->number,
                number_format($due / 100, 2, ',', ' ').' '.$document->currency,
                $document->due_date?->format('d/m/Y') ?? 'à réception',
            ],
            DocumentPdf::render($document)->output(),
            DocumentPdf::filename($document),
            ['document_id' => $document->id],
        );
    }
}
