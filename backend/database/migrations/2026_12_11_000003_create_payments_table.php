<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_id')->constrained()->cascadeOnDelete();
            $table->foreignId('submitted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('billing_period', 7); // YYYY-MM
            $table->unsignedBigInteger('amount'); // IDR integer, never float
            $table->string('payment_method', 30)->default('bank_transfer');
            $table->string('reference_number', 100)->nullable();
            $table->string('proof_path', 255);
            $table->string('proof_original_name', 255);
            $table->string('proof_mime_type', 100);
            $table->string('status', 20)->default('pending');
            $table->text('student_notes')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->foreignId('verified_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('verified_at')->nullable()->index();
            $table->timestamps();

            // Composite indexes for Admin & Treasurer filtering at scale
            $table->index(['status', 'billing_period', 'created_at'], 'payments_filter_idx');
            $table->index(['student_id', 'created_at'], 'payments_student_history_idx');
            $table->index(['billing_period', 'status'], 'payments_period_status_idx');
        });

        // Database-level race-condition guard:
        // Each student can only have ONE active (pending or verified) payment per billing_period.
        // Rejected payments remain in the table for audit history and allow parent re-submission.
        DB::statement(
            "CREATE UNIQUE INDEX payments_unique_active_per_student_period
             ON payments (student_id, billing_period)
             WHERE status IN ('pending', 'verified')"
        );
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
