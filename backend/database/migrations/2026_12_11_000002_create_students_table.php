<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('students', function (Blueprint $table) {
            $table->id();
            // 1 Parent/Guardian (users.id) can own 1 or many Students (e.g., siblings)
            $table->foreignId('parent_id')->constrained('users')->cascadeOnDelete();
            $table->string('full_name', 150)->index();
            $table->string('nis', 30)->unique();
            $table->string('class_name', 50)->index();
            $table->string('academic_year', 20)->default('2026/2027');
            $table->unsignedBigInteger('monthly_fee')->default(350000);
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();

            $table->index(['parent_id', 'is_active'], 'students_parent_active_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('students');
    }
};
