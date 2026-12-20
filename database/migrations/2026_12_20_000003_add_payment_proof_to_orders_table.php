<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            if (!Schema::hasColumn('orders', 'payment_proof_url')) {
                $table->string('payment_proof_url', 500)->nullable()->after('payment_method');
            }
        });

        Schema::table('cafes', function (Blueprint $table) {
            if (!Schema::hasColumn('cafes', 'instapay_handle')) {
                $table->string('instapay_handle', 120)->nullable()->after('tax_rate');
            }
            if (!Schema::hasColumn('cafes', 'wallet_number')) {
                $table->string('wallet_number', 40)->nullable()->after('instapay_handle');
            }
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn('payment_proof_url');
        });
        Schema::table('cafes', function (Blueprint $table) {
            $table->dropColumn(['instapay_handle', 'wallet_number']);
        });
    }
};
