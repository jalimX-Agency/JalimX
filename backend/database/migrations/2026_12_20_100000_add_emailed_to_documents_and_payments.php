<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** When an invoice, or the confirmation of a payment, last went out by email. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('documents', function (Blueprint $table) {
            $table->timestamp('emailed_at')->nullable();
            $table->string('emailed_to', 190)->nullable();
        });
        Schema::table('payments', function (Blueprint $table) {
            $table->timestamp('emailed_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('documents', fn (Blueprint $table) => $table->dropColumn(['emailed_at', 'emailed_to']));
        Schema::table('payments', fn (Blueprint $table) => $table->dropColumn('emailed_at'));
    }
};
