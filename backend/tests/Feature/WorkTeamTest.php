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
}
