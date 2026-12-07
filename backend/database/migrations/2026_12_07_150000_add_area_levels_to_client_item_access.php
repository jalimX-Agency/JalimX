<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A person on a work can get their own level for its tasks and its files.
 * Empty means they follow the level they have on the work, as before.
 * Values: none, see, manage.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('client_item_access', function (Blueprint $table) {
            $table->string('tasks_level', 8)->nullable();
            $table->string('files_level', 8)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('client_item_access', function (Blueprint $table) {
            $table->dropColumn(['tasks_level', 'files_level']);
        });
    }
};
