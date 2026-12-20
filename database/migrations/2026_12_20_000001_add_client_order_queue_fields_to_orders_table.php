<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            if (!Schema::hasColumn('orders', 'order_number')) {
                $table->string('order_number', 32)->nullable()->unique()->after('invoice_number');
            }
            if (!Schema::hasColumn('orders', 'source')) {
                $table->enum('source', ['barista_pos', 'client_card'])
                    ->default('barista_pos')
                    ->after('order_number');
            }
            if (!Schema::hasColumn('orders', 'client_pickup_note')) {
                $table->string('client_pickup_note', 255)->nullable()->after('table_number');
            }
            if (!Schema::hasColumn('orders', 'accepted_at')) {
                $table->timestamp('accepted_at')->nullable()->after('client_pickup_note');
            }
            if (!Schema::hasColumn('orders', 'ready_at')) {
                $table->timestamp('ready_at')->nullable()->after('accepted_at');
            }
        });

        // Expand `status` enum safely for MySQL/PostgreSQL/SQLite
        if (DB::getDriverName() === 'mysql') {
            DB::statement(
                "ALTER TABLE orders MODIFY COLUMN status ENUM('open','pending_barista','preparing','ready','paid','cancelled','refunded') NOT NULL DEFAULT 'open'"
            );
        }
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn([
                'order_number',
                'source',
                'client_pickup_note',
                'accepted_at',
                'ready_at',
            ]);
        });
    }
};
