<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Credential;
use App\Models\Engagement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** Picking the exact works and logins a member may reach on a client. */
class ItemAccessTest extends TestCase
{
    use RefreshDatabase;

    private function setup2(array $access): array
    {
        $client = Client::create(['name' => 'Demo A', 'country' => 'Morocco', 'currency' => 'MAD']);
        $role = Role::create(['name' => 'Worker', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->syncPermissions(['clients.view', 'clients.manage', 'logins.view', 'logins.reveal', 'logins.manage']);
        $user = User::factory()->create();
        $user->assignRole($role);
        $user->clients()->sync([$client->id => ['access' => json_encode($access)]]);

        return [$client, $user];
    }

    private function login(Client $client, string $label): Credential
    {
        return Credential::create(['client_id' => $client->id, 'label' => $label, 'username' => 'u', 'secret' => 's']);
    }

    private function grant(User $user, Client $client, string $kind, int $id, string $level): void
    {
        DB::table('client_item_access')->insert([
            'user_id' => $user->id, 'client_id' => $client->id, 'kind' => $kind, 'item_id' => $id,
            'level' => $level, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function test_only_the_picked_logins_show_up_and_new_ones_stay_hidden(): void
    {
        [$client, $user] = $this->setup2(['logins' => 'selected']);
        $mine = $this->login($client, 'Picked');
        $this->login($client, 'Not picked');
        $this->grant($user, $client, 'credential', $mine->id, 'see');
        Sanctum::actingAs($user);

        $labels = collect($this->getJson("/api/v1/admin/clients/{$client->id}")->assertOk()->json('data.credentials'))->pluck('label')->all();
        $this->assertSame(['Picked'], $labels);

        $later = $this->login($client, 'Added later');
        $labels = collect($this->getJson("/api/v1/admin/clients/{$client->id}")->json('data.credentials'))->pluck('label')->all();
        $this->assertNotContains($later->label, $labels);
    }

    public function test_a_login_that_was_not_picked_cannot_be_opened_or_changed(): void
    {
        [$client, $user] = $this->setup2(['logins' => 'selected']);
        $picked = $this->login($client, 'Picked');
        $other = $this->login($client, 'Other');
        $this->grant($user, $client, 'credential', $picked->id, 'see');
        Sanctum::actingAs($user);

        $this->getJson("/api/v1/admin/credentials/{$other->id}/reveal")->assertForbidden();
        $this->getJson("/api/v1/admin/credentials/{$picked->id}/reveal")->assertForbidden();
        $this->putJson("/api/v1/admin/credentials/{$picked->id}", ['label' => 'X'])->assertForbidden();
    }

    public function test_a_picked_login_with_show_can_be_revealed(): void
    {
        [$client, $user] = $this->setup2(['logins' => 'selected']);
        $picked = $this->login($client, 'Picked');
        $this->grant($user, $client, 'credential', $picked->id, 'reveal');
        Sanctum::actingAs($user);

        $this->getJson("/api/v1/admin/credentials/{$picked->id}/reveal")->assertOk();
    }

    public function test_only_the_picked_works_are_listed_and_counted(): void
    {
        [$client, $user] = $this->setup2(['work' => 'selected']);
        $a = Engagement::create(['client_id' => $client->id, 'title' => 'Picked work', 'status' => 'active']);
        Engagement::create(['client_id' => $client->id, 'title' => 'Hidden work', 'status' => 'active']);
        $this->grant($user, $client, 'engagement', $a->id, 'see');
        Sanctum::actingAs($user);

        $res = $this->getJson("/api/v1/admin/clients/{$client->id}")->assertOk();
        $this->assertSame(['Picked work'], collect($res->json('data.engagements'))->pluck('title')->all());
        $this->getJson('/api/v1/admin/clients')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_an_owner_picks_items_and_they_must_belong_to_the_client(): void
    {
        [$client, $user] = $this->setup2(['logins' => 'selected']);
        $other = Client::create(['name' => 'Demo B', 'country' => 'Morocco', 'currency' => 'MAD']);
        $mine = $this->login($client, 'Mine');
        $foreign = $this->login($other, 'Foreign');
        $owner = User::factory()->create();
        $owner->assignRole(Role::findOrCreate('owner', 'web'));
        Sanctum::actingAs($owner);

        $this->patchJson("/api/v1/admin/team/{$user->id}", [
            'client_access' => [$client->id => ['logins' => 'selected']],
            'client_items' => [$client->id => ['logins' => [['id' => $foreign->id, 'level' => 'see']]]],
        ])->assertUnprocessable();

        $this->patchJson("/api/v1/admin/team/{$user->id}", [
            'client_access' => [$client->id => ['logins' => 'selected']],
            'client_items' => [$client->id => ['logins' => [['id' => $mine->id, 'level' => 'reveal']]]],
        ])->assertOk();
        $this->assertDatabaseHas('client_item_access', ['user_id' => $user->id, 'item_id' => $mine->id, 'level' => 'reveal']);

        $this->getJson("/api/v1/admin/team/{$user->id}/clients/{$client->id}/items")->assertOk()
            ->assertJsonPath('data.logins.0.name', 'Mine')->assertJsonPath('data.granted.logins.0.level', 'reveal');
    }

    public function test_leaving_selected_removes_the_picked_items(): void
    {
        [$client, $user] = $this->setup2(['logins' => 'selected']);
        $mine = $this->login($client, 'Mine');
        $this->grant($user, $client, 'credential', $mine->id, 'see');
        $owner = User::factory()->create();
        $owner->assignRole(Role::findOrCreate('owner', 'web'));
        Sanctum::actingAs($owner);

        $this->patchJson("/api/v1/admin/team/{$user->id}", ['client_access' => [$client->id => ['logins' => 'see']]])->assertOk();
        $this->assertDatabaseMissing('client_item_access', ['user_id' => $user->id, 'item_id' => $mine->id]);
    }
}
