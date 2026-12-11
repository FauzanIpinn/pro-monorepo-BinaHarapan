<?php

namespace Tests\Feature;

use App\Enums\PaymentStatus;
use App\Models\Payment;
use App\Models\Student;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SecurityAndQaRegressionTest extends TestCase
{
    use RefreshDatabase;

    /**
     * BUG-01: Spoofed multipart Content-Type (`text/html; pdf`) on PNG polyglot
     * MUST NOT be stored or served as HTML; strict MIME detection & security headers required.
     */
    public function test_bug01_spoofed_mime_polyglot_is_stored_with_server_detected_mime_and_hardened_headers(): void
    {
        Storage::fake('local');

        $parent = User::factory()->parent()->create();
        $child = Student::factory()->create(['parent_id' => $parent->id]);
        $admin = User::factory()->admin()->create();

        // Build a valid 1x1 PNG polyglot with embedded <script> payload
        $pngBytes = base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
        );
        $polyglot = $pngBytes.'<script>fetch("/api/backend/admin/payments/1/verify",{method:"PATCH"})</script>';

        $tmpPath = tempnam(sys_get_temp_dir(), 'polyglot_');
        file_put_contents($tmpPath, $polyglot);

        try {
            $spoofedFile = new UploadedFile($tmpPath, 'bukti.png', 'text/html; pdf', null, true);

            Sanctum::actingAs($parent);

            $response = $this->post('/api/parent/payments', [
                'student_id' => $child->id,
                'billing_period' => now('Asia/Jakarta')->format('Y-m'),
                'proof' => $spoofedFile,
            ], ['Accept' => 'application/json']);

            $response
                ->assertCreated()
                ->assertJsonPath('data.proof.mime_type', 'image/png');

            $payment = Payment::query()->firstOrFail();
            $this->assertSame('image/png', $payment->proof_mime_type);
            $this->assertStringEndsWith('.png', $payment->proof_path);

            // Admin previews proof -> must receive hardened headers and exact whitelisted Content-Type
            Sanctum::actingAs($admin);

            $proofResponse = $this->get("/api/payments/{$payment->id}/proof");
            $proofResponse
                ->assertOk()
                ->assertHeader('X-Content-Type-Options', 'nosniff')
                ->assertHeader('Content-Security-Policy', "default-src 'none'; sandbox");

            $this->assertSame('image/png', $proofResponse->headers->get('Content-Type'));
        } finally {
            @unlink($tmpPath);
        }
    }

    /**
     * BUG-01 Defense-in-depth: Even if a legacy/tampered file on disk is text/html,
     * PaymentProofController MUST force application/octet-stream + attachment download + nosniff + sandbox CSP.
     */
    public function test_bug01_non_whitelisted_stored_file_is_forced_to_octet_stream_attachment(): void
    {
        Storage::fake('local');
        Storage::disk('local')->put('payment-proofs/2026-12/evil.html', '<html><script>alert(1)</script></html>');

        $admin = User::factory()->admin()->create();
        $payment = Payment::factory()->create([
            'proof_path' => 'payment-proofs/2026-12/evil.html',
            'proof_original_name' => 'evil.html',
            'proof_mime_type' => 'text/html; pdf',
        ]);

        Sanctum::actingAs($admin);

        $response = $this->get("/api/payments/{$payment->id}/proof");
        $response
            ->assertOk()
            ->assertHeader('Content-Type', 'application/octet-stream')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Content-Security-Policy', "default-src 'none'; sandbox");

        $this->assertStringContainsString(
            'attachment',
            strtolower((string) $response->headers->get('Content-Disposition'))
        );
    }

    /**
     * BUG-02: 12 distinct parents authenticating from the same BFF IP must NOT hit 429 lockout,
     * while 11 rapid attempts on the SAME email + IP ARE throttled.
     */
    public function test_bug02_login_rate_limiter_keys_by_email_and_ip_avoiding_global_bff_lockout(): void
    {
        $parents = User::factory()->parent()->count(12)->create();

        foreach ($parents as $parent) {
            $this->postJson('/api/auth/login', [
                'email' => $parent->email,
                'password' => 'password',
            ])->assertOk();
        }

        // Same account failing 10 times gets throttled on the 11th attempt
        $target = User::factory()->parent()->create();
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/auth/login', [
                'email' => $target->email,
                'password' => 'wrong-password',
            ])->assertUnprocessable();
        }

        $this->postJson('/api/auth/login', [
            'email' => $target->email,
            'password' => 'wrong-password',
        ])->assertStatus(429);
    }

    /**
     * BUG-05: Payment submitted at 2026-12-11 02:30 WIB (= 2026-12-10 19:30 UTC)
     * MUST match WIB date filter 2026-12-11..2026-12-11 and NOT 2026-12-10..2026-12-10.
     */
    public function test_bug05_treasurer_date_filter_respects_wib_asia_jakarta_boundaries(): void
    {
        $treasurer = User::factory()->treasurer()->create();

        // 2026-12-10 19:30:00 UTC === 2026-12-11 02:30:00 WIB (UTC+7)
        $payment = Payment::factory()->create([
            'created_at' => '2026-12-10 19:30:00',
            'updated_at' => '2026-12-10 19:30:00',
        ]);

        Sanctum::actingAs($treasurer);

        $this->getJson('/api/treasurer/payments?date_from=2026-12-11&date_to=2026-12-11')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $payment->id);

        $this->getJson('/api/treasurer/payments?date_from=2026-12-10&date_to=2026-12-10')
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    /**
     * BUG-06: LIKE wildcards (`%` and `_`) in search query must be escaped as literal characters.
     */
    public function test_bug06_search_escapes_like_wildcards(): void
    {
        $treasurer = User::factory()->treasurer()->create();
        Payment::factory()->count(3)->create([
            'reference_number' => 'TRF-NORMAL-123',
        ]);

        Sanctum::actingAs($treasurer);

        $this->getJson('/api/treasurer/payments?search='.urlencode('%'))
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->getJson('/api/treasurer/payments?search='.urlencode('_'))
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    /**
     * BUG-07: Out-of-range billing_period values (`9999-12`, `0001-01`) must fail validation with 422.
     */
    public function test_bug07_out_of_range_billing_period_is_rejected(): void
    {
        Storage::fake('local');

        $parent = User::factory()->parent()->create();
        $child = Student::factory()->create(['parent_id' => $parent->id]);

        Sanctum::actingAs($parent);

        foreach (['9999-12', '0001-01'] as $invalidPeriod) {
            $this->post('/api/parent/payments', [
                'student_id' => $child->id,
                'billing_period' => $invalidPeriod,
                'proof' => UploadedFile::fake()->image('bukti.png'),
            ], ['Accept' => 'application/json'])
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['billing_period']);
        }
    }

    /**
     * BUG-08 (Backend): Treasurer can fetch paginated unpaid active students
     * (including those with only rejected submissions, excluding verified/pending/inactive).
     */
    public function test_bug08_treasurer_unpaid_students_endpoint_lists_unpaid_and_rejected_only_students(): void
    {
        $admin = User::factory()->admin()->create();
        $treasurer = User::factory()->treasurer()->create();

        $paidStudent = Student::factory()->create(['full_name' => 'Siswa Lunas', 'class_name' => 'XII-IPA-1']);
        $pendingStudent = Student::factory()->create(['full_name' => 'Siswa Pending', 'class_name' => 'XII-IPA-1']);
        $rejectedStudent = Student::factory()->create(['full_name' => 'Siswa Ditolak', 'class_name' => 'XII-IPA-1']);
        $neverPaidStudent = Student::factory()->create(['full_name' => 'Siswa Belum Bayar', 'class_name' => 'XI-IPS-1']);
        Student::factory()->create(['full_name' => 'Siswa Nonaktif', 'class_name' => 'XII-IPA-1', 'is_active' => false]);

        Payment::factory()->verified($admin)->create([
            'student_id' => $paidStudent->id,
            'billing_period' => '2026-12',
        ]);
        Payment::factory()->create([
            'student_id' => $pendingStudent->id,
            'billing_period' => '2026-12',
            'status' => PaymentStatus::Pending,
        ]);
        Payment::factory()->rejected($admin, 'Bukti buram')->create([
            'student_id' => $rejectedStudent->id,
            'billing_period' => '2026-12',
        ]);

        Sanctum::actingAs($treasurer);

        $this->getJson('/api/treasurer/unpaid-students?billing_period=2026-12')
            ->assertOk()
            ->assertJsonPath('meta.total', 2);

        $this->getJson('/api/treasurer/unpaid-students?billing_period=2026-12&class_name=XII-IPA-1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $rejectedStudent->id)
            ->assertJsonPath('data.0.latest_rejected_payment.rejection_reason', 'Bukti buram');

        $this->getJson('/api/treasurer/unpaid-students?billing_period=2026-12&search='.urlencode($neverPaidStudent->nis))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $neverPaidStudent->id);
    }

    /**
     * BUG-09: Sanctum token expiration must be configured (not null).
     */
    public function test_bug09_sanctum_token_expiration_is_configured(): void
    {
        $this->assertNotNull(config('sanctum.expiration'));
        $this->assertGreaterThan(0, (int) config('sanctum.expiration'));
    }

    /**
     * BUG-10: Nonexistent student_id and another parent's student_id must BOTH return uniform 403 Forbidden.
     */
    public function test_bug10_nonexistent_and_unowned_student_ids_both_return_uniform_403(): void
    {
        Storage::fake('local');

        $parentA = User::factory()->parent()->create();
        $parentB = User::factory()->parent()->create();
        $childA = Student::factory()->create(['parent_id' => $parentA->id]);

        Sanctum::actingAs($parentB);

        $period = now('Asia/Jakarta')->format('Y-m');

        // periodStatus: both existing unowned ID and nonexistent ID return 403
        $this->getJson("/api/parent/payments/status?student_id={$childA->id}&billing_period={$period}")
            ->assertForbidden();
        $this->getJson("/api/parent/payments/status?student_id=999999&billing_period={$period}")
            ->assertForbidden();

        // store: both existing unowned ID and nonexistent ID return 403
        $this->post('/api/parent/payments', [
            'student_id' => $childA->id,
            'billing_period' => $period,
            'proof' => UploadedFile::fake()->image('a.png'),
        ], ['Accept' => 'application/json'])->assertForbidden();

        $this->post('/api/parent/payments', [
            'student_id' => 999999,
            'billing_period' => $period,
            'proof' => UploadedFile::fake()->image('b.png'),
        ], ['Accept' => 'application/json'])->assertForbidden();
    }

    /**
     * BUG-11: Inactive-only classes must be excluded from `/api/treasurer/classes`.
     */
    public function test_bug11_inactive_only_class_is_excluded_from_treasurer_classes(): void
    {
        $treasurer = User::factory()->treasurer()->create();

        Student::factory()->create(['class_name' => 'XII-IPA-1', 'is_active' => true]);
        Student::factory()->create(['class_name' => 'INACTIVE-ONLY-CLASS', 'is_active' => false]);

        Sanctum::actingAs($treasurer);

        $this->getJson('/api/treasurer/classes')
            ->assertOk()
            ->assertJsonPath('data', ['XII-IPA-1']);
    }
}
