<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cafes', function (Blueprint $table) {
            if (!Schema::hasColumn('cafes', 'tax_enabled')) {
                $table->boolean('tax_enabled')->default(false)->after('inactivity_days');
            }
            if (!Schema::hasColumn('cafes', 'tax_rate')) {
                $table->decimal('tax_rate', 5, 2)->default(14.00)->after('tax_enabled');
            }
        });
    }

    public function down(): void
    {
        Schema::table('cafes', function (Blueprint $table) {
            $table->dropColumn(['tax_enabled', 'tax_rate']);
        });
    }
};
