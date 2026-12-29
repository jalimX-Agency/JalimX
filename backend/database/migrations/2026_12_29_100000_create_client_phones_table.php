<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A client can hold more than one number: the owner's, the person who pays,
 * the desk. The invoice goes to whichever one the studio picks at send time,
 * and the first is the one the rest of the dashboard keeps using.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('client_phones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('client_id')->constrained()->cascadeOnDelete();
            $table->string('label', 40)->nullable();
            $table->string('number', 40);
            $table->boolean('is_primary')->default(false);
            $table->unsignedSmallInteger('position')->default(0);
            $table->timestamps();
            $table->index(['client_id', 'position']);
        });

        // Whatever number each client already had becomes their first one, so
        // no client loses a number when the single field turns into a list.
        $now = now();
        DB::table('clients')
            ->whereNotNull('phone')
            ->where('phone', '!=', '')
            ->orderBy('id')
            ->each(function ($client) use ($now) {
                DB::table('client_phones')->insert([
                    'client_id' => $client->id,
                    'label' => null,
                    'number' => $client->phone,
                    'is_primary' => true,
                    'position' => 0,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_phones');
    }
};
