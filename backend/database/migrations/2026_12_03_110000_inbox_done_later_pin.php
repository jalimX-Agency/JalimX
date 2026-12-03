<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Inbox workflow on a conversation: "done" marks it answered, "later"
 * hides it until a time, "pin" keeps it on top of the list. All three are
 * states, not deletions: a new message from the person always brings the
 * conversation back.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('whatsapp_contacts', function (Blueprint $table) {
            $table->timestamp('resolved_at')->nullable()->after('follow_up_at');
            $table->timestamp('later_until')->nullable()->after('resolved_at');
            $table->timestamp('pinned_at')->nullable()->after('later_until');
        });
    }

    public function down(): void
    {
        Schema::table('whatsapp_contacts', function (Blueprint $table) {
            $table->dropColumn(['resolved_at', 'later_until', 'pinned_at']);
        });
    }
};
