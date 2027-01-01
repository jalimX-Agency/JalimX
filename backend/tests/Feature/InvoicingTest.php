<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Document;
use App\Models\Engagement;
use App\Models\Payment;
use App\Models\User;
use App\Services\InvoiceReminders;
use App\Services\RetainerBilling;
use App\Support\DocumentPdf;
use App\Support\InvoicingSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** Money: invoices, payments, credit notes, retainers, reports, reminders. */
class InvoicingTest extends TestCase
{
    use RefreshDatabase;

    private Client $client;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-10 09:00:00');
        Cache::flush();
        $this->client = Client::create(['name' => 'Riad Test', 'country' => 'Morocco', 'currency' => 'MAD', 'phone' => '212612345678']);

        $role = Role::create(['name' => 'Owner', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'all'])->save();
        $role->syncPermissions(['money.view', 'money.manage', 'settings.manage', 'clients.view']);
        $user = User::factory()->create();
        $user->assignRole($role);
        Sanctum::actingAs($user);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function invoice(float $price = 1000, array $attrs = [], bool $issue = true): Document
    {
        $doc = $this->client->documents()->create($attrs + [
            'type' => 'invoice', 'status' => 'draft', 'currency' => 'MAD', 'tva_rate' => 0,
            'issue_date' => '2026-12-01', 'due_date' => '2026-12-05',
        ]);
        $doc->items()->create(['description' => 'Work', 'quantity' => 1, 'unit_price' => $price]);

        if ($issue) {
            $this->postJson("/api/v1/admin/documents/{$doc->id}/issue")->assertOk();
            $doc->refresh();
        }

        return $doc;
    }

    private function retainer(array $attrs = []): Engagement
    {
        return $this->client->engagements()->create($attrs + [
            'title' => 'SEO monthly', 'status' => 'active', 'billing' => 'monthly',
            'payment_timing' => 'end', 'budget' => 3000, 'starts_on' => '2026-09-01',
        ]);
    }

    public function test_balance_is_total_less_payments_less_credit_notes(): void
    {
        $doc = $this->invoice(1000);
        $doc->payments()->create(['amount' => 300, 'paid_on' => '2026-12-02', 'method' => 'cash']);

        $this->assertSame(70000, $doc->fresh()->balanceCentimes());

        $this->postJson("/api/v1/admin/documents/{$doc->id}/credit-note", ['amount' => 200])->assertCreated();
        // A draft credit note counts for nothing yet.
        $this->assertSame(70000, $doc->fresh()->balanceCentimes());

        $note = $doc->creditNotes()->first();
        $this->postJson("/api/v1/admin/documents/{$note->id}/issue")->assertOk();

        $this->assertSame(50000, $doc->fresh()->balanceCentimes());
        $this->assertStringStartsWith('AV-2026-', $note->fresh()->number);
    }

    public function test_a_credit_note_cannot_exceed_the_invoice(): void
    {
        $doc = $this->invoice(1000);
        $this->postJson("/api/v1/admin/documents/{$doc->id}/credit-note", ['amount' => 1500])->assertCreated();
        $note = $doc->creditNotes()->first();

        $this->postJson("/api/v1/admin/documents/{$note->id}/issue")->assertStatus(422);
    }

    public function test_only_an_issued_invoice_can_be_credited(): void
    {
        $draft = $this->invoice(1000, [], false);
        $this->postJson("/api/v1/admin/documents/{$draft->id}/credit-note")->assertStatus(422);
    }

    public function test_correcting_an_issued_invoice_makes_a_full_credit_note_and_a_draft_copy(): void
    {
        $doc = $this->invoice(1000, ['period' => '2026-11-01']);

        $res = $this->postJson("/api/v1/admin/documents/{$doc->id}/correct")->assertCreated();

        $this->assertSame('credit_note', $res->json('data.credit_note.type'));
        $this->assertSame('1000.00', $res->json('data.credit_note.totals.total'));
        $this->assertSame('draft', $res->json('data.replacement.status'));
        $this->assertSame('invoice', $res->json('data.replacement.type'));
        // The original is untouched.
        $this->assertSame('sent', $doc->fresh()->status);
        $this->assertNotNull($doc->fresh()->number);
    }

    public function test_an_invoice_with_payments_cannot_be_deleted(): void
    {
        $doc = $this->invoice(1000);
        $doc->payments()->create(['amount' => 100, 'paid_on' => '2026-12-02', 'method' => 'cash']);

        $this->deleteJson("/api/v1/admin/documents/{$doc->id}")->assertStatus(409);
        $this->assertNotNull(Document::find($doc->id));
        $this->assertSame(1, Payment::count());
    }

    public function test_an_invoice_with_a_credit_note_cannot_be_deleted(): void
    {
        $doc = $this->invoice(1000);
        $this->postJson("/api/v1/admin/documents/{$doc->id}/credit-note")->assertCreated();

        $this->deleteJson("/api/v1/admin/documents/{$doc->id}")->assertStatus(409);
    }

