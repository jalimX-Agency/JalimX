<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** What a person may do on each client they are assigned to, area by area. */
class ClientAccessTest extends TestCase
{
    use RefreshDatabase;

    private function client(string $name = 'Demo A'): Client
    {
        return Client::create(['name' => $name, 'country' => 'Morocco', 'currency' => 'MAD']);
    }

    private function worker(array $permissions = ['clients.view', 'clients.manage', 'money.view', 'money.manage', 'logins.view', 'logins.reveal', 'tasks.view']): User
    {
        $role = Role::create(['name' => 'Worker '.uniqid(), 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->syncPermissions($permissions);
        $user = User::factory()->create();
        $user->assignRole($role);

        return $user;
    }

    private function narrow(User $user, Client $client, array $levels): void
    {
        $user->clients()->syncWithoutDetaching([$client->id => ['access' => json_encode($levels)]]);
    }

    private function body(): array
    {
        return ['name' => 'Renamed', 'country' => 'Morocco', 'currency' => 'MAD'];
    }

    public function test_an_assignment_nobody_narrowed_leaves_the_role_as_it_is(): void
    {
        $client = $this->client();
        $user = $this->worker();
        $user->clients()->sync([$client->id]);
        Sanctum::actingAs($user);

        $this->putJson("/api/v1/admin/clients/{$client->id}", $this->body())->assertOk();
        $this->getJson("/api/v1/admin/clients/{$client->id}")->assertOk()->assertJsonStructure(['data' => ['documents']]);
    }

    public function test_work_set_to_see_blocks_changes_but_not_reading(): void
    {
        $client = $this->client();
        $user = $this->worker();
        $this->narrow($user, $client, ['work' => 'see']);
        Sanctum::actingAs($user);

        $this->getJson("/api/v1/admin/clients/{$client->id}")->assertOk();
        $this->putJson("/api/v1/admin/clients/{$client->id}", $this->body())->assertForbidden();
        $this->assertSame('Demo A', $client->fresh()->name);
    }

    public function test_work_set_to_none_hides_the_client_from_the_list_and_the_page(): void
    {
        $client = $this->client();
        $user = $this->worker();
        $this->narrow($user, $client, ['work' => 'none']);
        Sanctum::actingAs($user);

        $this->getJson('/api/v1/admin/clients')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/v1/admin/clients/{$client->id}")->assertForbidden();
    }

    public function test_money_set_to_none_removes_invoices_even_with_the_role_permission(): void
    {
        $client = $this->client();
        $user = $this->worker();
        $this->narrow($user, $client, ['money' => 'none']);
        Sanctum::actingAs($user);

        $this->getJson("/api/v1/admin/clients/{$client->id}")->assertOk()->assertJsonMissingPath('data.documents');
        $this->postJson("/api/v1/admin/clients/{$client->id}/documents", [])->assertForbidden();
    }

    public function test_logins_set_to_see_cannot_show_passwords(): void
    {
        $client = $this->client();
        $user = $this->worker();
        $this->narrow($user, $client, ['logins' => 'see']);
        Sanctum::actingAs($user);

        $this->postJson("/api/v1/admin/clients/{$client->id}/credentials/sheet", [])->assertForbidden();
        $this->getJson("/api/v1/admin/clients/{$client->id}")->assertOk()->assertJsonPath('data.credentials', []);
    }

    public function test_the_role_is_still_the_ceiling(): void
    {
        $client = $this->client();
        $user = $this->worker(['clients.view', 'money.view']);
        $this->narrow($user, $client, ['money' => 'manage']);
        Sanctum::actingAs($user);

        $this->postJson("/api/v1/admin/clients/{$client->id}/documents", [])->assertForbidden();
    }

    public function test_an_owner_narrows_a_client_and_the_member_list_says_so(): void
    {
        $client = $this->client();
        $member = $this->worker();
        $member->clients()->sync([$client->id]);
        $owner = User::factory()->create();
        $owner->assignRole(Role::findOrCreate('owner', 'web'));
        Sanctum::actingAs($owner);

        $this->patchJson("/api/v1/admin/team/{$member->id}", ['client_access' => [$client->id => ['money' => 'none', 'logins' => 'see']]])
            ->assertOk()->assertJsonPath("data.client_access.{$client->id}.money", 'none');

        $this->patchJson("/api/v1/admin/team/{$member->id}", ['client_access' => [$client->id => ['money' => 'manage', 'logins' => 'manage']]])
            ->assertOk()->assertJsonPath("data.client_access.{$client->id}", null);
    }

    public function test_access_needs_an_assigned_client_and_known_levels(): void
    {
        $client = $this->client();
        $member = $this->worker();
        $owner = User::factory()->create();
        $owner->assignRole(Role::findOrCreate('owner', 'web'));
        Sanctum::actingAs($owner);

        $this->patchJson("/api/v1/admin/team/{$member->id}", ['client_access' => [$client->id => ['money' => 'none']]])->assertUnprocessable();
        $member->clients()->sync([$client->id]);
        $this->patchJson("/api/v1/admin/team/{$member->id}", ['client_access' => [$client->id => ['money' => 'everything']]])->assertUnprocessable();
        $this->patchJson("/api/v1/admin/team/{$member->id}", ['client_access' => [$client->id => ['work' => 'reveal']]])->assertUnprocessable();
    }

    public function test_a_manager_cannot_give_more_than_they_hold_on_that_client(): void
    {
        $client = $this->client();
        $manager = $this->worker(['team.manage', 'clients.view', 'money.view']);
        $this->narrow($manager, $client, ['money' => 'see']);
        $member = $this->worker();
        $member->clients()->sync([$client->id]);
        Sanctum::actingAs($manager);

        $this->patchJson("/api/v1/admin/team/{$member->id}", ['client_access' => [$client->id => ['money' => 'manage']]])->assertUnprocessable();
        $this->patchJson("/api/v1/admin/team/{$member->id}", ['client_access' => [$client->id => ['money' => 'see']]])->assertOk();
    }
}
