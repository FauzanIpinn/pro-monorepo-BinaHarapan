<?php

namespace Tests\Feature;

use App\Enums\PaymentStatus;
use App\Models\Payment;
use App\Models\Student;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TreasurerMonitoringTest extends TestCase
{
    use RefreshDatabase;

    public function test_treasurer_can_filter_payments_history_and_view_summary(): void
    {
        Storage::fake('local');

        $admin = User::factory()->admin()->create();
        $treasurer = User::factory()->treasurer()->create();

        $parent1 = User::factory()->parent()->create(['name' => 'Hendra Wijaya']);
        $student1 = Student::factory()->create([
            'parent_id' => $parent1->id,
            'full_name' => 'Alya Putri',
            'nis' => '20260101',
            'class_name' => 'XII-IPA-1',
            'monthly_fee' => 350000,
        ]);

        $student2 = Student::factory()->create([
            'full_name' => 'Bagas Pratama',
            'nis' => '20260102',
            'class_name' => 'XI-IPS-2',
            'monthly_fee' => 350000,
        ]);

        $student3 = Student::factory()->create([
            'full_name' => 'Citra Lestari',
            'nis' => '20260103',
            'class_name' => 'XII-IPA-1',
            'monthly_fee' => 350000,
        ]);

        Student::factory()->create([
            'class_name' => 'XI-IPS-2',
            'monthly_fee' => 350000,
        ]);

        Storage::disk('local')->put('payment-proofs/2026-12/alya.png', 'png-data');

        $payment1 = Payment::factory()->verified($admin)->create([
            'student_id' => $student1->id,
            'submitted_by' => $parent1->id,
            'billing_period' => '2026-12',
            'amount' => 350000,
            'payment_method' => 'bank_transfer',
            'reference_number' => 'TRF-ALYA-99',
            'proof_path' => 'payment-proofs/2026-12/alya.png',
            'verified_at' => '2026-12-05 10:00:00',
        ]);

        Payment::factory()->create([
            'student_id' => $student2->id,
            'billing_period' => '2026-12',
            'amount' => 350000,
            'payment_method' => 'e_wallet',
            'status' => PaymentStatus::Pending,
        ]);

        Payment::factory()->rejected($admin)->create([
            'student_id' => $student3->id,
            'billing_period' => '2026-12',
            'amount' => 350000,
        ]);

        Sanctum::actingAs($treasurer);

        // Filter by status + class_name
        $this->getJson('/api/treasurer/payments?status=verified&class_name=XII-IPA-1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.student.nis', '20260101')
            ->assertJsonPath('data.0.student.full_name', 'Alya Putri')
            ->assertJsonPath('data.0.student.parent.name', 'Hendra Wijaya');

        // Filter by search (student name, parent name, and NIS)
        $this->getJson('/api/treasurer/payments?search=Alya')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->getJson('/api/treasurer/payments?search=Hendra')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->getJson('/api/treasurer/payments?search=20260102')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.status', 'pending');

        // Filter by verified_at date range
        $this->getJson('/api/treasurer/payments?date_field=verified_at&date_from=2026-12-01&date_to=2026-12-06')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $payment1->id);

        // Treasurer can download proof
        $this->get("/api/payments/{$payment1->id}/proof")->assertOk();

        // Treasurer summary across all 4 students
        $this->getJson('/api/treasurer/summary?billing_period=2026-12')
            ->assertOk()
            ->assertJsonPath('data.total_students', 4)
            ->assertJsonPath('data.verified_count', 1)
            ->assertJsonPath('data.pending_count', 1)
            ->assertJsonPath('data.rejected_count', 1)
            ->assertJsonPath('data.unpaid_count', 2)
            ->assertJsonPath('data.total_verified_amount', 350000)
            ->assertJsonPath('data.expected_total_amount', 1400000)
            ->assertJsonPath('data.collection_rate_percent', 25);

        $this->getJson('/api/treasurer/classes')
            ->assertOk()
            ->assertJsonPath('data', ['XI-IPS-2', 'XII-IPA-1']);
    }

    public function test_role_boundaries_for_treasurer_and_parent(): void
    {
        $parent = User::factory()->parent()->create();
        $treasurer = User::factory()->treasurer()->create();

        Sanctum::actingAs($parent);
        $this->getJson('/api/treasurer/payments')->assertForbidden();
        $this->getJson('/api/treasurer/summary')->assertForbidden();

        Sanctum::actingAs($treasurer);
        $this->postJson('/api/parent/payments', [])->assertForbidden();
    }
}
