<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Lead;
use App\Models\User;
use App\Models\WhatsAppContact;
use App\Support\InboxPulse;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** The everyday paths through the dashboard that broke without a test to say so. */
class DashboardFlowsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Sanctum::actingAs(User::factory()->owner()->create());
    }

    public function test_a_lead_becomes_one_client_however_often_it_is_converted(): void
    {
        $lead = Lead::create(['name' => 'Salma', 'company' => 'Riad Salma', 'email' => 'salma@example.test', 'message' => 'Bonjour']);

        $id = $this->postJson("/api/v1/admin/leads/{$lead->id}/convert")
            ->assertCreated()
            ->assertJsonPath('data.name', 'Riad Salma')
            ->assertJsonPath('data.currency', 'MAD')
            ->json('data.id');

        $this->postJson("/api/v1/admin/leads/{$lead->id}/convert")->assertOk()->assertJsonPath('data.id', $id);
        $this->assertSame(1, Client::where('lead_id', $lead->id)->count());
    }

    public function test_clients_and_leads_are_found_whatever_the_capitals(): void
    {
        Client::create(['name' => 'Atlas Camp', 'country' => 'Morocco', 'currency' => 'MAD']);
        Client::create(['name' => 'Riad Nour', 'country' => 'Morocco', 'currency' => 'MAD']);
        Lead::create(['name' => 'Salma', 'company' => 'Dar Atlas', 'email' => 'salma@example.test', 'message' => 'Bonjour']);

        $this->getJson('/api/v1/admin/clients?q=aTLas')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/admin/leads?q=aTLas')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_the_fifty_first_client_is_on_the_list(): void
    {
        foreach (range(1, 55) as $n) {
            Client::create(['name' => "Client {$n}", 'country' => 'Morocco', 'currency' => 'MAD']);
        }

        $this->getJson('/api/v1/admin/clients')->assertOk()->assertJsonCount(55, 'data');
    }

    public function test_the_menu_counts_conversations_waiting_not_messages(): void
    {
        $add = fn (string $wa, array $more = []) => WhatsAppContact::create(['wa_id' => $wa, 'last_message_at' => now(), 'unread' => 3] + $more);
        $add('212600000001');
        $add('212600000002');
        $add('212600000003', ['resolved_at' => now()]);
        $add('212600000004', ['later_until' => now()->addDay()]);
        InboxPulse::bump();

        $this->getJson('/api/v1/admin/inbox/pulse')->assertOk()
            ->assertJsonPath('data.conversations', 2)
            ->assertJsonPath('data.unread', 12);
    }
}
