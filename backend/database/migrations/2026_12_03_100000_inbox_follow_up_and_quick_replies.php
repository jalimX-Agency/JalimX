<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Inbox helpers: a conversation can be flagged "follow up", and saved
 * answers can be inserted by typing their shortcut.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('whatsapp_contacts', function (Blueprint $table) {
            $table->timestamp('follow_up_at')->nullable()->after('unread');
        });

        Schema::create('whatsapp_quick_replies', function (Blueprint $table) {
            $table->id();
            $table->string('shortcut', 32)->unique();
            $table->string('body', 1000);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_quick_replies');
        Schema::table('whatsapp_contacts', function (Blueprint $table) {
            $table->dropColumn('follow_up_at');
        });
    }
};
