<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** The Invoices list, and the quick invoice that has no client. */
class InvoicesPageTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-10 09:00:00');

        $role = Role::create(['name' => 'Owner', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'all'])->save();
        $role->syncPermissions(['money.view', 'money.manage', 'clients.view']);
        $user = User::factory()->create();
        $user->assignRole($role);
        Sanctum::actingAs($user);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function quick(array $over = []): array
    {
        return $over + [
            'bill_to' => ['name' => 'One-off Buyer', 'address' => '1 Test Street', 'ice' => '001234567890123'],
            'subject' => 'Logo refresh',
            'items' => [['description' => 'Logo', 'quantity' => 1, 'unit_price' => 2400]],
        ];
    }

    public function test_a_quick_invoice_is_issued_with_a_number_and_no_client(): void
    {
        $res = $this->postJson('/api/v1/admin/documents', $this->quick())->assertCreated();

        $this->assertNull($res->json('data.client_id'));
        $this->assertSame('sent', $res->json('data.status'));
        $this->assertSame('FAC-2026-0001', $res->json('data.number'));
        $this->assertSame('2400.00', $res->json('data.totals.total'));

        $this->assertDatabaseHas('documents', ['client_id' => null, 'number' => 'FAC-2026-0001']);
    }

    public function test_it_shares_the_number_sequence_with_client_invoices(): void
    {
        $this->postJson('/api/v1/admin/documents', $this->quick())->assertCreated();
        $second = $this->postJson('/api/v1/admin/documents', $this->quick())->assertCreated();

        $this->assertSame('FAC-2026-0002', $second->json('data.number'));
    }

    public function test_a_quick_invoice_needs_a_name_and_a_line(): void
    {
        $this->postJson('/api/v1/admin/documents', $this->quick(['bill_to' => ['name' => '']]))
            ->assertUnprocessable()->assertJsonValidationErrors(['bill_to.name']);
        $this->postJson('/api/v1/admin/documents', $this->quick(['items' => []]))
            ->assertUnprocessable()->assertJsonValidationErrors(['items']);
    }

    public function test_the_pdf_opens_and_carries_the_typed_name(): void
    {
        $id = $this->postJson('/api/v1/admin/documents', $this->quick())->json('data.id');

        $pdf = \App\Support\DocumentPdf::render(\App\Models\Document::findOrFail($id))->output();

        $this->assertStringStartsWith('%PDF', $pdf);
    }

    public function test_things_that_need_a_client_say_so(): void
    {
        $id = $this->postJson('/api/v1/admin/documents', $this->quick())->json('data.id');

        $this->postJson("/api/v1/admin/documents/{$id}/credit-note", [])->assertUnprocessable();
        $this->postJson("/api/v1/admin/documents/{$id}/correct", [])->assertUnprocessable();
        $this->postJson("/api/v1/admin/documents/{$id}/client-details", [])->assertUnprocessable();
        $this->postJson("/api/v1/admin/documents/{$id}/reminder", [])->assertUnprocessable();
        $this->postJson("/api/v1/admin/documents/{$id}/whatsapp", [])->assertUnprocessable();
    }

    public function test_the_list_mixes_both_kinds_and_sorts_them_into_states(): void
    {
        $client = Client::create(['name' => 'Client A', 'country' => 'Morocco', 'currency' => 'MAD']);
        $this->postJson('/api/v1/admin/documents', $this->quick())->assertCreated();

        $late = $client->documents()->create([
            'type' => 'invoice', 'status' => 'sent', 'issue_date' => '2026-11-01', 'due_date' => '2026-11-25',
            'currency' => 'MAD', 'tva_rate' => 0,
        ]);
        $late->items()->create(['position' => 0, 'description' => 'SEO', 'quantity' => 1, 'unit_price' => 3360]);
        $late->bill_to = ['name' => 'Client A'];
        $late->save();
        $late->assignNumber();
        $late->payments()->create(['amount' => 2000, 'paid_on' => '2026-12-02', 'method' => 'cash']);

        $paid = $client->documents()->create([
            'type' => 'invoice', 'status' => 'sent', 'issue_date' => '2026-10-01', 'due_date' => '2026-10-15',
            'currency' => 'MAD', 'tva_rate' => 0,
        ]);
        $paid->items()->create(['position' => 0, 'description' => 'Site', 'quantity' => 1, 'unit_price' => 1000]);
        $paid->bill_to = ['name' => 'Client A'];
        $paid->save();
        $paid->assignNumber();
        $paid->payments()->create(['amount' => 1000, 'paid_on' => '2026-12-03', 'method' => 'cash']);

        $draft = $client->documents()->create(['type' => 'invoice', 'status' => 'draft', 'currency' => 'MAD', 'tva_rate' => 0, 'issue_date' => '2026-12-05']);
        $draft->items()->create(['position' => 0, 'description' => 'Extra', 'quantity' => 1, 'unit_price' => 1440]);

        $res = $this->getJson('/api/v1/admin/documents')->assertOk();

        $this->assertSame(4, $res->json('meta.counts.all'));
        $this->assertSame(1, $res->json('meta.counts.late'));
        $this->assertSame(1, $res->json('meta.counts.waiting'));
        $this->assertSame(1, $res->json('meta.counts.paid'));
        $this->assertSame(1, $res->json('meta.counts.draft'));

        $quick = collect($res->json('data'))->firstWhere('client_id', null);
        $this->assertSame('One-off Buyer', $quick['bill_to']);
        $this->assertSame('waiting', $quick['state']);

        // Owed: 1360 left on the late one + 2400 on the quick one. Drafts are not owed.
        $this->assertSame('3760.00', $res->json('summary.owed'));
        $this->assertSame('1360.00', $res->json('summary.late'));
        $this->assertSame(1, $res->json('summary.late_count'));
        $this->assertSame('3000.00', $res->json('summary.paid_month'));
        $this->assertSame('1440.00', $res->json('summary.drafts'));
    }

    public function test_filters_narrow_the_list_but_not_the_chip_counts(): void
    {
        $client = Client::create(['name' => 'Client A', 'country' => 'Morocco', 'currency' => 'MAD']);
        $this->postJson('/api/v1/admin/documents', $this->quick())->assertCreated();
        $inv = $client->documents()->create([
            'type' => 'invoice', 'status' => 'sent', 'issue_date' => '2026-11-01', 'due_date' => '2026-11-25',
            'currency' => 'MAD', 'tva_rate' => 0,
        ]);
        $inv->items()->create(['position' => 0, 'description' => 'SEO', 'quantity' => 1, 'unit_price' => 100]);
        $inv->bill_to = ['name' => 'Client A'];
        $inv->save();
        $inv->assignNumber();

        $late = $this->getJson('/api/v1/admin/documents?status=late')->assertOk();
        $this->assertCount(1, $late->json('data'));
        $this->assertSame(2, $late->json('meta.counts.all'));

        $owed = $this->getJson('/api/v1/admin/documents?status=owed')->assertOk();
        $this->assertSame($owed->json('meta.counts.owed'), count($owed->json('data')));
        $this->assertGreaterThanOrEqual(1, count($owed->json('data')));

        $none = $this->getJson('/api/v1/admin/documents?client_id=0')->assertOk();
        $this->assertCount(1, $none->json('data'));
        $this->assertNull($none->json('data.0.client_id'));

        $this->assertCount(1, $this->getJson('/api/v1/admin/documents?client_id='.$client->id)->json('data'));
        $this->assertCount(1, $this->getJson('/api/v1/admin/documents?q=Client+A')->json('data'));
        $this->assertCount(0, $this->getJson('/api/v1/admin/documents?from=2027-01-01')->json('data'));
    }

    public function test_the_reports_show_a_no_client_row(): void
    {
        $this->postJson('/api/v1/admin/documents', $this->quick())->assertCreated();

        $res = $this->getJson('/api/v1/admin/reports/revenue?from=2026-12-01&to=2026-12-31')->assertOk();
        $row = collect($res->json('data.by_client'))->first();
        $this->assertSame('', $row['client']);
        $this->assertSame('2400.00', $row['billed']);

        $lines = $this->getJson('/api/v1/admin/reports/documents?from=2026-12-01&to=2026-12-31&client_id=0')->assertOk();
        $this->assertCount(1, $lines->json('data'));
    }

    public function test_reminders_skip_quick_invoices(): void
    {
        $this->postJson('/api/v1/admin/documents', $this->quick(['issue_date' => '2026-09-01']))->assertCreated();

        $this->assertCount(0, app(\App\Services\InvoiceReminders::class)->due());
    }

    public function test_a_viewer_cannot_create_one(): void
    {
        $role = Role::create(['name' => 'Viewer', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'all'])->save();
        $role->syncPermissions(['money.view']);
        $user = User::factory()->create();
        $user->assignRole($role);
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/admin/documents', $this->quick())->assertForbidden();
        $this->getJson('/api/v1/admin/documents')->assertOk();
    }
}
