<?php

namespace App\Mail;

use App\Models\Document;
use App\Models\Payment;
use App\Support\DocumentPdf;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Attachment;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * An issued invoice, or the confirmation of a payment on it, with the PDF
 * as it now stands. With a payment it says the money arrived and what is
 * left; without one it is the invoice itself.
 *
 * In French, like the invoice: it is read by the client, not by us.
 */
class InvoiceMail extends Mailable
{
    use Queueable;
    use SerializesModels;

    public function __construct(
        public Document $document,
        public ?Payment $payment = null,
    ) {}

    public function envelope(): Envelope
    {
        $number = $this->document->number;

        return new Envelope(
            subject: $this->payment
                ? "Paiement reçu — facture {$number}"
                : "Facture {$number} — ".config('app.name'),
            // It comes from noreply@; a client's answer should reach a person.
            replyTo: [new Address(config('mail.client_reply_to'), config('app.name'))],
        );
    }

    public function content(): Content
    {
        $currency = (string) $this->document->currency;
        $due = $this->document->balanceCentimes();
        $client = $this->document->client;

        return new Content(
            markdown: 'mail.invoice',
            with: [
                'name' => $client?->contact_name ?: $client?->name ?: ($this->document->bill_to['name'] ?? ''),
                'number' => $this->document->number,
                'subjectLine' => $this->document->subject,
                'due' => $due > 0 ? self::money($due, $currency) : null,
                'dueDate' => $this->document->due_date?->format('d/m/Y'),
                'received' => $this->payment
                    ? self::money((int) round((float) $this->payment->amount * 100), $currency)
                    : null,
                'paidOn' => $this->payment?->paid_on?->format('d/m/Y'),
            ],
        );
    }

    /** @return array<int, Attachment> */
    public function attachments(): array
    {
        return [
            Attachment::fromData(
                fn () => DocumentPdf::render($this->document)->output(),
                DocumentPdf::filename($this->document),
            )->withMime('application/pdf'),
        ];
    }

    /** "6 000,00 MAD", the way a French-reading client writes it. */
    private static function money(int $centimes, string $currency): string
    {
        return number_format($centimes / 100, 2, ',', ' ').' '.$currency;
    }
}
