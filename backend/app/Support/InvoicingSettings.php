<?php

namespace App\Support;

use App\Models\Setting;

/**
 * How the invoicing automation behaves. Kept in settings, like the billing
 * profile, so it can be changed from the dashboard without a deploy.
 *
 * Anything that writes to a client is off until someone turns it on.
 */
class InvoicingSettings
{
    private const KEY = 'invoicing';

    public const DEFAULTS = [
        // Draft invoices for retainer months. Drafts only: nothing is
        // issued or sent without a person doing it.
        'auto_drafts' => true,
        // How many months back the generator looks for a missing month.
        'draft_lookback_months' => 2,
        // How far back the "unbilled months" list on Today looks.
        'unbilled_lookback_months' => 24,
        // Overdue reminders go to clients on WhatsApp, so they are off.
        'reminders_enabled' => false,
        'reminder_first_after_days' => 1,
        'reminder_every_days' => 7,
        'reminder_max' => 3,
    ];

    /** @return array<string, bool|int> */
    public static function current(): array
    {
        $stored = Setting::map()[self::KEY] ?? [];
        $out = [];

        foreach (self::DEFAULTS as $key => $default) {
            $value = $stored[$key] ?? $default;
            $out[$key] = is_bool($default) ? (bool) $value : (int) $value;
        }

        return $out;
    }

    public static function get(string $key): bool|int
    {
        return self::current()[$key];
    }

    /** @param array<string, mixed> $data */
    public static function save(array $data): void
    {
        $setting = Setting::firstOrNew(['key' => self::KEY]);
        $setting->value = array_intersect_key($data + self::current(), self::DEFAULTS);
        $setting->save();
    }
}
