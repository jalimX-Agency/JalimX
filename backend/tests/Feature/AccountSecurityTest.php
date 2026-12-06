<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Changing your password, and getting back in when you forget it. */
class AccountSecurityTest extends TestCase
{
    use RefreshDatabase;

    private function person(array $attributes = []): User
    {
        return User::factory()->create(array_merge([
            'password' => 'old-password-123',
            'is_active' => true,
            'invite_accepted_at' => now(),
        ], $attributes));
    }

    public function test_changing_the_password_needs_the_current_one(): void
    {
        $user = $this->person();
        Sanctum::actingAs($user);

        $this->putJson('/api/v1/account/password', [
            'current_password' => 'not-it-at-all',
            'password' => 'brand-new-password-1',
            'password_confirmation' => 'brand-new-password-1',
        ])->assertUnprocessable()->assertJsonValidationErrors('current_password');

        $this->assertTrue(Hash::check('old-password-123', $user->fresh()->password));
    }

    public function test_a_new_password_is_saved_and_must_be_long_enough(): void
    {
        $user = $this->person();
        Sanctum::actingAs($user);

        $this->putJson('/api/v1/account/password', [
            'current_password' => 'old-password-123',
            'password' => 'short',
            'password_confirmation' => 'short',
        ])->assertUnprocessable()->assertJsonValidationErrors('password');

        $this->putJson('/api/v1/account/password', [
            'current_password' => 'old-password-123',
            'password' => 'brand-new-password-1',
            'password_confirmation' => 'brand-new-password-1',
        ])->assertOk();

        $this->assertTrue(Hash::check('brand-new-password-1', $user->fresh()->password));
    }

    public function test_the_forgot_form_gives_the_same_answer_for_anyone(): void
    {
        Notification::fake();
        $known = $this->person(['email' => 'known@example.com']);
        $off = $this->person(['email' => 'off@example.com', 'is_active' => false]);
        $invited = $this->person(['email' => 'invited@example.com', 'invite_accepted_at' => null]);

        $a = $this->postJson('/forgot-password', ['email' => 'known@example.com'])->assertOk()->json('message');
        $b = $this->postJson('/forgot-password', ['email' => 'nobody@example.com'])->assertOk()->json('message');
        $this->postJson('/forgot-password', ['email' => 'off@example.com'])->assertOk();
        $this->postJson('/forgot-password', ['email' => 'invited@example.com'])->assertOk();

        $this->assertSame($a, $b);
        Notification::assertSentTo($known, ResetPassword::class);
        Notification::assertNotSentTo($off, ResetPassword::class);
        Notification::assertNotSentTo($invited, ResetPassword::class);
    }

    public function test_a_reset_link_works_once(): void
    {
        $user = $this->person(['email' => 'known@example.com']);
        $token = Password::createToken($user);
        $body = ['token' => $token, 'email' => 'known@example.com', 'password' => 'brand-new-password-1', 'password_confirmation' => 'brand-new-password-1'];

        $this->postJson('/reset-password', $body)->assertOk();
        $this->assertTrue(Hash::check('brand-new-password-1', $user->fresh()->password));

        $this->postJson('/reset-password', array_merge($body, ['password' => 'another-password-22', 'password_confirmation' => 'another-password-22']))
            ->assertStatus(410);
        $this->assertTrue(Hash::check('brand-new-password-1', $user->fresh()->password));
    }

    public function test_a_switched_off_account_cannot_reset(): void
    {
        $user = $this->person(['email' => 'off@example.com', 'is_active' => false]);
        $token = Password::createToken($user);

        $this->postJson('/reset-password', [
            'token' => $token, 'email' => 'off@example.com',
            'password' => 'brand-new-password-1', 'password_confirmation' => 'brand-new-password-1',
        ])->assertStatus(410);

        $this->assertTrue(Hash::check('old-password-123', $user->fresh()->password));
    }

    public function test_password_events_are_written_to_the_activity_log(): void
    {
        $user = $this->person(['email' => 'known@example.com']);
        Notification::fake();
        $this->postJson('/forgot-password', ['email' => 'known@example.com'])->assertOk();
        $this->postJson('/forgot-password', ['email' => 'nobody@example.com'])->assertOk();
        $this->assertDatabaseHas('activity_logs', ['user_id' => $user->id, 'action' => 'password.reset_requested', 'sensitive' => true]);
        $this->assertSame(1, \App\Models\ActivityLog::where('action', 'password.reset_requested')->count());

        $token = Password::createToken($user);
        $this->postJson('/reset-password', ['token' => $token, 'email' => 'known@example.com', 'password' => 'brand-new-password-1', 'password_confirmation' => 'brand-new-password-1'])->assertOk();
        $this->assertDatabaseHas('activity_logs', ['user_id' => $user->id, 'action' => 'password.reset']);

        Sanctum::actingAs($user->fresh());
        $this->putJson('/api/v1/account/password', ['current_password' => 'brand-new-password-1', 'password' => 'third-password-333', 'password_confirmation' => 'third-password-333'])->assertOk();
        $this->assertDatabaseHas('activity_logs', ['user_id' => $user->id, 'action' => 'password.change']);
        $this->assertStringNotContainsString('third-password', json_encode(\App\Models\ActivityLog::all()->toArray()));
    }
}