    public function test_an_unpaid_issued_invoice_and_a_draft_can_still_be_deleted(): void
    {
        $issued = $this->invoice(1000);
        $draft = $this->invoice(500, [], false);

        $this->deleteJson("/api/v1/admin/documents/{$issued->id}")->assertNoContent();
        $this->deleteJson("/api/v1/admin/documents/{$draft->id}")->assertNoContent();
    }

    public function test_numbers_follow_on_per_type_and_year(): void
    {
        $a = $this->invoice(100);
        $b = $this->invoice(100);

        $this->assertSame('FAC-2026-0001', $a->number);
        $this->assertSame('FAC-2026-0002', $b->number);
    }

    public function test_vat_and_discount_are_worked_out_in_centimes(): void
    {
        $doc = $this->client->documents()->create([
            'type' => 'invoice', 'status' => 'draft', 'currency' => 'MAD', 'tva_rate' => 20,
            'discount_type' => 'percent', 'discount_value' => 10,
        ]);
        $doc->items()->create(['description' => 'A', 'quantity' => 3, 'unit_price' => 33.33]);

        $doc->load('items');
        $this->assertSame(9999, $doc->grossCentimes());
        $this->assertSame(1000, $doc->discountCentimes());
        $this->assertSame(8999, $doc->subtotalCentimes());
        $this->assertSame(1800, $doc->tvaCentimes());
        $this->assertSame(10799, $doc->totalCentimes());
    }

    public function test_a_payment_needs_an_issued_invoice(): void
    {
        $draft = $this->invoice(1000, [], false);
        $this->postJson("/api/v1/admin/documents/{$draft->id}/payments", ['amount' => 10, 'paid_on' => '2026-12-02', 'method' => 'cash'])
            ->assertStatus(422);

        $doc = $this->invoice(1000);
        $this->postJson("/api/v1/admin/documents/{$doc->id}/payments", ['amount' => 400, 'paid_on' => '2026-12-02', 'method' => 'cash'])
            ->assertCreated()
            ->assertJsonPath('data.totals.due', '600.00');
    }

    public function test_paid_this_month_ignores_cancelled_invoices(): void
    {
        $kept = $this->invoice(1000);
        $kept->payments()->create(['amount' => 400, 'paid_on' => '2026-12-03', 'method' => 'cash']);

        $cancelled = $this->invoice(1000);
        $cancelled->payments()->create(['amount' => 900, 'paid_on' => '2026-12-04', 'method' => 'cash']);
        $this->postJson("/api/v1/admin/documents/{$cancelled->id}/status", ['status' => 'cancelled'])->assertOk();

        $money = $this->getJson('/api/v1/admin/overview')->assertOk()->json('data.money.0');
        $this->assertSame('400.00', $money['paid_this_month']);
    }

    public function test_outstanding_and_overdue_use_the_balance_after_credit(): void
    {
        $doc = $this->invoice(1000); // due 5 Dec, today is 10 Dec
        $this->postJson("/api/v1/admin/documents/{$doc->id}/credit-note", ['amount' => 1000])->assertCreated();
        $this->postJson('/api/v1/admin/documents/'.$doc->creditNotes()->first()->id.'/issue')->assertOk();

        $data = $this->getJson('/api/v1/admin/overview')->assertOk()->json('data');
        $this->assertSame('0.00', $data['money'][0]['outstanding']);
        $this->assertSame([], $data['overdue']);
    }

    public function test_the_unbilled_list_reaches_back_past_six_months_and_skips_billed_months(): void
    {
        $r = $this->retainer(['starts_on' => '2026-01-15']);
        // Feb 2026 is the first month owed. Bill it.
        $this->invoice(3000, ['engagement_id' => $r->id, 'period' => '2026-02-01'])->id;

        $rows = collect($this->getJson('/api/v1/admin/overview')->json('data.unbilled'));

        $this->assertFalse($rows->contains('period', '2026-02-01'));
        $this->assertTrue($rows->contains('period', '2026-03-01'));
        // December's month runs to the 15th; today is the 10th.
        $this->assertFalse($rows->contains('period', '2026-12-01'));
        $this->assertSame(9, $rows->count()); // Mar..Nov
    }

    public function test_a_month_joins_the_unbilled_list_the_day_it_is_due(): void
    {
        $end = $this->retainer(['starts_on' => '2026-11-21']);
        $start = $this->retainer(['starts_on' => '2026-12-21', 'payment_timing' => 'start']);
        $ended = $this->retainer(['starts_on' => '2026-11-25', 'ends_on' => '2026-12-28', 'status' => 'done']);
        $this->invoice(3000, ['engagement_id' => $end->id, 'period' => '2026-12-01']);
        $this->invoice(3000, ['engagement_id' => $ended->id, 'period' => '2026-12-01']);
        $listed = fn () => collect($this->getJson('/api/v1/admin/overview')->json('data.unbilled'))
            ->where('period', '2027-01-01')->pluck('engagement_id')->sort()->values()->all();

        // New year's day: December is billed and January's month is still running.
        Carbon::setTestNow('2027-01-01 09:00:00');
        $this->assertSame([$start->id, $ended->id], $listed());

        Carbon::setTestNow('2027-01-20 09:00:00');
        $this->assertNotContains($end->id, $listed());

        Carbon::setTestNow('2027-01-21 09:00:00');
        $this->assertContains($end->id, $listed());
    }

