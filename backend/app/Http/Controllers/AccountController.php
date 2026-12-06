<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/**
 * The signed-in person's own account: changing their password.
 *
 * Changing it ends every other session, so a password that leaked stops
 * working everywhere except the device that changed it.
 */
class AccountController extends Controller
{
    public const MIN_PASSWORD = 12;

    public function changePassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'confirmed', 'max:200', Password::min(self::MIN_PASSWORD)],
        ]);

        $user = $request->user();

        if (! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages(['current_password' => 'That is not your current password.']);
        }
        if (Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages(['password' => 'Choose a password you have not used here.']);
        }

        $user->forceFill([
            'password' => $data['password'],
            'remember_token' => Str::random(60),
        ])->save();

        self::endOtherSessions($request, $user->id);
        \App\Support\Activity::record($request, $user, 'password.change', 'Changed their own password', null, 'logins', true);

        return response()->json(['data' => null]);
    }

    /** Every session of this person except the one making the request. */
    public static function endOtherSessions(Request $request, int $userId): void
    {
        if (config('session.driver') === 'database' && $request->hasSession()) {
            DB::table(config('session.table', 'sessions'))
                ->where('user_id', $userId)
                ->where('id', '!=', $request->session()->getId())
                ->delete();
        }
    }
}
