<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Expense;
use App\Models\User;
use App\Support\BillingProfile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** Money out: entry, VAT inside the amount, the report figures, monthly repeats. */
class ExpensesTest extends TestCase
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

    private function body(array $over = []): array
    {
        return $over + [
            'title' => 'Hosting', 'spent_on' => '2026-12-03', 'amount' => 1200,
            'category' => 'software', 'tva_rate' => 20,
        ];
    }

    public function test_vat_is_taken_out_of_the_amount_paid(): void
    {
        $res = $this->postJson('/api/v1/admin/expenses', $this->body())->assertCreated();

        $this->assertSame('1200.00', $res->json('data.amount'));
        $this->assertSame('200.00', $res->json('data.tva'));
        $this->assertSame('1000.00', $res->json('data.net'));
    }

    public function test_no_rate_means_no_vat(): void
    {
        $res = $this->postJson('/api/v1/admin/expenses', $this->body(['tva_rate' => null]))->assertCreated();

        $this->assertSame('0.00', $res->json('data.tva'));
        $this->assertSame('1200.00', $res->json('data.net'));
    }

    public function test_bad_input_is_refused(): void
    {
        $this->postJson('/api/v1/admin/expenses', $this->body(['category' => 'pizza']))->assertStatus(422);
        $this->postJson('/api/v1/admin/expenses', $this->body(['tva_rate' => 14]))->assertStatus(422);
        $this->postJson('/api/v1/admin/expenses', $this->body(['amount' => 0]))->assertStatus(422);
        $this->postJson('/api/v1/admin/expenses', $this->body(['title' => '']))->assertStatus(422);
    }

    public function test_list_update_and_delete(): void
    {
        $id = $this->postJson('/api/v1/admin/expenses', $this->body())->json('data.id');
        $this->postJson('/api/v1/admin/expenses', $this->body(['title' => 'Ads', 'category' => 'advertising', 'spent_on' => '2026-12-05']));

        $list = $this->getJson('/api/v1/admin/expenses?from=2026-12-01&to=2026-12-31')->assertOk();
        $this->assertSame(2, $list->json('meta.total'));
        $this->assertSame('Ads', $list->json('data.0.title')); // newest first

        $only = $this->getJson('/api/v1/admin/expenses?category=software')->assertOk();
        $this->assertCount(1, $only->json('data'));

        $this->putJson("/api/v1/admin/expenses/$id", $this->body(['amount' => 600, 'tva_rate' => 0]))
            ->assertOk()->assertJsonPath('data.amount', '600.00');

        $this->deleteJson("/api/v1/admin/expenses/$id")->assertOk();
        $this->assertSame(1, Expense::count());
    }

    public function test_a_viewer_can_read_but_not_write(): void
    {
        $role = Role::create(['name' => 'Viewer', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'all'])->save();
        $role->syncPermissions(['money.view']);
        $user = User::factory()->create();
        $user->assignRole($role);
        Sanctum::actingAs($user);

        $this->getJson('/api/v1/admin/expenses')->assertOk();
        $this->postJson('/api/v1/admin/expenses', $this->body())->assertForbidden();
    }

    private function issuedInvoiceWithPayment(): void
    {
        $client = Client::create(['name' => 'Riad Test', 'country' => 'Morocco', 'currency' => 'MAD']);
        $doc = $client->documents()->create([
            'type' => 'invoice', 'status' => 'draft', 'currency' => 'MAD', 'tva_rate' => 20,
            'issue_date' => '2026-12-01', 'due_date' => '2026-12-05',
        ]);
        $doc->items()->create(['description' => 'Work', 'quantity' => 1, 'unit_price' => 1000]);
        $this->postJson("/api/v1/admin/documents/{$doc->id}/issue")->assertOk();
        $doc->payments()->create(['amount' => 500, 'paid_on' => '2026-12-02', 'method' => 'cash']);

        $this->postJson('/api/v1/admin/expenses', $this->body())->assertCreated(); // 1200, VAT 200
        $this->postJson('/api/v1/admin/expenses', $this->body(['title' => 'Ads', 'category' => 'advertising', 'amount' => 300, 'tva_rate' => 0]));
    }

    public function test_not_registered_vat_stays_in_the_cost(): void
    {
        $this->issuedInvoiceWithPayment(); // Settings VAT rate is still 0

        $data = $this->getJson('/api/v1/admin/reports/revenue?from=2026-12-01&to=2026-12-31')->assertOk()->json('data');
        $s = $data['summary'];

        $this->assertFalse($s['registered']);
        $this->assertSame('1200.00', $s['billed']);      // 1000 + 20% VAT on the invoice
        $this->assertSame('500.00', $s['collected']);
        $this->assertSame('1500.00', $s['expenses']);
        $this->assertSame('0.00', $s['tva_paid']);       // nothing to deduct without registration
        $this->assertSame('700.00', $s['owed']);

        $cats = collect($data['expenses']['by_category']);
        $this->assertSame('software', $cats[0]['category']);
        $this->assertSame(80.0, (float) $cats[0]['share']);
        $this->assertSame('1500.00', $data['expenses']['by_month'][0]['amount']);
        $this->assertSame('0.00', $s['previous']['expenses']);
    }

    public function test_registered_vat_is_taken_off_both_sides(): void
    {
        BillingProfile::save(['name' => 'JalimX', 'tva_rate' => '20.00']);
        $this->issuedInvoiceWithPayment();

        $s = $this->getJson('/api/v1/admin/reports/revenue?from=2026-12-01&to=2026-12-31')->assertOk()->json('data.summary');

        $this->assertTrue($s['registered']);
        $this->assertSame('83.33', $s['tva_collected']);  // the VAT share of the 500 received
        $this->assertSame('200.00', $s['tva_paid']);
        $this->assertSame('-116.67', $s['tva_due']);      // more paid than collected: to recover
        // 500 - 83.33 VAT - (1500 - 200 VAT)
        $this->assertSame('-883.33', $s['profit']);
    }

    public function test_vat_that_cannot_be_deducted_stays_in_the_cost(): void
    {
        BillingProfile::save(['name' => 'JalimX', 'tva_rate' => '20.00']);
        $this->postJson('/api/v1/admin/expenses', $this->body(['tva_deductible' => false]))->assertCreated();

        $s = $this->getJson('/api/v1/admin/reports/revenue?from=2026-12-01&to=2026-12-31')->assertOk()->json('data.summary');

        $this->assertSame('0.00', $s['tva_paid']);
        $this->assertSame('-1200.00', $s['profit']);
    }

    public function test_the_lines_behind_a_month_are_listed(): void
    {
        $client = Client::create(['name' => 'Riad Test', 'country' => 'Morocco', 'currency' => 'MAD']);
        $doc = $client->documents()->create([
            'type' => 'invoice', 'status' => 'draft', 'currency' => 'MAD', 'tva_rate' => 0,
            'issue_date' => '2026-12-01', 'due_date' => '2026-12-05',
        ]);
        $doc->items()->create(['description' => 'Work', 'quantity' => 1, 'unit_price' => 400]);
        $this->postJson("/api/v1/admin/documents/{$doc->id}/issue")->assertOk();

        $res = $this->getJson('/api/v1/admin/reports/documents?from=2026-01-01&to=2026-12-31&month=2026-12')->assertOk();
        $this->assertCount(1, $res->json('data'));
        $this->assertSame('400.00', $res->json('data.0.total'));

        $none = $this->getJson('/api/v1/admin/reports/documents?from=2026-01-01&to=2026-12-31&month=2026-11')->assertOk();
        $this->assertCount(0, $none->json('data'));
    }

    public function test_a_monthly_expense_writes_the_next_month_once_it_is_due(): void
    {
        $this->postJson('/api/v1/admin/expenses', $this->body(['spent_on' => '2026-10-15', 'repeats' => true]))->assertCreated();

        Artisan::call('expenses:repeat');

        // 15 Nov and 15 Dec are both due by 10 Dec? Only 15 Nov is.
        $this->assertSame(2, Expense::count());
        $this->assertSame(['2026-10-15', '2026-11-15'], Expense::orderBy('spent_on')->get()->map(fn ($e) => $e->spent_on->toDateString())->all());
        $this->assertSame([false, true], Expense::orderBy('spent_on')->get()->map(fn ($e) => $e->repeats)->all());

        // Running again creates nothing new.
        Artisan::call('expenses:repeat');
        $this->assertSame(2, Expense::count());

        Carbon::setTestNow('2027-01-20 09:00:00');
        Artisan::call('expenses:repeat');
        $this->assertSame(4, Expense::count());
    }
}
