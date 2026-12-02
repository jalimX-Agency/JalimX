<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Credit notes point at the invoice they correct; overdue reminders keep
 * count of what was sent so the same client is not chased every day.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('documents', function (Blueprint $table) {
            // Restricted: the invoice a credit note corrects must stay.
            $table->foreignId('credit_for_id')->nullable()->constrained('documents')->restrictOnDelete();
            // Written by the monthly generator, so Today can say so.
            $table->boolean('auto_generated')->default(false);
            $table->unsignedSmallInteger('reminder_count')->default(0);
            $table->timestamp('last_reminded_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('documents', function (Blueprint $table) {
            $table->dropConstrainedForeignId('credit_for_id');
            $table->dropColumn(['auto_generated', 'reminder_count', 'last_reminded_at']);
        });
    }
};
