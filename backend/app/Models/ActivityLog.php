<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One remembered action. Written by App\Support\Activity, read by the owner. */
class ActivityLog extends Model
{
    public $timestamps = false;

    public const CATEGORIES = [
        'logins' => 'Passwords and logins',
        'money' => 'Money',
        'team' => 'Team and roles',
        'signins' => 'Sign-ins',
        'work' => 'Clients and work',
        'other' => 'Other',
    ];

    protected $fillable = ['user_id', 'actor', 'action', 'summary', 'subject', 'category', 'sensitive', 'ip', 'device'];

    protected function casts(): array
    {
        return ['sensitive' => 'boolean', 'created_at' => 'datetime'];
    }
}
