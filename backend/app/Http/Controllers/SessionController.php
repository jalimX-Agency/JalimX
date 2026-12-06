<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Where someone is signed in, and signing them out.
 *
 * Reads the sessions table, so it works when sessions are kept in the
 * database. With any other session driver the list is empty and says so,
 * rather than pretending nobody is signed in.
 */
class SessionController extends Controller
{
    /** Your own devices. */
    public function mine(Request $request): JsonResponse
    {
        return response()->json(['data' => self::listFor($request->user(), $request->session()->getId())]);
    }

    /** Sign one of your devices out. Not the one you are using: that is "Sign out". */
    public function end(Request $request, string $id): JsonResponse
    {
        abort_if($id === $request->session()->getId(), 422, 'That is this device. Use Sign out.');
        self::table()->where('user_id', $request->user()->id)->where('id', $id)->delete();

        return response()->json(['data' => self::listFor($request->user(), $request->session()->getId())]);
    }

    /** Every device of yours except this one. */
    public function endOthers(Request $request): JsonResponse
    {
        self::table()->where('user_id', $request->user()->id)->where('id', '!=', $request->session()->getId())->delete();
        $request->user()->forceFill(['remember_token' => Str::random(60)])->save();
        \App\Support\Activity::record($request, $request->user(), 'session.end_others', 'Signed out their other devices', null, 'logins', false);

        return response()->json(['data' => self::listFor($request->user(), $request->session()->getId())]);
    }

    /** What the owner or a team manager sees on someone's page. */
    public function ofMember(Request $request, User $user): JsonResponse
    {
        self::guardMember($request->user(), $user);

        return response()->json(['data' => self::listFor($user, null)]);
    }

    /** Signs a team member out everywhere, without switching them off. */
    public function endAllOfMember(Request $request, User $user): JsonResponse
    {
        self::guardMember($request->user(), $user);
        abort_if($user->is($request->user()), 422, 'Use "Sign out everywhere else" on your own Security page.');

        self::table()->where('user_id', $user->id)->delete();
        $user->forceFill(['remember_token' => Str::random(60)])->save();

        return response()->json(['data' => self::listFor($user, null)]);
    }

    /** Only an owner touches an owner, as everywhere on the team. */
    private static function guardMember(User $me, User $member): void
    {
        abort_if($member->isOwner() && ! $me->isOwner(), 403, 'Only an owner can change an owner.');
    }

    private static function table()
    {
        return DB::table(config('session.table', 'sessions'));
    }

    /** @return array{supported: bool, sessions: list<array<string, mixed>>} */
    private static function listFor(User $user, ?string $current): array
    {
        if (config('session.driver') !== 'database') {
            return ['supported' => false, 'sessions' => []];
        }

        $rows = self::table()->where('user_id', $user->id)->orderByDesc('last_activity')->get(['id', 'ip_address', 'user_agent', 'last_activity']);

        return [
            'supported' => true,
            'sessions' => $rows->map(fn ($r) => [
                'id' => $r->id,
                'device' => self::device((string) $r->user_agent),
                'ip' => $r->ip_address,
                'last_active' => Carbon::createFromTimestamp((int) $r->last_activity)->toIso8601String(),
                'current' => $current !== null && $r->id === $current,
            ])->values()->all(),
        ];
    }

    /** "iPhone, Safari": enough to tell devices apart. */
    private static function device(string $agent): string
    {
        $os = match (true) {
            str_contains($agent, 'iPhone') => 'iPhone',
            str_contains($agent, 'iPad') => 'iPad',
            str_contains($agent, 'Android') => 'Android',
            str_contains($agent, 'Windows') => 'Windows',
            str_contains($agent, 'Mac OS') => 'Mac',
            str_contains($agent, 'Linux') => 'Linux',
            default => 'Unknown device',
        };
        $browser = match (true) {
            str_contains($agent, 'Edg/') => 'Edge',
            str_contains($agent, 'OPR/') => 'Opera',
            str_contains($agent, 'Firefox') => 'Firefox',
            str_contains($agent, 'Chrome') || str_contains($agent, 'CriOS') => 'Chrome',
            str_contains($agent, 'Safari') => 'Safari',
            default => 'browser',
        };

        return "{$os}, {$browser}";
    }
}
