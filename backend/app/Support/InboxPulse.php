<?php

namespace App\Support;

use App\Models\WhatsAppContact;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * "Has anything happened in the inbox?", answered without the database.
 *
 * Every page of the dashboard asks every few seconds — that is what
 * makes a new message show up while you sit on Today — so the answer is
 * a small record in the cache, rewritten only when something actually
 * changes: a message or receipt from Meta, a conversation read, a reply
 * sent. The pages fetch real data only when its version moves.
 *
 * The cache is the API container's own; with one replica, the webhook
 * and the dashboard are the same process group and see the same record.
 */
final class InboxPulse
{
    private const KEY = 'inbox.pulse.2';

    /** @return array{version: string, unread: int, conversations: int} */
    public static function current(): array
    {
        return Cache::rememberForever(self::KEY, fn () => self::fresh());
    }

    /** Something changed: a new version, and the unread count re-counted. */
    public static function bump(): void
    {
        Cache::forever(self::KEY, self::fresh());
    }

    /** @return array{version: string, unread: int, conversations: int} */
    private static function fresh(): array
    {
        return [
            'version' => (string) Str::ulid(),
            // Messages: a rise is what announces a new one.
            'unread' => (int) WhatsAppContact::sum('unread'),
            'conversations' => self::waiting(WhatsAppContact::query()),
        ];
    }

    /**
     * How many conversations wait to be read: the number on the menu, and
     * the same one the inbox page prints. The agency's own number, where
     * the reminders go, and conversations marked done or put off are not
     * waiting for anybody.
     */
    public static function waiting(Builder $contacts): int
    {
        return $contacts
            ->where('unread', '>', 0)
            ->whereNotNull('last_message_at')
            ->whereNull('resolved_at')
            ->where(fn ($q) => $q->whereNull('later_until')->orWhere('later_until', '<=', now()))
            ->when(WhatsAppSettings::recipient(), fn ($q, $self) => $q->where('wa_id', '!=', $self))
            ->count();
    }
}
