<?php

namespace Tests\Feature;

use App\Mail\InvoiceMail;
use App\Models\Client;
use App\Models\Document;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** An invoice, and the confirmation of a payment, by email with the PDF. */
class InvoiceEmailTest extends TestCase
{
    use RefreshDatabase;

    private function invoice(?string $email = 'client@example.test', bool $issue = true): Document
    {
        Sanctum::actingAs(User::factory()->owner()->create());
        $client = Client::create(['name' => 'Riad Test', 'contact_name' => 'Omar', 'email' => $email, 'country' => 'Morocco', 'currency' => 'MAD']);
        $doc = $client->documents()->create(['type' => 'invoice', 'status' => 'draft', 'currency' => 'MAD', 'tva_rate' => 0, 'issue_date' => now(), 'due_date' => now()->addDays(10)]);
        $doc->items()->create(['position' => 0, 'description' => 'Work', 'quantity' => 1, 'unit_price' => 5000]);
        if ($issue) {
            $this->postJson("/api/v1/admin/documents/{$doc->id}/issue")->assertOk();
        }

        return $doc->refresh();
    }

    public function test_an_invoice_goes_to_the_client_with_its_pdf(): void
    {
        Mail::fake();
        $doc = $this->invoice();

        $this->postJson("/api/v1/admin/documents/{$doc->id}/email")->assertOk()
            ->assertJsonPath('data.sent_to', 'client@example.test')
            ->assertJsonPath('data.document.emailed_to', 'client@example.test');

        Mail::assertSent(InvoiceMail::class, function (InvoiceMail $m) use ($doc) {
            $m->assertSeeInHtml($doc->number);
            $m->assertSeeInHtml('5 000,00 MAD');

            return $m->hasTo('client@example.test') && count($m->attachments()) === 1;
        });
        $this->assertNotNull($doc->fresh()->emailed_at);
    }

    public function test_a_payment_confirmation_says_what_arrived_and_what_is_left(): void
    {
        Mail::fake();
        $doc = $this->invoice();
        $payment = $doc->payments()->create(['amount' => 2000, 'paid_on' => now(), 'method' => 'transfer']);

        $this->postJson("/api/v1/admin/payments/{$payment->id}/email", ['to' => 'boss@example.test'])->assertOk()
            ->assertJsonPath('data.sent_to', 'boss@example.test');

        Mail::assertSent(InvoiceMail::class, function (InvoiceMail $m) {
            $m->assertSeeInHtml('2 000,00 MAD');
            $m->assertSeeInHtml('3 000,00 MAD');

            return $m->hasTo('boss@example.test');
        });
        $this->assertNotNull($payment->fresh()->emailed_at);
        // Confirming a payment is not sending the invoice.
        $this->assertNull($doc->fresh()->emailed_at);
    }

    public function test_a_draft_and_a_client_without_an_address_are_refused(): void
    {
        Mail::fake();
        $draft = $this->invoice(issue: false);
        $this->postJson("/api/v1/admin/documents/{$draft->id}/email")->assertUnprocessable();

        $doc = $this->invoice(email: null);
        $this->postJson("/api/v1/admin/documents/{$doc->id}/email")->assertUnprocessable()->assertJsonValidationErrors('to');

        Mail::assertNothingSent();
    }

    public function test_it_needs_the_money_permission(): void
    {
        Mail::fake();
        $doc = $this->invoice();
        Sanctum::actingAs(User::factory()->create());

        $this->postJson("/api/v1/admin/documents/{$doc->id}/email")->assertForbidden();
        Mail::assertNothingSent();
    }

    public function test_the_message_that_leaves_carries_a_real_pdf(): void
    {
        $doc = $this->invoice();
        $this->postJson("/api/v1/admin/documents/{$doc->id}/email")->assertOk();

        $sent = app('mailer')->getSymfonyTransport()->messages()->last()->getOriginalMessage();
        $file = $sent->getAttachments()[0];
        $this->assertStringStartsWith('%PDF', $file->getBody());
        $this->assertStringEndsWith('.pdf', (string) $file->getFilename());
        $this->assertStringContainsString($doc->number, (string) $sent->getSubject());
    }
}
