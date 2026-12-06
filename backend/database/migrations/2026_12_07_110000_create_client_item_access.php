<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The exact works, files, tasks and logins a member may reach on a client,
 * for areas set to "selected". A new item has no row, so it stays hidden
 * until someone ticks it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('client_item_access', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('client_id')->constrained()->cascadeOnDelete();
            // engagement, attachment, task or credential.
            $table->string('kind', 16);
            $table->unsignedBigInteger('item_id');
            // see, reveal (logins only) or manage.
            $table->string('level', 8);
            $table->timestamps();
            $table->unique(['user_id', 'kind', 'item_id']);
            $table->index(['user_id', 'client_id', 'kind']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_item_access');
    }
};
