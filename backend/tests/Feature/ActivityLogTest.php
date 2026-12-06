<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Client;
use App\Models\Credential;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** The activity log: what it remembers, who may read it, and what it never holds. */
class ActivityLogTest extends TestCase
{
    use RefreshDatabase;

    private function member(array $permissions): User
    {
        $role = Role::create(['name' => 'Role '.uniqid(), 'guard_name' => 'web']);
        $role->syncPermissions($permissions);
        $user = User::factory()->create();
        $user->assignRole($role);

        return $user;
    }

    private function login(): Credential
    {
        $client = Client::create(['name' => 'Demo Client', 'country' => 'Morocco', 'currency' => 'MAD']);

        return Credential::create(['client_id' => $client->id, 'label' => 'Demo site', 'secret' => 'demo-secret-123']);
    }

    public function test_showing_a_password_is_remembered_without_the_password(): void
    {
        $credential = $this->login();
        $user = $this->member(['logins.reveal']);
        Sanctum::actingAs($user);

        $this->getJson("/api/v1/admin/credentials/{$credential->id}/reveal")->assertOk();

        $row = ActivityLog::query()->where('action', 'login.reveal')->firstOrFail();
        $this->assertSame($user->id, $row->user_id);
        $this->assertTrue($row->sensitive);
        $this->assertStringContainsString('Demo site', (string) $row->subject);
        $this->assertStringNotContainsString('demo-secret-123', json_encode($row->toArray()));
    }

    public function test_a_refused_request_leaves_no_trace(): void
    {
        $credential = $this->login();
        Sanctum::actingAs($this->member(['clients.view']));

        $this->getJson("/api/v1/admin/credentials/{$credential->id}/reveal")->assertForbidden();

        $this->assertSame(0, ActivityLog::query()->count());
    }

    public function test_only_the_owner_reads_the_log(): void
    {
        Sanctum::actingAs($this->member(['team.manage', 'settings.manage']));
        $this->getJson('/api/v1/admin/activity')->assertForbidden();
        $this->get('/api/v1/admin/activity.csv')->assertForbidden();

        Sanctum::actingAs(User::factory()->owner()->create());
        $this->getJson('/api/v1/admin/activity')->assertOk();
    }

    public function test_a_failed_sign_in_is_written_down(): void
    {
        User::factory()->create(['email' => 'demo@example.com']);

        $this->postJson('/login', ['email' => 'demo@example.com', 'password' => 'wrong-password'])->assertStatus(422);

        $row = ActivityLog::query()->where('action', 'signin.failed')->firstOrFail();
        $this->assertSame('demo@example.com', $row->subject);
        $this->assertNull($row->user_id);
    }

    public function test_the_list_filters_by_group_and_pages(): void
    {
        $owner = User::factory()->owner()->create();
        foreach (range(1, 60) as $i) {
            ActivityLog::create(['user_id' => $owner->id, 'actor' => 'Demo', 'action' => 'x', 'summary' => "Row {$i}", 'category' => 'money']);
        }
        ActivityLog::create(['user_id' => $owner->id, 'actor' => 'Demo', 'action' => 'y', 'summary' => 'Team thing', 'category' => 'team']);
        Sanctum::actingAs($owner);

        $first = $this->getJson('/api/v1/admin/activity?category=money')->assertOk();
        $this->assertCount(50, $first->json('data'));
        $this->assertSame(60, $first->json('meta.total'));

        $second = $this->getJson('/api/v1/admin/activity?category=money&before='.$first->json('meta.next'))->assertOk();
        $this->assertCount(10, $second->json('data'));
        $this->assertNull($second->json('meta.next'));
    }

    public function test_the_prune_command_forgets_rows_older_than_a_year(): void
    {
        $old = ActivityLog::create(['actor' => 'Demo', 'action' => 'x', 'summary' => 'Old', 'category' => 'other']);
        ActivityLog::query()->whereKey($old->id)->update(['created_at' => now()->subMonths(13)]);
        ActivityLog::create(['actor' => 'Demo', 'action' => 'x', 'summary' => 'New', 'category' => 'other']);

        $this->artisan('activity:prune')->assertSuccessful();

        $this->assertSame(['New'], ActivityLog::query()->pluck('summary')->all());
    }
}
