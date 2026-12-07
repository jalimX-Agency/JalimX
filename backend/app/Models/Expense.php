<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Money that went out. Always in MAD, always the amount actually paid
 * (VAT included); the VAT and the cost without it are worked out.
 */
class Expense extends Model
{
    public const CATEGORIES = [
        'software' => 'Software & subscriptions',
        'advertising' => 'Advertising',
        'contractors' => 'Contractors',
        'equipment' => 'Equipment',
        'travel' => 'Travel',
        'rent_office' => 'Rent & office',
        'internet_phone' => 'Internet & phone',
        'taxes_fees' => 'Taxes & bank fees',
        'training' => 'Training',
        'other' => 'Other',
    ];

    /** The VAT rates in force in Morocco since the 2024-2026 reform (CGI art. 99); 0 means none on the receipt. */
    public const TVA_RATES = [0, 10, 20];

    protected $fillable = ['title', 'spent_on', 'amount', 'tva_rate', 'tva_deductible', 'category', 'note', 'repeats', 'engagement_id'];

    protected function casts(): array
    {
        return [
            'spent_on' => 'date',
            'amount' => 'decimal:2',
            'tva_rate' => 'decimal:2',
            'tva_deductible' => 'boolean',
            'repeats' => 'boolean',
        ];
    }

    public function amountCentimes(): int
    {
        return (int) round((float) $this->amount * 100);
    }

    /** The VAT inside the amount paid, in centimes. */
    public function tvaCentimes(): int
    {
        $rate = (float) $this->tva_rate;

        return $rate > 0 ? (int) round($this->amountCentimes() * $rate / (100 + $rate)) : 0;
    }

    /** The VAT that can come off what is owed, in centimes. */
    public function deductibleTvaCentimes(): int
    {
        return $this->tva_deductible ? $this->tvaCentimes() : 0;
    }

    public function netCentimes(): int
    {
        return $this->amountCentimes() - $this->tvaCentimes();
    }
}