    public function test_a_month_is_drafted_the_day_it_is_due_and_not_before(): void
    {
        $end = $this->retainer(['starts_on' => '2026-11-21']);
        $this->invoice(3000, ['engagement_id' => $end->id, 'period' => '2026-12-01']);
        $drafts = fn () => Document::where('engagement_id', $end->id)->where('status', 'draft')->count();

        Carbon::setTestNow('2027-01-20 06:00:00');
        Artisan::call('invoices:generate-monthly');
        $this->assertSame(0, $drafts());

        Carbon::setTestNow('2027-01-21 06:00:00');
        Artisan::call('invoices:generate-monthly');
        $this->assertSame(1, $drafts());
    }

    public function test_free_work_is_never_unbilled_but_work_without_a_price_is(): void
    {
        $this->retainer(['title' => 'Free', 'budget' => 0]);
        $this->retainer(['title' => 'No price yet', 'budget' => null]);

        $titles = collect($this->getJson('/api/v1/admin/overview')->json('data.unbilled'))->pluck('title')->unique()->values()->all();
        $this->assertSame(['No price yet'], $titles);
    }

    public function test_a_cancelled_invoice_makes_its_month_owed_again(): void
    {
        $r = $this->retainer(['starts_on' => '2026-11-01']);
        $doc = $this->invoice(3000, ['engagement_id' => $r->id, 'period' => '2026-12-01']);
        $this->postJson("/api/v1/admin/documents/{$doc->id}/status", ['status' => 'cancelled'])->assertOk();

        $rows = collect($this->getJson('/api/v1/admin/overview')->json('data.unbilled'));
        $this->assertTrue($rows->contains('period', '2026-12-01'));
    }

    public function test_proration_when_the_retainer_ends_inside_the_cycle(): void
    {
        // Cycle for November: 1 Oct... with start day 1 it is 1 Nov to 30 Nov? use day 10.
        $r = $this->retainer(['starts_on' => '2026-09-10', 'ends_on' => '2026-11-24', 'budget' => 3000]);

        // November's cycle: 10 Oct to 9 Nov, full month.
        $full = RetainerBilling::amountFor($r, Carbon::parse('2026-11-01'));
        $this->assertSame(300000, $full['amount']);
        $this->assertFalse($full['prorated']);

        // December's cycle: 10 Nov to 9 Dec (30 days); it ran 10 to 24 Nov = 15 days.
        $part = RetainerBilling::amountFor($r, Carbon::parse('2026-12-01'));
        $this->assertTrue($part['prorated']);
        $this->assertSame(15, $part['days']);
        $this->assertSame(30, $part['of']);
        $this->assertSame(150000, $part['amount']);

        // January starts after it ended: nothing is owed.
        $months = RetainerBilling::months($r, Carbon::parse('2027-02-01'), 24);
        $this->assertNotContains('2027-01-01', array_map(fn ($m) => $m->toDateString(), $months));
    }

    public function test_the_month_button_bills_the_prorata_amount(): void
    {
        $r = $this->retainer(['starts_on' => '2026-09-10', 'ends_on' => '2026-11-24', 'budget' => 3000]);

        $res = $this->postJson("/api/v1/admin/clients/{$this->client->id}/documents", [
            'type' => 'invoice', 'engagement_id' => $r->id, 'preset' => 'month', 'period' => '2026-12-01',
        ])->assertCreated();

        $this->assertSame('1500.00', $res->json('data.totals.total'));
        $this->assertStringContainsString('prorata 15/30', $res->json('data.items.0.description'));
    }

    public function test_the_generator_drafts_missing_months_once_and_only_as_drafts(): void
    {
        $r = $this->retainer(['starts_on' => '2026-09-10']);

        Artisan::call('invoices:generate-monthly');

        $drafts = Document::where('engagement_id', $r->id)->get();
        $this->assertGreaterThan(0, $drafts->count());
        $this->assertSame(['draft'], $drafts->pluck('status')->unique()->all());
        $this->assertSame([null], $drafts->pluck('number')->unique()->all());
        $this->assertSame('invoice', $drafts->first()->type);

        $count = $drafts->count();
        Artisan::call('invoices:generate-monthly');
        $this->assertSame($count, Document::where('engagement_id', $r->id)->count());
    }

