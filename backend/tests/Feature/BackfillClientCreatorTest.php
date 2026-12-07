<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Old clients get the owner as their maker; nothing else changes. */
class BackfillClientCreatorTest extends TestCase
{
    use RefreshDatabase;

    private function backfill(): void
    {
        (require base_path('database/migrations/2026_12_07_130000_backfill_client_created_by.php'))->up();
    }

    public function test_empty_makers_become_the_owner_and_filled_ones_stay(): void
    {
        $owner = User::factory()->owner()->create();
        $other = User::factory()->create();
        $old = Client::create(['name' => 'Old', 'country' => 'Morocco', 'currency' => 'MAD']);
        $mine = Client::create(['name' => 'Theirs', 'country' => 'Morocco', 'currency' => 'MAD']);
        $mine->forceFill(['created_by' => $other->id])->save();

        $this->backfill();

        $this->assertSame($owner->id, (int) $old->fresh()->created_by);
        $this->assertSame($other->id, (int) $mine->fresh()->created_by);
    }

    public function test_it_is_safe_to_run_twice_and_does_nothing_without_an_owner(): void
    {
        $old = Client::create(['name' => 'Old', 'country' => 'Morocco', 'currency' => 'MAD']);
        $this->backfill();
        $this->assertNull($old->fresh()->created_by);

        $owner = User::factory()->owner()->create();
        $this->backfill();
        $this->backfill();
        $this->assertSame($owner->id, (int) $old->fresh()->created_by);
        $this->assertSame(1, DB::table('clients')->count());
    }
}
