<?php

namespace App\Support;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Http\Request;
use Throwable;

/**
 * Writes the activity log. Never throws: losing a line of history must not
 * fail the thing the person was doing.
 */
final class Activity
{
    public static function record(
        ?Request $request,
        ?User $user,
        string $action,
        string $summary,
        ?string $subject = null,
        string $category = 'other',
        bool $sensitive = false,
        ?string $actor = null,
    ): void {
        try {
            ActivityLog::create([
                'user_id' => $user?->id,
                'actor' => mb_substr($actor ?? $user?->name ?? 'Unknown', 0, 120),
                'action' => $action,
                'summary' => mb_substr($summary, 0, 190),
                'subject' => $subject !== null ? mb_substr($subject, 0, 190) : null,
                'category' => array_key_exists($category, ActivityLog::CATEGORIES) ? $category : 'other',
                'sensitive' => $sensitive,
                'ip' => $request?->ip(),
                'device' => $request ? self::device((string) $request->userAgent()) : null,
            ]);
        } catch (Throwable $e) {
            report($e);
        }
    }

    /** "iPhone, Safari": enough to recognise a device, nothing more. */
    public static function device(string $agent): ?string
    {
        if ($agent === '') {
            return null;
        }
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