    public function test_generated_drafts_are_marked_automatic_and_the_overview_says_so(): void
    {
        $r = $this->retainer(['starts_on' => '2026-09-10']);
        // A draft written by hand is not automatic.
        RetainerBilling::draftFor($r, Carbon::parse('2026-12-01'));

        Artisan::call('invoices:generate-monthly');

        $manual = Document::where('engagement_id', $r->id)->whereDate('period', '2026-12-01')->sole();
        $this->assertFalse($manual->auto_generated);
        $generated = Document::where('engagement_id', $r->id)->whereDate('period', '!=', '2026-12-01')->get();
        $this->assertNotEmpty($generated);
        $this->assertSame([true], $generated->pluck('auto_generated')->unique()->all());

        $rows = collect($this->getJson('/api/v1/admin/overview')->assertOk()->json('data.drafts'));
        $this->assertTrue($rows->firstWhere('id', $generated->first()->id)['auto']);
        $this->assertFalse($rows->firstWhere('id', $manual->id)['auto']);
    }

    public function test_the_generator_skips_months_that_are_already_invoiced_or_not_yet_begun(): void
    {
        $r = $this->retainer(['starts_on' => '2026-09-10']);
        // Dec cycle: 10 Nov to 9 Dec, begun. Jan cycle starts 10 Dec: begun too.
        $this->invoice(3000, ['engagement_id' => $r->id, 'period' => '2026-12-01']);

        Artisan::call('invoices:generate-monthly');

        $periods = Document::where('engagement_id', $r->id)->pluck('period')->map(fn ($d) => $d->toDateString());
        $this->assertSame(1, $periods->filter(fn ($p) => $p === '2026-12-01')->count());
        // Nothing for February: not begun.
        $this->assertNotContains('2027-02-01', $periods->all());
    }

    public function test_the_generator_ignores_planned_paused_and_budgetless_work(): void
    {
        $this->retainer(['status' => 'planned', 'title' => 'P']);
        $this->retainer(['status' => 'paused', 'title' => 'Q']);
        $this->retainer(['budget' => null, 'title' => 'R']);

        Artisan::call('invoices:generate-monthly');

        $this->assertSame(0, Document::count());
    }

    public function test_the_generator_can_be_switched_off(): void
    {
        $this->retainer();
        InvoicingSettings::save(['auto_drafts' => false]);

        Artisan::call('invoices:generate-monthly');

        $this->assertSame(0, Document::count());
    }

    public function test_reminders_are_off_by_default_and_send_nothing(): void
    {
        $this->invoice(1000);
        $sent = [];
        $this->app->bind(InvoiceReminders::class, fn () => new InvoiceReminders(function ($d) use (&$sent) {
            $sent[] = $d->id;
        }));

        $this->assertFalse(InvoicingSettings::get('reminders_enabled'));
        Artisan::call('invoices:send-reminders');

        $this->assertSame([], $sent);
    }

    public function test_enabled_reminders_follow_the_schedule_and_stop_at_the_maximum(): void
    {
        $doc = $this->invoice(1000); // overdue since 5 Dec
        InvoicingSettings::save(['reminders_enabled' => true, 'reminder_max' => 2, 'reminder_every_days' => 7, 'reminder_first_after_days' => 1]);

        $sent = 0;
        $svc = new InvoiceReminders(function () use (&$sent) {
            $sent++;
        });

        $this->assertSame(['sent' => 1, 'failed' => 0], $svc->run());
        // Too soon for the second.
        $this->assertSame(['sent' => 0, 'failed' => 0], $svc->run());

        Carbon::setTestNow('2026-12-18 09:00:00');
        $this->assertSame(['sent' => 1, 'failed' => 0], $svc->run());

        // Maximum of two reached.
        Carbon::setTestNow('2026-12-30 09:00:00');
        $this->assertSame(['sent' => 0, 'failed' => 0], $svc->run());
        $this->assertSame(2, $doc->fresh()->reminder_count);
        $this->assertSame(2, $sent);
    }

    public function test_reminders_skip_paid_credited_and_not_yet_due_invoices(): void
    {
        InvoicingSettings::save(['reminders_enabled' => true]);

        $paid = $this->invoice(1000);
        $paid->payments()->create(['amount' => 1000, 'paid_on' => '2026-12-06', 'method' => 'cash']);
        $future = $this->invoice(1000, ['due_date' => '2026-12-31']);
        $today = $this->invoice(1000, ['due_date' => '2026-12-10']);

        $ids = (new InvoiceReminders(fn () => null))->due()->pluck('id')->all();

        $this->assertNotContains($paid->id, $ids);
        $this->assertNotContains($future->id, $ids);
        $this->assertNotContains($today->id, $ids); // first reminder is a day after the due date
    }

    public function test_a_failed_reminder_is_not_counted_and_does_not_stop_the_others(): void
    {
        $a = $this->invoice(1000);
        $b = $this->invoice(1000);
        InvoicingSettings::save(['reminders_enabled' => true]);

        $svc = new InvoiceReminders(function ($d) use ($a) {
            if ($d->id === $a->id) {
                throw new \RuntimeException('no number');
            }
        });

        $this->assertSame(['sent' => 1, 'failed' => 1], $svc->run());
        $this->assertSame(0, $a->fresh()->reminder_count);
        $this->assertSame(1, $b->fresh()->reminder_count);
    }

