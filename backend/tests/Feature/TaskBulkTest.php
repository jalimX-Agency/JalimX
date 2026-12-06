<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/** Ticking several tasks at once, and staying inside one's own clients. */
class TaskBulkTest extends TestCase
{
    use RefreshDatabase;

    private function member(Client $client): User
    {
        $role = Role::create(['name' => 'Role '.uniqid(), 'guard_name' => 'web']);
        $role->forceFill(['client_scope' => 'assigned'])->save();
        $role->syncPermissions(['tasks.view', 'tasks.manage']);

        $user = User::factory()->create();
        $user->assignRole($role);
        $user->clients()->sync([$client->id]);

        return $user;
    }

    public function test_bulk_done_marks_only_the_reachable_tasks(): void
    {
        $mine = Client::create(['name' => 'Demo A', 'country' => 'Morocco', 'currency' => 'MAD']);
        $other = Client::create(['name' => 'Demo B', 'country' => 'Morocco', 'currency' => 'MAD']);
        $a = Task::create(['title' => 'A', 'client_id' => $mine->id, 'status' => 'todo', 'priority' => 'normal']);
        $b = Task::create(['title' => 'B', 'client_id' => $other->id, 'status' => 'todo', 'priority' => 'normal']);
        Sanctum::actingAs($this->member($mine));

        $this->postJson('/api/v1/admin/tasks/bulk', ['ids' => [$a->id, $b->id], 'action' => 'done'])->assertOk();

        $this->assertSame('done', $a->fresh()->status);
        $this->assertSame('todo', $b->fresh()->status);
    }
}
