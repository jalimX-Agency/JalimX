<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A payout record for a person's share of a work: when it was paid and how
 * much. Nullable, so every existing row is untouched. Written only when the
 * owner presses "Mark as paid"; it changes no invoice or payment.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('client_item_access', function (Blueprint $table) {
            $table->timestamp('paid_out_at')->nullable();
            $table->unsignedBigInteger('paid_out_amount')->nullable(); // centimes
        });
    }

    public function down(): void
    {
        Schema::table('client_item_access', fn (Blueprint $table) => $table->dropColumn(['paid_out_at', 'paid_out_amount']));
    }
};
