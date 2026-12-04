<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * A quick invoice is billed to a name typed on the invoice, not to a client
 * record. The column stays a foreign key; it can now be empty.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('documents', function (Blueprint $table) {
            $table->unsignedBigInteger('client_id')->nullable()->change();
        });
    }

    public function down(): void
    {
        // Not reversible once a quick invoice exists: it has no client to point at.
    }
};
