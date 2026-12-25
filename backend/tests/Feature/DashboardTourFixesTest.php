<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Document;
use App\Models\Engagement;
use App\Models\Lead;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** What a walk through the dashboard found, so it stays found. */
class DashboardTourFixesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Sanctum::actingAs(User::factory()->owner()->create());
    }

    private function client(): Client
    {
        return Client::create(['name' => 'Riad Nour', 'country' => 'Morocco', 'currency' => 'MAD']);
    }

    private function invoice(Client $client, float $price, array $more = []): Document
    {
        $doc = $client->documents()->create([
            'type' => 'invoice', 'status' => 'sent', 'currency' => 'MAD', 'tva_rate' => 0,
            'issue_date' => now()->toDateString(), 'due_date' => now()->addDays(10)->toDateString(),
        ]);
        $doc->forceFill($more)->save();
        $doc->items()->create(['position' => 0, 'description' => 'Work', 'quantity' => 1, 'unit_price' => $price]);

        return $doc;
    }

    public function test_moving_a_lead_along_marks_it_read(): void
    {
        $lead = Lead::create(['name' => 'Salma', 'email' => 'salma@example.test', 'message' => 'Bonjour']);

        $this->patchJson("/api/v1/admin/leads/{$lead->id}", ['status' => 'contacted'])
            ->assertOk()->assertJsonPath('data.is_read', true);
        $this->getJson('/api/v1/admin/leads')->assertJsonPath('meta.unread', 0);
    }

    public function test_marking_unread_still_works(): void
    {
        $lead = Lead::create(['name' => 'Salma', 'email' => 'salma@example.test', 'message' => 'Bonjour', 'status' => 'contacted']);
        $lead->forceFill(['read_at' => now()])->save();

        $this->patchJson("/api/v1/admin/leads/{$lead->id}", ['is_read' => false])
            ->assertOk()->assertJsonPath('data.is_read', false);
    }

    public function test_late_tasks_do_not_push_this_week_off_today(): void
    {
        foreach (range(1, 60) as $n) {
            Task::create(['title' => "Late {$n}", 'due_on' => now()->subDays(3)->toDateString()]);
        }
        Task::create(['title' => 'Tomorrow', 'due_on' => now()->addDay()->toDateString()]);
        Task::create(['title' => 'Far', 'due_on' => now()->addDays(20)->toDateString()]);

        $titles = collect($this->getJson('/api/v1/admin/overview')->assertOk()->json('data.tasks'))->pluck('title');
        $this->assertContains('Tomorrow', $titles);
        $this->assertNotContains('Far', $titles);
    }

    public function test_the_client_list_says_who_owes_money(): void
    {
        $client = $this->client();
        $late = $this->invoice($client, 1000, ['due_date' => now()->subDays(5)->toDateString()]);
        $late->payments()->create(['amount' => 400, 'paid_on' => now()->toDateString(), 'method' => 'cash']);
        $credited = $this->invoice($client, 500);
        $note = $this->invoice($client, 200, ['type' => 'credit_note', 'credit_for_id' => $credited->id]);
        $this->invoice($client, 9999, ['status' => 'draft']);

        $row = $this->getJson('/api/v1/admin/clients')->assertOk()->json('data.0');
        $this->assertSame([['currency' => 'MAD', 'due' => '900.00', 'late' => '600.00']], $row['owed']);
        $this->assertSame('sent', $note->status);
    }

    public function test_the_balance_is_what_is_left_of_the_budget(): void
    {
        $client = $this->client();
        $work = Engagement::create(['client_id' => $client->id, 'title' => 'Website', 'status' => 'active', 'billing' => 'one_off', 'budget' => 12000]);
        $make = fn (string $preset) => $this->postJson("/api/v1/admin/clients/{$client->id}/documents", [
            'type' => 'invoice', 'engagement_id' => $work->id, 'preset' => $preset,
        ])->assertCreated()->json('data');

        $this->assertSame('6000.00', $make('deposit')['totals']['total']);
        $this->assertSame('6000.00', $make('balance')['totals']['total']);

        Document::query()->update(['status' => 'cancelled']);
        $this->invoice($client, 4000, ['engagement_id' => $work->id]);
        $this->assertSame('8000.00', $make('balance')['totals']['total']);
    }
}
