<?php

namespace Tests\Feature;

use App\Enums\PaymentStatus;
use App\Models\Payment;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ParentPaymentTest extends TestCase
{
    use RefreshDatabase;

    public function test_parent_can_pay_for_multiple_siblings_but_never_twice_for_same_child_period(): void
    {
        Storage::fake('local');

        $parent = User::factory()->parent()->create();
        $child1 = Student::factory()->create([
            'parent_id' => $parent->id,
            'full_name' => 'Budi Santoso',
            'monthly_fee' => 400000,
        ]);
        $child2 = Student::factory()->create([
            'parent_id' => $parent->id,
            'full_name' => 'Siti Santoso',
            'monthly_fee' => 350000,
        ]);

        Sanctum::actingAs($parent);

        // Parent lists both children
        $this->getJson('/api/parent/children')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        // Child 1 initially eligible to pay
        $this->getJson("/api/parent/payments/status?student_id={$child1->id}&billing_period=2026-12")
            ->assertOk()
            ->assertJsonPath('can_pay', true)
            ->assertJsonPath('monthly_fee', 400000);

        // First submission for Child 1 succeeds (tampered amount ignored; server uses student.monthly_fee)
        $firstResponse = $this->post('/api/parent/payments', [
            'student_id' => $child1->id,
            'billing_period' => '2026-12',
            'amount' => 1,
            'payment_method' => 'bank_transfer',
            'reference_number' => 'TRF-BUDI-01',
            'student_notes' => 'Bayar SPP Budi Desember',
            'proof' => UploadedFile::fake()->image('bukti-budi.png', 300, 300),
        ], ['Accept' => 'application/json']);

        $firstResponse
            ->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.amount', 400000)
            ->assertJsonPath('data.submitted_by.id', $parent->id)
            ->assertJsonPath('data.student.full_name', 'Budi Santoso');

        $paymentChild1 = Payment::query()->firstOrFail();
        Storage::disk('local')->assertExists($paymentChild1->proof_path);

        // Parent can view proof for their child
        $this->get("/api/payments/{$paymentChild1->id}/proof")->assertOk();

        // Duplicate payment for Child 1 in same period MUST fail with 409 & leave no orphan file
        $this->post('/api/parent/payments', [
            'student_id' => $child1->id,
            'billing_period' => '2026-12',
            'proof' => UploadedFile::fake()->image('bukti-duplikat.png'),
        ], ['Accept' => 'application/json'])
            ->assertStatus(409);

        $this->assertDatabaseCount('payments', 1);
        $this->assertCount(1, Storage::disk('local')->allFiles());

        // Same parent CAN pay for Child 2 (sibling) in the SAME billing period!
        $this->post('/api/parent/payments', [
            'student_id' => $child2->id,
            'billing_period' => '2026-12',
            'proof' => UploadedFile::fake()->create('bukti-siti.pdf', 100, 'application/pdf'),
        ], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.amount', 350000)
            ->assertJsonPath('data.student.full_name', 'Siti Santoso');

        // Verify Child 1's payment as admin -> parent STILL cannot pay again for Child 1
        $admin = User::factory()->admin()->create();
        $paymentChild1->update([
            'status' => PaymentStatus::Verified,
            'verified_by' => $admin->id,
            'verified_at' => now(),
        ]);

        $this->post('/api/parent/payments', [
            'student_id' => $child1->id,
            'billing_period' => '2026-12',
            'proof' => UploadedFile::fake()->image('bukti-lunas-ulang.png'),
        ], ['Accept' => 'application/json'])
            ->assertStatus(409);

        // Parent history returns both children's payments, and filters cleanly by student_id
        $this->getJson('/api/parent/payments')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson("/api/parent/payments?student_id={$child2->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.student_id', $child2->id);
    }

    public function test_database_partial_unique_index_blocks_concurrent_duplicate_active_payments(): void
    {
        $student = Student::factory()->create();

        Payment::factory()->create([
            'student_id' => $student->id,
            'billing_period' => '2026-12',
            'status' => PaymentStatus::Pending,
        ]);

        $this->expectException(QueryException::class);

        Payment::factory()->create([
            'student_id' => $student->id,
            'billing_period' => '2026-12',
            'status' => PaymentStatus::Pending,
        ]);
    }

    public function test_parent_can_resubmit_after_admin_rejection_while_preserving_audit_history(): void
    {
        Storage::fake('local');

        $parent = User::factory()->parent()->create();
        $child = Student::factory()->create(['parent_id' => $parent->id]);
        $admin = User::factory()->admin()->create();

        Payment::factory()->rejected($admin, 'Nominal transfer kurang.')->create([
            'student_id' => $child->id,
            'submitted_by' => $parent->id,
            'billing_period' => '2026-12',
        ]);

        Sanctum::actingAs($parent);

        $this->getJson("/api/parent/payments/status?student_id={$child->id}&billing_period=2026-12")
            ->assertOk()
            ->assertJsonPath('can_pay', true)
            ->assertJsonPath('latest_rejected_payment.rejection_reason', 'Nominal transfer kurang.');

        $this->post('/api/parent/payments', [
            'student_id' => $child->id,
            'billing_period' => '2026-12',
            'proof' => UploadedFile::fake()->image('bukti-revisi.jpg'),
        ], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'pending');

        $this->assertDatabaseCount('payments', 2);
    }

    public function test_parent_cannot_pay_for_or_view_another_parents_child_or_upload_invalid_file(): void
    {
        Storage::fake('local');

        $parentA = User::factory()->parent()->create();
        $parentB = User::factory()->parent()->create();

        $childA = Student::factory()->create(['parent_id' => $parentA->id]);
        $childB = Student::factory()->create(['parent_id' => $parentB->id]);

        Storage::disk('local')->put('payment-proofs/2026-12/secret.png', 'fake-image-bytes');

        $paymentA = Payment::factory()->create([
            'student_id' => $childA->id,
            'submitted_by' => $parentA->id,
            'proof_path' => 'payment-proofs/2026-12/secret.png',
        ]);

        Sanctum::actingAs($parentB);

        // Parent B cannot view Parent A's child proof, status, history, or submit payment for child A
        $this->getJson("/api/payments/{$paymentA->id}/proof")->assertForbidden();
        $this->getJson("/api/parent/payments/status?student_id={$childA->id}&billing_period=2026-12")->assertForbidden();
        $this->getJson("/api/parent/payments?student_id={$childA->id}")->assertForbidden();

        $this->post('/api/parent/payments', [
            'student_id' => $childA->id,
            'billing_period' => '2026-12',
            'proof' => UploadedFile::fake()->image('hack.png'),
        ], ['Accept' => 'application/json'])->assertForbidden();

        // Uploading disallowed file type for own child fails validation
        $this->post('/api/parent/payments', [
            'student_id' => $childB->id,
            'billing_period' => '2026-12',
            'proof' => UploadedFile::fake()->create('script.php', 10, 'text/plain'),
        ], ['Accept' => 'application/json'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['proof']);
    }
}
