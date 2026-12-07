<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Shares of a work's price for the people on it, and expenses that belong to
 * one work. Everything is nullable or defaulted: existing rows are untouched
 * and no figure is recalculated.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->foreignId('engagement_id')->nullable()->constrained()->nullOnDelete();
        });
        Schema::table('engagements', function (Blueprint $table) {
            // price: the share is a percent of the work price. net: of the price less its expenses.
            $table->string('share_basis', 5)->default('price');
        });
        Schema::table('client_item_access', function (Blueprint $table) {
            // A person's percent of the work (rows of kind engagement only).
            $table->decimal('share_percent', 5, 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('client_item_access', fn (Blueprint $t) => $t->dropColumn('share_percent'));
        Schema::table('engagements', fn (Blueprint $t) => $t->dropColumn('share_basis'));
        Schema::table('expenses', function (Blueprint $t) {
            $t->dropConstrainedForeignId('engagement_id');
        });
    }
};