    public function test_the_revenue_report_groups_by_month_and_client_and_nets_credit_notes(): void
    {
        $doc = $this->invoice(1000, ['issue_date' => '2026-11-05']);
        $doc->payments()->create(['amount' => 600, 'paid_on' => '2026-12-02', 'method' => 'cash']);
        $this->invoice(500, ['issue_date' => '2026-12-03']);
        $this->postJson("/api/v1/admin/documents/{$doc->id}/credit-note", ['amount' => 100])->assertCreated();
        $note = $doc->creditNotes()->first();
        $note->update(['issue_date' => '2026-12-04']);
        $this->postJson("/api/v1/admin/documents/{$note->id}/issue")->assertOk();

        $data = $this->getJson('/api/v1/admin/reports/revenue?from=2026-11-01&to=2026-12-31')->assertOk()->json('data');
        $byMonth = collect($data['by_month'])->keyBy('month');

        $this->assertSame('1000.00', $byMonth['2026-11']['billed']);
        $this->assertSame('400.00', $byMonth['2026-12']['billed']); // 500 - 100 credit
        $this->assertSame('600.00', $byMonth['2026-12']['collected']);
        $this->assertSame('1400.00', $data['by_client'][0]['billed']);
    }

    public function test_the_csv_export_lists_issued_documents_and_defuses_formulas(): void
    {
        $this->client->update(['name' => '=HYPERLINK("x")']);
        $this->invoice(250);

        $res = $this->get('/api/v1/admin/reports/invoices.csv?from=2026-12-01&to=2026-12-31')->assertOk();
        $csv = $res->streamedContent();

        $this->assertStringContainsString('FAC-2026-0001', $csv);
        $this->assertStringContainsString("'=HYPERLINK", $csv);
        $this->assertStringContainsString('250.00', $csv);
    }

    public function test_settings_default_safe_and_validate(): void
    {
        $this->assertFalse($this->getJson('/api/v1/admin/invoicing-settings')->json('data.reminders_enabled'));

        $this->putJson('/api/v1/admin/invoicing-settings', ['reminders_enabled' => true])->assertStatus(422);

        $ok = $this->putJson('/api/v1/admin/invoicing-settings', [
            'auto_drafts' => true, 'draft_lookback_months' => 2, 'unbilled_lookback_months' => 24,
            'reminders_enabled' => true, 'reminder_first_after_days' => 2, 'reminder_every_days' => 5, 'reminder_max' => 3,
        ])->assertOk();
        $this->assertTrue($ok->json('data.reminders_enabled'));
        $this->assertSame(5, InvoicingSettings::get('reminder_every_days'));
    }

    public function test_the_scheduler_status_reports_a_stale_or_fresh_heartbeat(): void
    {
        $this->getJson('/api/v1/admin/scheduler-status')->assertJsonPath('data.running', false);

        Cache::forever('scheduler.heartbeat', now()->toIso8601String());
        $this->getJson('/api/v1/admin/scheduler-status')->assertJsonPath('data.running', true);

        Carbon::setTestNow('2026-12-10 09:10:00');
        $this->getJson('/api/v1/admin/scheduler-status')->assertJsonPath('data.running', false);
    }

    public function test_money_endpoints_need_the_money_permissions(): void
    {
        $doc = $this->invoice(100);
        $role = Role::create(['name' => 'Viewer', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'all'])->save();
        $role->syncPermissions(['clients.view']);
        $user = User::factory()->create();
        $user->assignRole($role);
        Sanctum::actingAs($user);

        $this->getJson('/api/v1/admin/reports/revenue')->assertForbidden();
        $this->getJson('/api/v1/admin/invoicing-settings')->assertForbidden();
        $this->postJson("/api/v1/admin/documents/{$doc->id}/credit-note")->assertForbidden();
    }

    public function test_the_pdf_renders_for_an_invoice_with_a_credit_note_and_for_the_note(): void
    {
        $doc = $this->invoice(1000);
        $doc->payments()->create(['amount' => 100, 'paid_on' => '2026-12-02', 'method' => 'cash']);
        $this->postJson("/api/v1/admin/documents/{$doc->id}/credit-note", ['amount' => 200])->assertCreated();
        $note = $doc->creditNotes()->first();
        $this->postJson("/api/v1/admin/documents/{$note->id}/issue")->assertOk();

        $invoicePdf = DocumentPdf::render($doc->fresh())->output();
        $notePdf = DocumentPdf::render($note->fresh())->output();

        $this->assertStringStartsWith('%PDF', $invoicePdf);
        $this->assertStringStartsWith('%PDF', $notePdf);
        $this->assertSame('AV-2026-0001.pdf', DocumentPdf::filename($note->fresh()));
    }

