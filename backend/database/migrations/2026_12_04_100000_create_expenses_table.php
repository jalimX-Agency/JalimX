<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->string('title', 120);
            $table->date('spent_on');
            // What was paid, VAT included. The VAT part is worked out from
            // the rate, so the amount always matches the receipt.
            $table->decimal('amount', 12, 2);
            $table->decimal('tva_rate', 5, 2)->default(0);
            // Whether the VAT can be taken off the VAT owed: it needs an invoice
            // in the business's name, and not every purchase qualifies.
            $table->boolean('tva_deductible')->default(true);
            $table->string('category', 30);
            $table->text('note')->nullable();
            // Only the newest entry of a monthly expense carries this; the
            // daily job writes the next month and hands it on.
            $table->boolean('repeats')->default(false);
            $table->foreignId('repeat_of')->nullable()->constrained('expenses')->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();

            $table->index('spent_on');
            $table->index('category');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expenses');
    }
};
