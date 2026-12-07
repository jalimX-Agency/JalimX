<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Engagement;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** The team of one work, edited from the work itself. */
class WorkTeamTest extends TestCase
{
    use RefreshDatabase;

    private function member(): User
    {
        $role = Role::create(['name' => 'Worker', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->syncPermissions(['clients.view', 'tasks.view', 'tasks.manage']);
        $user = User::factory()->create();
        $user->assignRole($role);

        return $user;
    }

    public function test_adding_someone_to_a_work_shows_only_that_work_and_its_tasks(): void
    {
        $client = Client::create(['name' => 'Demo A', 'country' => 'Morocco', 'currency' => 'MAD']);
        $a = Engagement::create(['client_id' => $client->id, 'title' => 'Picked work', 'status' => 'active']);
        $b = Engagement::create(['client_id' => $client->id, 'title' => 'Hidden work', 'status' => 'active']);
        Task::create(['engagement_id' => $a->id, 'client_id' => $client->id, 'title' => 'On picked', 'status' => 'todo']);
        Task::create(['engagement_id' => $b->id, 'client_id' => $client->id, 'title' => 'On hidden', 'status' => 'todo']);
        $member = $this->member();

        Sanctum::actingAs(User::factory()->owner()->create());
        $this->getJson("/api/v1/admin/engagements/{$a->id}/team")->assertOk()
            ->assertJsonPath('data.candidates.0.id', $member->id);
        $this->postJson("/api/v1/admin/engagements/{$a->id}/team", ['user_ids' => [$member->id]])->assertOk()
            ->assertJsonFragment(['id' => $member->id, 'source' => 'work', 'level' => 'see']);

        Sanctum::actingAs($member);
        $works = collect($this->getJson("/api/v1/admin/clients/{$client->id}")->assertOk()->json('data.engagements'))->pluck('title')->all();
        $this->assertSame(['Picked work'], $works);
        $titles = collect($this->getJson('/api/v1/admin/tasks')->assertOk()->json('data'))->pluck('title')->all();
        $this->assertContains('On picked', $titles);
        $this->assertNotContains('On hidden', $titles);
        $this->getJson("/api/v1/admin/engagements/{$b->id}/team")->assertForbidden();
    }

    public function test_level_can_change_and_removing_hides_the_work_again(): void
    {
        $client = Client::create(['name' => 'Demo A', 'country' => 'Morocco', 'currency' => 'MAD']);
        $a = Engagement::create(['client_id' => $client->id, 'title' => 'Picked work', 'status' => 'active']);
        $member = $this->member();

        Sanctum::actingAs(User::factory()->owner()->create());
        $this->postJson("/api/v1/admin/engagements/{$a->id}/team", ['user_ids' => [$member->id], 'level' => 'see'])->assertOk();
        $this->patchJson("/api/v1/admin/engagements/{$a->id}/team/{$member->id}", ['level' => 'manage'])->assertOk()
            ->assertJsonFragment(['id' => $member->id, 'level' => 'manage']);
        $this->deleteJson("/api/v1/admin/engagements/{$a->id}/team/{$member->id}")->assertOk();

        Sanctum::actingAs($member->fresh());
        $works = $this->getJson("/api/v1/admin/clients/{$client->id}")->json('data.engagements');
        $this->assertSame([], $works ?? []);
    }

    public function test_a_person_gets_their_own_level_for_tasks_and_files(): void
    {
        $client = Client::create(['name' => 'Demo A', 'country' => 'Morocco', 'currency' => 'MAD']);
        $a = Engagement::create(['client_id' => $client->id, 'title' => 'Picked work', 'status' => 'active']);
        Task::create(['engagement_id' => $a->id, 'client_id' => $client->id, 'title' => 'On picked', 'status' => 'todo']);
        $member = $this->member();
        $url = "/api/v1/admin/engagements/{$a->id}/team";

        Sanctum::actingAs(User::factory()->owner()->create());
        $this->postJson($url, ['user_ids' => [$member->id], 'level' => 'see'])->assertOk()
            ->assertJsonFragment(['id' => $member->id, 'tasks' => 'see', 'files' => 'see']);
        // Beyond the role: this role can edit tasks but not files.
        $this->patchJson("{$url}/{$member->id}", ['files' => 'manage'])->assertStatus(422);
        $this->patchJson("{$url}/{$member->id}", ['tasks' => 'manage', 'files' => 'none'])->assertOk()
            ->assertJsonFragment(['id' => $member->id, 'level' => 'see', 'tasks' => 'manage', 'files' => 'none']);
        $this->assertDatabaseHas('client_item_access', ['user_id' => $member->id, 'item_id' => $a->id, 'tasks_level' => 'manage', 'files_level' => 'none']);

        Sanctum::actingAs($member->fresh());
        $titles = collect($this->getJson('/api/v1/admin/tasks')->assertOk()->json('data'))->pluck('title')->all();
        $this->assertContains('On picked', $titles);

        // Tasks off: the work stays, its tasks disappear.
        Sanctum::actingAs(User::factory()->owner()->create());
        $this->patchJson("{$url}/{$member->id}", ['tasks' => 'none'])->assertOk();
        Sanctum::actingAs($member->fresh());
        $titles = collect($this->getJson('/api/v1/admin/tasks')->assertOk()->json('data'))->pluck('title')->all();
        $this->assertNotContains('On picked', $titles);
        $works = collect($this->getJson("/api/v1/admin/clients/{$client->id}")->assertOk()->json('data.engagements'))->pluck('title')->all();
        $this->assertSame(['Picked work'], $works);
    }

    public function test_someone_with_the_whole_client_is_listed_as_via_client(): void
    {
        $client = Client::create(['name' => 'Demo A', 'country' => 'Morocco', 'currency' => 'MAD']);
        $a = Engagement::create(['client_id' => $client->id, 'title' => 'W', 'status' => 'active']);
        $member = $this->member();
        $member->clients()->sync([$client->id]);

        Sanctum::actingAs(User::factory()->owner()->create());
        $this->getJson("/api/v1/admin/engagements/{$a->id}/team")->assertOk()
            ->assertJsonFragment(['id' => $member->id, 'source' => 'client']);
    }

    private function narrowedMember(Client $client): User
    {
        $role = Role::create(['name' => 'Maker', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->syncPermissions(['clients.view', 'clients.manage']);
        $user = User::factory()->create();
        $user->assignRole($role);
        $user->clients()->sync([$client->id => ['access' => json_encode(['work' => 'selected', 'files' => 'selected', 'tasks' => 'selected'])]]);

        return $user;
    }

    private function work(): array
    {
        return ['title' => 'New work', 'status' => 'active', 'billing' => 'one_off', 'work_type_ids' => []];
    }

    public function test_a_member_picked_one_by_one_can_make_works_only_on_a_client_they_made(): void
    {
        $mine = Client::create(['name' => 'Mine', 'country' => 'Morocco', 'currency' => 'MAD']);
        $other = Client::create(['name' => 'Other', 'country' => 'Morocco', 'currency' => 'MAD']);
        $member = $this->narrowedMember($mine);
        $member->clients()->syncWithoutDetaching([$other->id => ['access' => json_encode(['work' => 'selected'])]]);
        $mine->forceFill(['created_by' => $member->id])->save();

        Sanctum::actingAs($member);
        $this->postJson("/api/v1/admin/clients/{$other->id}/engagements", $this->work())->assertForbidden();
        $this->postJson("/api/v1/admin/clients/{$mine->id}/engagements", $this->work())->assertCreated();
        // Editing the client itself stays closed.
        $this->putJson("/api/v1/admin/clients/{$mine->id}", ['name' => 'X', 'country' => 'Morocco', 'currency' => 'MAD'])->assertForbidden();
    }

    public function test_the_creator_is_added_to_the_new_works_team_and_sees_it(): void
    {
        $mine = Client::create(['name' => 'Mine', 'country' => 'Morocco', 'currency' => 'MAD']);
        $member = $this->narrowedMember($mine);
        $mine->forceFill(['created_by' => $member->id])->save();

        Sanctum::actingAs($member);
        $id = $this->postJson("/api/v1/admin/clients/{$mine->id}/engagements", $this->work())->assertCreated()->json('data.id');
        $titles = collect($this->getJson("/api/v1/admin/clients/{$mine->id}")->assertOk()->json('data.engagements'))->pluck('title')->all();
        $this->assertSame(['New work'], $titles);
        $this->assertDatabaseHas('client_item_access', ['user_id' => $member->id, 'kind' => 'engagement', 'item_id' => $id, 'level' => 'manage']);
    }

    public function test_a_new_client_records_who_made_it(): void
    {
        $role = Role::create(['name' => 'Maker', 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->syncPermissions(['clients.view', 'clients.manage']);
        $user = User::factory()->create();
        $user->assignRole($role);

        Sanctum::actingAs($user);
        $id = $this->postJson('/api/v1/admin/clients', ['name' => 'Fresh', 'country' => 'Morocco', 'currency' => 'MAD'])->assertCreated()->json('data.id');
        $this->assertSame($user->id, (int) Client::find($id)->created_by);
    }
}