    private function amendBody(array $over = []): array
    {
        return $over + [
            'issue_date' => '2026-12-02',
            'due_date' => '2026-12-20',
            'reason' => 'Price agreed down',
            'items' => [['description' => 'Work', 'quantity' => 1, 'unit_price' => 800]],
        ];
    }

    public function test_an_issued_invoice_can_have_prices_and_dates_changed_with_the_same_number(): void
    {
        $doc = $this->invoice(1000);
        $number = $doc->number;

        $res = $this->putJson("/api/v1/admin/documents/{$doc->id}/amend", $this->amendBody())->assertOk();

        $this->assertSame($number, $res->json('data.number'));
        $this->assertSame('800.00', $res->json('data.totals.total'));
        $this->assertSame('2026-12-20', $res->json('data.due_date'));
        $this->assertSame('sent', $res->json('data.status'));
        $this->assertSame($number, $doc->fresh()->number);
    }

    public function test_an_amendment_is_recorded_with_who_when_before_and_after(): void
    {
        $doc = $this->invoice(1000);
        $this->putJson("/api/v1/admin/documents/{$doc->id}/amend", $this->amendBody())->assertOk();

        $rev = $this->getJson("/api/v1/admin/documents/{$doc->id}/revisions")->assertOk()->json('data.0');

        $this->assertSame('Price agreed down', $rev['reason']);
        $this->assertNotNull($rev['by']);
        $this->assertNotNull($rev['at']);
        $this->assertSame('1000.00', $rev['before']['total']);
        $this->assertSame('800.00', $rev['after']['total']);
        $this->assertSame('2026-12-05', $rev['before']['due_date']);
        $this->assertSame('2026-12-20', $rev['after']['due_date']);
    }

    public function test_an_unchanged_amendment_leaves_no_revision(): void
    {
        $doc = $this->invoice(1000);
        $this->putJson("/api/v1/admin/documents/{$doc->id}/amend", $this->amendBody([
            'issue_date' => '2026-12-01', 'due_date' => '2026-12-05',
            'items' => [['description' => 'Work', 'quantity' => 1, 'unit_price' => 1000]],
        ]))->assertOk();

        $this->assertSame(0, $doc->revisions()->count());
    }

    public function test_the_new_total_cannot_fall_below_what_is_paid_and_nothing_changes(): void
    {
        $doc = $this->invoice(1000);
        $doc->payments()->create(['amount' => 900, 'paid_on' => '2026-12-02', 'method' => 'cash']);

        $this->putJson("/api/v1/admin/documents/{$doc->id}/amend", $this->amendBody())->assertStatus(422);

        $doc = $doc->fresh()->load('items');
        $this->assertSame(100000, $doc->totalCentimes());
        $this->assertSame(0, $doc->revisions()->count());

        // Down to exactly what was paid is allowed: the invoice is then settled.
        $this->putJson("/api/v1/admin/documents/{$doc->id}/amend", $this->amendBody([
            'items' => [['description' => 'Work', 'quantity' => 1, 'unit_price' => 900]],
        ]))->assertOk()->assertJsonPath('data.settled', true);
    }

    public function test_the_new_total_cannot_fall_below_what_credit_notes_took_off_plus_payments(): void
    {
        $doc = $this->invoice(1000);
        $doc->payments()->create(['amount' => 300, 'paid_on' => '2026-12-02', 'method' => 'cash']);
        $this->postJson("/api/v1/admin/documents/{$doc->id}/credit-note", ['amount' => 400])->assertCreated();
        $this->postJson('/api/v1/admin/documents/'.$doc->creditNotes()->first()->id.'/issue')->assertOk();

        $this->putJson("/api/v1/admin/documents/{$doc->id}/amend", $this->amendBody())->assertOk(); // 800 >= 700
        $this->putJson("/api/v1/admin/documents/{$doc->id}/amend", $this->amendBody([
            'items' => [['description' => 'Work', 'quantity' => 1, 'unit_price' => 650]],
        ]))->assertStatus(422);
    }

    public function test_the_balance_follows_an_amendment(): void
    {
        $doc = $this->invoice(1000);
        $doc->payments()->create(['amount' => 300, 'paid_on' => '2026-12-02', 'method' => 'cash']);

        $this->putJson("/api/v1/admin/documents/{$doc->id}/amend", $this->amendBody())
            ->assertJsonPath('data.totals.due', '500.00');

        $this->assertSame('500.00', $this->getJson('/api/v1/admin/overview')->json('data.money.0.outstanding'));
    }

