<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;

/**
 * "Forgot your password?": a link by email, good for 60 minutes, once.
 *
 * The answer to "send me a link" is the same whether or not the address
 * belongs to an account, so the form cannot be used to find out who has one.
 * Only an active person who has already joined gets a link; a switched-off
 * account or an invite nobody accepted does not.
 */
class PasswordResetController extends Controller
{
    public function forgot(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email', 'max:190']]);

        $user = User::query()->where('email', $data['email'])->first();

        if ($user && $user->is_active && $user->invite_accepted_at !== null) {
            Password::sendResetLink(['email' => $user->email]);
            \App\Support\Activity::record($request, $user, 'password.reset_requested', 'Asked for a password reset link', null, 'logins', true);
        }

        return response()->json(['message' => 'If that address belongs to an account, a link is on its way.']);
    }

    public function reset(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', 'max:200', PasswordRule::min(AccountController::MIN_PASSWORD)],
        ]);

        $changed = null;

        $status = Password::reset(
            ['email' => $data['email'], 'token' => $data['token'], 'password' => $data['password'], 'password_confirmation' => $request->input('password_confirmation')],
            function (User $user, string $password) use (&$changed) {
                if (! $user->is_active || $user->invite_accepted_at === null) {
                    return;
                }
                $user->forceFill(['password' => $password, 'remember_token' => Str::random(60)])->save();
                DB::table(config('session.table', 'sessions'))->where('user_id', $user->id)->delete();
                event(new PasswordReset($user));
                $changed = $user;
            },
        );

        if ($status !== Password::PASSWORD_RESET || ! $changed) {
            throw ValidationException::withMessages([
                'email' => 'This link has expired or was already used. Ask for a new one.',
            ])->status(410);
        }

        \App\Support\Activity::record($request, $changed, 'password.reset', 'Chose a new password from a reset link', null, 'logins', true);
        Auth::guard('web')->login($changed);
        $request->session()->regenerate();
        $changed->forceFill(['last_login_at' => now()])->save();

        return response()->json(['data' => $changed->profile()]);
    }
}
