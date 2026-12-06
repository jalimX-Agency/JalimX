<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Who did what, and when. One row per thing worth remembering: a password
 * shown, an invoice deleted, a role changed, a sign-in. Never the password,
 * never the message text: only what happened and to which record.
 * The name is copied onto the row, so the history still reads right after
 * someone is switched off or renamed.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('activity_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('actor', 120);
            $table->string('action', 60);
            $table->string('summary', 190);
            $table->string('subject', 190)->nullable();
            $table->string('category', 20);
            $table->boolean('sensitive')->default(false);
            $table->string('ip', 45)->nullable();
            $table->string('device', 120)->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['category', 'id']);
            $table->index(['user_id', 'id']);
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_logs');
    }
};