    public function test_drafts_cancelled_quotes_and_credit_notes_cannot_be_amended(): void
    {
        $draft = $this->invoice(1000, [], false);
        $this->putJson("/api/v1/admin/documents/{$draft->id}/amend", $this->amendBody())->assertStatus(422);

        $cancelled = $this->invoice(1000);
        $this->postJson("/api/v1/admin/documents/{$cancelled->id}/status", ['status' => 'cancelled'])->assertOk();
        $this->putJson("/api/v1/admin/documents/{$cancelled->id}/amend", $this->amendBody())->assertStatus(422);

        $doc = $this->invoice(1000);
        $this->postJson("/api/v1/admin/documents/{$doc->id}/credit-note")->assertCreated();
        $note = $doc->creditNotes()->first();
        $this->postJson("/api/v1/admin/documents/{$note->id}/issue")->assertOk();
        $this->putJson("/api/v1/admin/documents/{$note->id}/amend", $this->amendBody())->assertStatus(422);
    }

    public function test_amending_needs_the_manage_permission(): void
    {
        $doc = $this->invoice(1000);
        $role = Role::create(['name' => 'Reader', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'all'])->save();
        $role->syncPermissions(['money.view']);
        $user = User::factory()->create();
        $user->assignRole($role);
        Sanctum::actingAs($user);

        $this->putJson("/api/v1/admin/documents/{$doc->id}/amend", $this->amendBody())->assertForbidden();
        $this->getJson("/api/v1/admin/documents/{$doc->id}/revisions")->assertOk();
    }

