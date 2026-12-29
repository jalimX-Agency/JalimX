<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;

class Client extends Model implements HasMedia
{
    use InteractsWithMedia;

    protected $fillable = [
        'name', 'legal_name', 'ice',
        'contact_name', 'email', 'phone', 'website',
        'address', 'city', 'country', 'currency',
        'notes', 'lead_id',
    ];

    public function registerMediaCollections(): void
    {
        // Beside their name in the dashboard. Not the case study's, which is public.
        $this->addMediaCollection('logo')->singleFile();
    }

    /** The work done for them, newest first. */
    public function engagements(): HasMany
    {
        return $this->hasMany(Engagement::class)->latest('id');
    }

    /** Their quotes and invoices, newest first. */
    public function documents(): HasMany
    {
        return $this->hasMany(Document::class)->latest('id');
    }

    /** Their logins, whichever piece of work they belong to. */
    public function credentials(): HasMany
    {
        return $this->hasMany(Credential::class)->orderBy('label');
    }

    /** Every number they can be reached on, the first one first. */
    public function phones(): HasMany
    {
        return $this->hasMany(ClientPhone::class)->orderByDesc('is_primary')->orderBy('position');
    }

    /** The enquiry this client came from, when they came from one. */
    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }
}
