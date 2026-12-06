<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** Who may build roles and hand them out, and signing people out. */
class TeamControlTest extends TestCase
{
    use RefreshDatabase;

    private function role(string $name, array $permissions, string $scope = 'all'): Role
    {
        $role = Role::create(['name' => $name, 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => $scope])->save();
        $role->syncPermissions($permissions);

        return $role;
    }

    private function manager(array $permissions = ['team.manage', 'tasks.view']): User
    {
        $user = User::factory()->create();
        $user->assignRole($this->role('Manager '.uniqid(), $permissions));

        return $user;
    }

    public function test_only_an_owner_builds_or_changes_roles(): void
    {
        $manager = $this->manager();
        $own = $manager->roles->first();
        Sanctum::actingAs($manager);

        $this->postJson('/api/v1/admin/roles', ['name' => 'Wide', 'permissions' => ['money.view']])->assertForbidden();
        $this->putJson("/api/v1/admin/roles/{$own->id}", ['name' => $own->name, 'permissions' => ['team.manage', 'logins.reveal']])->assertForbidden();
        $this->deleteJson("/api/v1/admin/roles/{$own->id}")->assertForbidden();

        $this->assertTrue($own->fresh()->hasPermissionTo('team.manage'));
        $this->assertFalse($own->fresh()->hasPermissionTo('logins.reveal'));
    }

    public function test_a_manager_cannot_hand_out_a_role_stronger_than_their_own(): void
    {
        $this->role('Strong', ['tasks.view', 'logins.reveal']);
        $this->role('Same', ['tasks.view']);
        Sanctum::actingAs($this->manager());

        $this->postJson('/api/v1/admin/team/invites', ['name' => 'A', 'email' => 'a@example.test', 'role' => 'Strong'])
            ->assertUnprocessable()->assertJsonValidationErrors('role');
        $this->postJson('/api/v1/admin/team/invites', ['name' => 'B', 'email' => 'b@example.test', 'role' => 'Same'])
            ->assertCreated();
    }

    public function test_a_limited_manager_cannot_change_their_own_clients_or_share_others(): void
    {
        $mine = Client::create(['name' => 'Demo A', 'country' => 'Morocco', 'currency' => 'MAD']);
        $other = Client::create(['name' => 'Demo B', 'country' => 'Morocco', 'currency' => 'MAD']);
        $manager = User::factory()->create();
        $manager->assignRole($this->role('Limited', ['team.manage'], 'assigned'));
        $manager->clients()->sync([$mine->id]);
        $this->role('Helper', ['team.manage'], 'assigned');
        Sanctum::actingAs($manager);

        $this->patchJson("/api/v1/admin/team/{$manager->id}", ['client_ids' => [$mine->id, $other->id]])->assertUnprocessable();
        $this->postJson('/api/v1/admin/team/invites', [
            'name' => 'C', 'email' => 'c@example.test', 'role' => 'Helper', 'client_ids' => [$other->id],
        ])->assertUnprocessable()->assertJsonValidationErrors('client_ids');
        $this->assertSame([$mine->id], $manager->clients()->pluck('clients.id')->all());
    }

    public function test_the_owner_signs_a_member_out_everywhere_but_a_manager_cannot_touch_the_owner(): void
    {
        config(['session.driver' => 'database']);
        $owner = User::factory()->owner()->create();
        $member = $this->manager(['tasks.view']);
        DB::table('sessions')->insert([
            ['id' => 'demosession1', 'user_id' => $member->id, 'ip_address' => '192.0.2.1', 'user_agent' => 'Mozilla/5.0 (iPhone) Safari', 'payload' => '', 'last_activity' => time()],
            ['id' => 'demosession2', 'user_id' => $owner->id, 'ip_address' => '192.0.2.2', 'user_agent' => 'Mozilla/5.0 (Macintosh; Mac OS X) Chrome', 'payload' => '', 'last_activity' => time()],
        ]);

        Sanctum::actingAs($owner);
        $this->getJson("/api/v1/admin/team/{$member->id}/sessions")->assertOk()->assertJsonPath('data.sessions.0.device', 'iPhone, Safari');
        $this->postJson("/api/v1/admin/team/{$member->id}/sign-out")->assertOk();
        $this->assertSame(0, DB::table('sessions')->where('user_id', $member->id)->count());

        Sanctum::actingAs($this->manager());
        $this->postJson("/api/v1/admin/team/{$owner->id}/sign-out")->assertForbidden();
        $this->assertSame(1, DB::table('sessions')->where('user_id', $owner->id)->count());
    }

    private function owner(): User
    {
        $owner = User::factory()->create();
        $owner->assignRole(Role::findOrCreate('owner', 'web'));

        return $owner;
    }

    private function member(): User
    {
        $member = $this->manager(['tasks.view']);
        $member->forceFill(['invite_accepted_at' => now(), 'is_active' => true, 'email' => 'gone@example.test'])->save();

        return $member;
    }

    public function test_an_owner_deletes_a_person_for_good_and_history_stays(): void
    {
        $owner = $this->owner();
        $member = $this->member();
        \App\Support\Activity::record(null, $member, 'signin', 'Signed in');
        Sanctum::actingAs($owner);

        $this->deleteJson("/api/v1/admin/team/{$member->id}", ['confirm_email' => 'GONE@example.test'])->assertNoContent();

        $this->assertDatabaseMissing('users', ['id' => $member->id]);
        $this->assertDatabaseHas('activity_logs', ['action' => 'signin', 'user_id' => null, 'actor' => $member->name]);
        $this->assertDatabaseHas('activity_logs', ['action' => 'team.delete', 'user_id' => $owner->id, 'sensitive' => true]);
    }

    public function test_deleting_needs_the_right_address_and_an_owner(): void
    {
        $member = $this->member();
        $other = $this->member();
        $other->forceFill(['email' => 'other@example.test'])->save();

        Sanctum::actingAs($this->owner());
        $this->deleteJson("/api/v1/admin/team/{$member->id}", [])->assertUnprocessable();
        $this->deleteJson("/api/v1/admin/team/{$member->id}", ['confirm_email' => 'wrong@example.test'])->assertUnprocessable();
        $this->assertDatabaseHas('users', ['id' => $member->id]);

        Sanctum::actingAs($this->manager(['team.manage']));
        $this->deleteJson("/api/v1/admin/team/{$other->id}", ['confirm_email' => 'other@example.test'])->assertForbidden();
        $this->assertDatabaseHas('users', ['id' => $other->id]);
    }

    public function test_an_owner_cannot_delete_themselves_or_another_owner(): void
    {
        $owner = $this->owner();
        $second = $this->owner();
        $second->forceFill(['invite_accepted_at' => now()])->save();
        $owner->forceFill(['invite_accepted_at' => now()])->save();
        Sanctum::actingAs($owner);

        $this->deleteJson("/api/v1/admin/team/{$owner->id}", ['confirm_email' => $owner->email])->assertUnprocessable();
        $this->deleteJson("/api/v1/admin/team/{$second->id}", ['confirm_email' => $second->email])->assertUnprocessable();
        $this->assertDatabaseHas('users', ['id' => $second->id]);
    }
}
