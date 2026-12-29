<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One number a client can be reached on. */
class ClientPhone extends Model
{
    protected $fillable = ['client_id', 'label', 'number', 'is_primary', 'position'];

    protected $casts = ['is_primary' => 'boolean'];

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }
}
