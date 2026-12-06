<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * What a person may do on each assigned client, area by area. Empty means
 * "as their role allows", so every existing assignment keeps working as it did.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('client_user', function (Blueprint $table) {
            $table->json('access')->nullable()->after('user_id');
        });
    }

    public function down(): void
    {
        Schema::table('client_user', fn (Blueprint $table) => $table->dropColumn('access'));
    }
};