    public function test_a_user_limited_to_assigned_clients_cannot_reach_other_clients_money(): void
    {
        $mine = $this->client;
        $other = Client::create(['name' => 'Other Co', 'country' => 'Morocco', 'currency' => 'MAD']);
        $theirs = $this->invoice(900);
        $theirs->forceFill(['client_id' => $other->id])->save();
        $ours = $this->invoice(100);

        $role = Role::create(['name' => 'Scoped', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->syncPermissions(['money.view', 'money.manage', 'clients.view']);
        $user = User::factory()->create();
        $user->assignRole($role);
        $user->clients()->attach($mine->id);
        Sanctum::actingAs($user);

        $this->putJson("/api/v1/admin/documents/{$theirs->id}/amend", ['reason' => 'x', 'items' => [['description' => 'a', 'quantity' => 1, 'unit_price' => 5]]])->assertNotFound();
        $this->getJson("/api/v1/admin/documents/{$theirs->id}/revisions")->assertNotFound();
        $this->postJson("/api/v1/admin/documents/{$theirs->id}/credit-note")->assertNotFound();
        $this->postJson("/api/v1/admin/documents/{$theirs->id}/correct")->assertNotFound();
        $this->postJson("/api/v1/admin/documents/{$theirs->id}/reminder")->assertNotFound();

        $report = $this->getJson('/api/v1/admin/reports/revenue?from=2026-01-01&to=2026-12-31')->assertOk();
        $this->assertSame([$mine->id], collect($report->json('data.by_client'))->pluck('client_id')->all());
        $csv = $this->get('/api/v1/admin/reports/invoices.csv?from=2026-01-01&to=2026-12-31')->streamedContent();
        $this->assertStringContainsString('Riad Test', $csv);
        $this->assertStringNotContainsString('Other Co', $csv);

        $this->putJson("/api/v1/admin/documents/{$ours->id}/amend", ['reason' => 'ok', 'items' => [['description' => 'a', 'quantity' => 1, 'unit_price' => 90]]])->assertOk();
        $this->assertSame($user->id, $ours->revisions()->first()->user_id);
    }

    public function test_amending_an_invoice_that_was_cancelled_meanwhile_is_refused(): void
    {
        $doc = $this->invoice(500);
        $doc->update(['status' => 'cancelled']);

        $this->putJson("/api/v1/admin/documents/{$doc->id}/amend", ['items' => [['description' => 'a', 'quantity' => 1, 'unit_price' => 5]]])->assertUnprocessable();
        $this->postJson("/api/v1/admin/documents/{$doc->id}/credit-note")->assertUnprocessable();
    }

    public function test_the_money_drill_down_adds_up_to_the_cards_and_respects_scope(): void
    {
        $a = $this->invoice(1000);
        $a->payments()->create(['amount' => 300, 'paid_on' => '2026-12-04', 'method' => 'cash']);
        $this->invoice(500, ['due_date' => '2026-12-01']);
        $this->retainer(['budget' => 2500]);

        $card = $this->getJson('/api/v1/admin/overview')->assertOk()->json('data.money.0');
        $owed = $this->getJson('/api/v1/admin/money/owed')->assertOk();
        $in = $this->getJson('/api/v1/admin/money/came-in')->assertOk();
        $mon = $this->getJson('/api/v1/admin/money/monthly')->assertOk();
        $this->assertSame($card['outstanding'], $owed->json('data.totals.0.total'));
        $this->assertSame($card['paid_this_month'], $in->json('data.totals.0.total'));
        $this->assertSame($card['recurring'], $mon->json('data.totals.0.total'));
        $this->assertCount(2, $owed->json('data.rows'));
        $this->assertSame('300.00', $in->json('data.rows.0.amount'));

        $other = Client::create(['name' => 'Other Co', 'country' => 'Morocco', 'currency' => 'MAD']);
        $role = Role::create(['name' => 'Scoped', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->syncPermissions(['money.view', 'clients.view']);
        $user = User::factory()->create();
        $user->assignRole($role);
        $user->clients()->attach($other->id);
        Sanctum::actingAs($user);
        foreach (['owed', 'came-in', 'monthly'] as $k) {
            $this->getJson("/api/v1/admin/money/{$k}")->assertOk()->assertJsonCount(0, 'data.rows');
        }

        $role2 = Role::create(['name' => 'NoMoney', 'guard_name' => 'web']);
        $role2->forceFill(['client_scope' => 'all'])->save();
        $role2->syncPermissions(['clients.view']);
        $u2 = User::factory()->create();
        $u2->assignRole($role2);
        Sanctum::actingAs($u2);
        $this->getJson('/api/v1/admin/money/owed')->assertForbidden();
    }

    public function test_expired_work_ends_by_itself_and_is_not_counted_as_monthly(): void
    {
        $this->retainer(['title' => 'Still running', 'budget' => 1000, 'ends_on' => '2026-12-10']);
        $gone = $this->retainer(['title' => 'Expired', 'budget' => 2000, 'ends_on' => '2026-12-09']);
        $paused = $this->retainer(['title' => 'Paused', 'status' => 'paused', 'budget' => 500, 'ends_on' => '2026-01-01']);

        // Before the job has run, the guard alone keeps it out.
        $card = $this->getJson('/api/v1/admin/overview')->json('data.money.0.recurring');
        $this->assertSame('1000.00', $card);
        $rows = $this->getJson('/api/v1/admin/money/monthly')->json('data.rows');
        $this->assertSame(['Still running'], collect($rows)->pluck('title')->all());

        Artisan::call('work:end-expired', ['--dry-run' => true]);
        $this->assertSame('active', $gone->fresh()->status);

        Artisan::call('work:end-expired');
        $this->assertSame('done', $gone->fresh()->status);
        $this->assertSame('paused', $paused->fresh()->status);
        $this->assertSame('active', Engagement::where('title', 'Still running')->first()->status);

        // Ending does not lose the months it ran: they are still owed.
        $this->assertContains('2026-12-01', collect(RetainerBilling::months($gone->fresh(), now(), 24))->map(fn ($m) => $m->toDateString())->all());
    }

    /** A day-1 retainer whose November invoice carries the pre-change month key. */
    private function oldKeyedInvoice(): array
    {
        $r = $this->retainer(['starts_on' => '2026-11-01']);
        $cycle = $r->billingCycle(Carbon::parse('2026-12-01'));
        $old = $this->invoice(3000, [
            'engagement_id' => $r->id,
            'period' => '2026-11-01',
            'issue_date' => $cycle['start']->toDateString(),
            'due_date' => $cycle['due']->toDateString(),
        ]);

        return [$r, $old];
    }

    public function test_an_invoice_with_the_old_month_key_still_counts_as_billing_its_cycle(): void
    {
        [$r] = $this->oldKeyedInvoice();

        $rows = collect($this->getJson('/api/v1/admin/overview')->json('data.unbilled'));
        $this->assertFalse($rows->contains('period', '2026-12-01'));
        $this->assertTrue(RetainerBilling::billedKeys()->has($r->id.'|2026-12-01'));
    }

    public function test_billing_a_cycle_that_already_has_an_invoice_asks_first_and_can_be_confirmed(): void
    {
        [$r, $old] = $this->oldKeyedInvoice();
        $body = ['type' => 'invoice', 'engagement_id' => $r->id, 'preset' => 'month', 'period' => '2026-12-01'];

        $this->postJson("/api/v1/admin/clients/{$this->client->id}/documents", $body)
            ->assertStatus(422)
            ->assertJsonPath('code', 'duplicate_cycle')
            ->assertJsonPath('existing.id', $old->id);

        $res = $this->postJson("/api/v1/admin/clients/{$this->client->id}/documents", $body + ['confirm_duplicate' => true])
            ->assertCreated();
        $this->assertNotNull($res->json('data.created_by'));
    }

    public function test_a_cancelled_invoice_does_not_block_billing_its_cycle(): void
    {
        [$r, $old] = $this->oldKeyedInvoice();
        $this->postJson("/api/v1/admin/documents/{$old->id}/status", ['status' => 'cancelled'])->assertOk();

        $this->postJson("/api/v1/admin/clients/{$this->client->id}/documents", [
            'type' => 'invoice', 'engagement_id' => $r->id, 'preset' => 'month', 'period' => '2026-12-01',
        ])->assertCreated();
    }

    public function test_the_person_who_writes_a_document_is_recorded(): void
    {
        $res = $this->postJson("/api/v1/admin/clients/{$this->client->id}/documents", ['type' => 'quote'])->assertCreated();
        $this->assertSame(auth()->id() ?? \App\Models\User::first()->id, $res->json('data.created_by'));
        $this->assertNotNull($res->json('data.created_by_name'));
    }
}
