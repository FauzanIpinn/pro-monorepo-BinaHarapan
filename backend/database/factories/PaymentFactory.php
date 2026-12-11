<?php

namespace Database\Factories;

use App\Enums\PaymentStatus;
use App\Models\Payment;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Payment>
 */
class PaymentFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'student_id' => Student::factory(),
            'submitted_by' => fn (array $attributes) => Student::query()->find($attributes['student_id'])?->parent_id,
            'billing_period' => now()->format('Y-m'),
            'amount' => config('spp.default_monthly_fee', 350000),
            'payment_method' => fake()->randomElement(['bank_transfer', 'e_wallet', 'cash']),
            'reference_number' => 'TRF-'.strtoupper(fake()->bothify('########??')),
            'proof_path' => 'payment-proofs/sample-proof.png',
            'proof_original_name' => 'bukti-transfer.png',
            'proof_mime_type' => 'image/png',
            'status' => PaymentStatus::Pending,
            'student_notes' => 'Pembayaran SPP bulanan oleh orang tua',
            'rejection_reason' => null,
            'verified_by' => null,
            'verified_at' => null,
        ];
    }

    public function verified(?User $admin = null): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => PaymentStatus::Verified,
            'rejection_reason' => null,
            'verified_by' => $admin?->id ?? User::factory()->admin(),
            'verified_at' => now(),
        ]);
    }

    public function rejected(?User $admin = null, string $reason = 'Bukti transfer tidak terbaca dengan jelas.'): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => PaymentStatus::Rejected,
            'rejection_reason' => $reason,
            'verified_by' => $admin?->id ?? User::factory()->admin(),
            'verified_at' => now(),
        ]);
    }
}
