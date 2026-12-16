<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Document;
use App\Models\Engagement;
use App\Models\Expense;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** Shares of a work's price for the people on it, and the expenses of one work. */
class WorkSharesTest extends TestCase
{
    use RefreshDatabase;

    private Client $client;

    private Engagement $work;

    private User $member;

    protected function setUp(): void
    {
        parent::setUp();
        $this->client = Client::create(['name' => 'Demo A', 'country' => 'Morocco', 'currency' => 'MAD']);
        $this->work = Engagement::create(['client_id' => $this->client->id, 'title' => 'Demo work', 'status' => 'active', 'billing' => 'one_off', 'budget' => 18000]);
        $role = Role::create(['name' => 'Worker', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->syncPermissions(['clients.view', 'tasks.view']);
        $this->member = User::factory()->create();
        $this->member->assignRole($role);
        Sanctum::actingAs(User::factory()->owner()->create());
        $this->postJson("/api/v1/admin/engagements/{$this->work->id}/team", ['user_ids' => [$this->member->id]])->assertOk();
    }

    private function url(string $tail = ''): string
    {
        return "/api/v1/admin/engagements/{$this->work->id}/team{$tail}";
    }

    private function invoice(int $total, int $paid): Document
    {
        $doc = Document::create(['client_id' => $this->client->id, 'engagement_id' => $this->work->id, 'type' => 'invoice', 'status' => 'sent', 'currency' => 'MAD', 'issue_date' => now(), 'tva_rate' => 0]);
        $doc->items()->create(['position' => 0, 'description' => 'Work', 'quantity' => 1, 'unit_price' => $total]);
        if ($paid > 0) {
            $doc->payments()->create(['amount' => $paid, 'paid_on' => now(), 'method' => 'cash']);
        }

        return $doc;
    }

    public function test_a_share_is_a_percent_of_the_price_and_owed_only_when_fully_paid(): void
    {
        $this->patchJson($this->url("/{$this->member->id}"), ['share' => 20])->assertOk()
            ->assertJsonFragment(['share' => 20, 'share_amount' => 3600])
            ->assertJsonPath('data.shares.fully_paid', false);

        // Half paid: not owed.
        $this->invoice(18000, 9000);
        $this->getJson($this->url())->assertJsonPath('data.shares.fully_paid', false);
        Sanctum::actingAs($this->member->fresh());
        $this->getJson("/api/v1/admin/engagements/{$this->work->id}/my-share")->assertOk()
            ->assertJsonPath('data.amount', 3600)->assertJsonPath('data.owed', false);
    }

    public function test_it_becomes_owed_when_every_invoice_is_paid_and_they_add_up_to_the_price(): void
    {
        $this->patchJson($this->url("/{$this->member->id}"), ['share' => 20])->assertOk();
        $this->invoice(9000, 9000);
        // Only half invoiced so far: the work is not fully paid.
        $this->getJson($this->url())->assertJsonPath('data.shares.fully_paid', false);
        $second = $this->invoice(9000, 4000);
        $this->getJson($this->url())->assertJsonPath('data.shares.fully_paid', false);
        $second->payments()->create(['amount' => 5000, 'paid_on' => now(), 'method' => 'cash']);
        $this->getJson($this->url())->assertJsonPath('data.shares.fully_paid', true);
    }

    public function test_net_basis_takes_the_work_expenses_off_the_price(): void
    {
        $this->patchJson($this->url("/{$this->member->id}"), ['share' => 20])->assertOk();
        $this->postJson('/api/v1/admin/expenses', ['title' => 'Stock photos', 'spent_on' => '2026-12-03', 'amount' => 600, 'category' => 'contractors', 'engagement_id' => $this->work->id])
            ->assertCreated()->assertJsonPath('data.engagement_title', 'Demo work');
        $this->patchJson("/api/v1/admin/engagements/{$this->work->id}/share-basis", ['basis' => 'net'])->assertOk()
            ->assertJsonFragment(['share_amount' => 3480])->assertJsonPath('data.shares.base', 17400);
        $this->getJson('/api/v1/admin/expenses?client_id='.$this->client->id)->assertOk()->assertJsonCount(1, 'data');
        $this->assertSame(1, Expense::whereNotNull('engagement_id')->count());
    }

    public function test_shares_of_one_work_stay_within_100_and_need_a_fixed_price(): void
    {
        $other = User::factory()->create();
        $other->assignRole($this->member->roles->first());
        $this->postJson($this->url(), ['user_ids' => [$other->id]])->assertOk();
        $this->patchJson($this->url("/{$this->member->id}"), ['share' => 70])->assertOk();
        $this->patchJson($this->url("/{$other->id}"), ['share' => 40])->assertStatus(422);
        $this->patchJson($this->url("/{$other->id}"), ['share' => 30])->assertOk();

        $monthly = Engagement::create(['client_id' => $this->client->id, 'title' => 'Retainer', 'status' => 'active', 'billing' => 'monthly', 'budget' => 2000]);
        $this->postJson("/api/v1/admin/engagements/{$monthly->id}/team", ['user_ids' => [$this->member->id]])->assertOk();
        $this->patchJson("/api/v1/admin/engagements/{$monthly->id}/team/{$this->member->id}", ['share' => 10])->assertStatus(422);
    }

    public function test_a_member_sees_only_their_own_share_and_nobody_else_does(): void
    {
        $this->patchJson($this->url("/{$this->member->id}"), ['share' => 20])->assertOk();
        Sanctum::actingAs($this->member->fresh());
        $body = $this->getJson("/api/v1/admin/engagements/{$this->work->id}/my-share")->assertOk()->json('data');
        $this->assertSame(['work', 'percent', 'amount', 'owed'], array_keys($body));
        $this->getJson($this->url())->assertForbidden();

        $stranger = User::factory()->create();
        $stranger->assignRole($this->member->roles->first());
        Sanctum::actingAs($stranger);
        $this->getJson("/api/v1/admin/engagements/{$this->work->id}/my-share")->assertNotFound();
    }

    public function test_payout_is_recorded_only_when_owed_and_shows_in_my_earnings(): void
    {
        $this->patchJson($this->url("/{$this->member->id}"), ['share' => 20])->assertOk();
        $doc = $this->invoice(18000, 6000);

        // Not owed yet: refused, nothing recorded.
        $this->patchJson($this->url("/{$this->member->id}"), ['paid' => true])->assertStatus(422);

        $owner = request()->user();
        Sanctum::actingAs($this->member);
        $this->getJson('/api/v1/admin/my-earnings')->assertOk()
            ->assertJsonPath('data.rows.0.status', 'waiting')
            ->assertJsonPath('data.totals.waiting', 3600);

        $doc->payments()->create(['amount' => 12000, 'paid_on' => now(), 'method' => 'cash']);
        $doc->update(['status' => 'paid']);
        $this->getJson('/api/v1/admin/my-earnings')->assertJsonPath('data.rows.0.status', 'owed')->assertJsonPath('data.totals.owed', 3600);

        // A member cannot record a payout for himself.
        $this->patchJson($this->url("/{$this->member->id}"), ['paid' => true])->assertStatus(403);

        Sanctum::actingAs(User::factory()->owner()->create());
        $this->patchJson($this->url("/{$this->member->id}"), ['paid' => true])->assertOk();
        $this->patchJson($this->url("/{$this->member->id}"), ['share' => 30])->assertStatus(422);

        Sanctum::actingAs($this->member);
        $r = $this->getJson('/api/v1/admin/my-earnings')->assertOk()
            ->assertJsonPath('data.rows.0.status', 'paid')->assertJsonPath('data.totals.paid', 3600)->assertJsonPath('data.totals.owed', 0);
        $this->assertStringNotContainsString('18000', $r->getContent());
        $this->assertArrayNotHasKey('price', $r->json('data.rows.0'));

        // Undo.
        Sanctum::actingAs(User::factory()->owner()->create());
        $this->patchJson($this->url("/{$this->member->id}"), ['paid' => false])->assertOk();
        Sanctum::actingAs($this->member);
        $this->getJson('/api/v1/admin/my-earnings')->assertJsonPath('data.rows.0.status', 'owed');
    }

    public function test_a_share_paid_out_is_not_counted_as_the_agencys_money(): void
    {
        $this->patchJson($this->url("/{$this->member->id}"), ['share' => 50])->assertOk();
        $this->invoice(18000, 18000);

        // Before the payout: everything that came in is the agency's.
        $this->getJson('/api/v1/admin/overview')->assertJsonPath('data.money.0.paid_this_month', '18000.00');

        $this->patchJson($this->url("/{$this->member->id}"), ['paid' => true])->assertOk();

        // After it: half went to the team, half stays.
        $this->getJson('/api/v1/admin/overview')
            ->assertJsonPath('data.money.0.came_in', '18000.00')
            ->assertJsonPath('data.money.0.team_paid', '9000.00')
            ->assertJsonPath('data.money.0.paid_this_month', '9000.00');

        $detail = $this->getJson('/api/v1/admin/money/came-in')->assertOk();
        $detail->assertJsonPath('data.totals.0.total', '9000.00');
        $this->assertContains('-9000.00', collect($detail->json('data.rows'))->pluck('amount')->all());

        $this->getJson('/api/v1/admin/reports/revenue')->assertOk()
            ->assertJsonPath('data.summary.collected', '18000.00')
            ->assertJsonPath('data.summary.team_paid', '9000.00')
            ->assertJsonPath('data.summary.kept', '9000.00')
            ->assertJsonPath('data.summary.profit', '9000.00');

        // Undoing the payout gives it back.
        $this->patchJson($this->url("/{$this->member->id}"), ['paid' => false])->assertOk();
        $this->getJson('/api/v1/admin/overview')->assertJsonPath('data.money.0.paid_this_month', '18000.00');
    }
}
