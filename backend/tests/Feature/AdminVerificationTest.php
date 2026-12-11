<?php

namespace Tests\Feature;

use App\Enums\PaymentStatus;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AdminVerificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_verify_pending_payment_and_cannot_mutate_finalized_payment(): void
    {
        $admin = User::factory()->admin()->create();
        $payment = Payment::factory()->create(['status' => PaymentStatus::Pending]);

        Sanctum::actingAs($admin);

        $this->patchJson("/api/admin/payments/{$payment->id}/verify")
            ->assertOk()
            ->assertJsonPath('data.status', 'verified')
            ->assertJsonPath('data.verified_by.id', $admin->id);

        $this->patchJson("/api/admin/payments/{$payment->id}/verify")
            ->assertStatus(409);

        $this->patchJson("/api/admin/payments/{$payment->id}/reject", [
            'rejection_reason' => 'Salah klik verifikasi.',
        ])->assertStatus(409);
    }

    public function test_admin_can_reject_pending_payment_with_required_reason(): void
    {
        $admin = User::factory()->admin()->create();
        $payment = Payment::factory()->create(['status' => PaymentStatus::Pending]);

        Sanctum::actingAs($admin);

        $this->patchJson("/api/admin/payments/{$payment->id}/reject", [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['rejection_reason']);

        $this->patchJson("/api/admin/payments/{$payment->id}/reject", [
            'rejection_reason' => 'Bukti transfer buram, mohon upload ulang.',
        ])->assertOk()
            ->assertJsonPath('data.status', 'rejected')
            ->assertJsonPath('data.rejection_reason', 'Bukti transfer buram, mohon upload ulang.');

        $this->patchJson("/api/admin/payments/{$payment->id}/verify")
            ->assertStatus(409);
    }

    public function test_parent_and_treasurer_are_forbidden_from_admin_verification_endpoints(): void
    {
        $parent = User::factory()->parent()->create();
        $treasurer = User::factory()->treasurer()->create();
        $payment = Payment::factory()->create(['status' => PaymentStatus::Pending]);

        Sanctum::actingAs($parent);
        $this->patchJson("/api/admin/payments/{$payment->id}/verify")->assertForbidden();
        $this->patchJson("/api/admin/payments/{$payment->id}/reject", [
            'rejection_reason' => 'Alasan tidak sah.',
        ])->assertForbidden();

        Sanctum::actingAs($treasurer);
        $this->getJson('/api/admin/payments')->assertForbidden();
        $this->patchJson("/api/admin/payments/{$payment->id}/verify")->assertForbidden();
        $this->patchJson("/api/admin/payments/{$payment->id}/reject", [
            'rejection_reason' => 'Bendahara tidak boleh mengubah status.',
        ])->assertForbidden();
    }
}
