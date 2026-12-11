<?php

namespace Database\Seeders;

use App\Enums\PaymentStatus;
use App\Enums\UserRole;
use App\Models\Payment;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed Yayasan Bina Harapan:
     * - 1 Admin, 1 Bendahara
     * - 700 Parent/Guardian accounts covering exactly 800 Students (100 families with 2 siblings, 600 with 1 child)
     * - Demo Parent `orangtua@binaharapan.sch.id` has 2 siblings for immediate multi-child testing
     */
    public function run(): void
    {
        $passwordHash = Hash::make('password');
        $now = now();
        $defaultFee = (int) config('spp.default_monthly_fee', 350000);

        $sampleProofPath = config('spp.proof_directory', 'payment-proofs').'/sample-proof.png';
        $proofDisk = config('spp.proof_disk', 'local');
        if (! Storage::disk($proofDisk)->exists($sampleProofPath)) {
            $tinyPng = base64_decode(
                'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
            );
            Storage::disk($proofDisk)->put($sampleProofPath, $tinyPng);
        }

        // 1. Core Staff Accounts
        $admin = User::query()->create([
            'name' => 'Admin Yayasan Bina Harapan',
            'email' => 'admin@binaharapan.sch.id',
            'email_verified_at' => $now,
            'password' => $passwordHash,
            'role' => UserRole::Admin,
        ]);

        User::query()->create([
            'name' => 'Bendahara Yayasan Bina Harapan',
            'email' => 'bendahara@binaharapan.sch.id',
            'email_verified_at' => $now,
            'password' => $passwordHash,
            'role' => UserRole::Treasurer,
        ]);

        // 2. Demo Parent Account with 2 Siblings (Students #1 and #2 of 800)
        $demoParent = User::query()->create([
            'name' => 'Hendra Santoso',
            'email' => 'orangtua@binaharapan.sch.id',
            'email_verified_at' => $now,
            'password' => $passwordHash,
            'role' => UserRole::Parent,
        ]);

        $demoChild1 = Student::query()->create([
            'parent_id' => $demoParent->id,
            'full_name' => 'Budi Santoso',
            'nis' => '20260001',
            'class_name' => 'XII-IPA-1',
            'academic_year' => '2026/2027',
            'monthly_fee' => $defaultFee,
            'is_active' => true,
        ]);

        $demoChild2 = Student::query()->create([
            'parent_id' => $demoParent->id,
            'full_name' => 'Siti Santoso',
            'nis' => '20260002',
            'class_name' => 'X-IPA-2',
            'academic_year' => '2026/2027',
            'monthly_fee' => $defaultFee,
            'is_active' => true,
        ]);

        $previousPeriod = $now->copy()->subMonth()->format('Y-m');
        $currentPeriod = $now->format('Y-m');

        // Give both demo children verified payment from last month; current month unpaid so demo parent can pay both
        foreach ([$demoChild1, $demoChild2] as $idx => $child) {
            Payment::query()->create([
                'student_id' => $child->id,
                'submitted_by' => $demoParent->id,
                'billing_period' => $previousPeriod,
                'amount' => $defaultFee,
                'payment_method' => 'bank_transfer',
                'reference_number' => 'TRF-DEMO-000'.($idx + 1),
                'proof_path' => $sampleProofPath,
                'proof_original_name' => 'bukti-spp-demo.png',
                'proof_mime_type' => 'image/png',
                'status' => PaymentStatus::Verified,
                'student_notes' => 'Pembayaran SPP bulan lalu untuk '.$child->full_name,
                'verified_by' => $admin->id,
                'verified_at' => $now->copy()->subMonth()->addDays(2),
            ]);
        }

        // 3. Batch-insert 699 remaining Parent accounts (total = 700 parent accounts)
        //    - First 99 of these have 2 children (198 students)
        //    - Remaining 600 have 1 child (600 students)
        //    Total students = 2 (demo) + 198 + 600 = 800 students!
        $classes = [
            'X-IPA-1', 'X-IPA-2', 'X-IPA-3', 'X-IPS-1', 'X-IPS-2', 'X-IPS-3',
            'XI-IPA-1', 'XI-IPA-2', 'XI-IPA-3', 'XI-IPS-1', 'XI-IPS-2', 'XI-IPS-3',
            'XII-IPA-1', 'XII-IPA-2', 'XII-IPA-3', 'XII-IPS-1', 'XII-IPS-2', 'XII-IPS-3',
        ];
        $methods = ['bank_transfer', 'e_wallet', 'cash'];

        $parentRows = [];
        for ($p = 2; $p <= 700; $p++) {
            $padded = str_pad((string) $p, 4, '0', STR_PAD_LEFT);
            $parentRows[] = [
                'name' => "Wali Murid Bina Harapan {$padded}",
                'email' => "orangtua{$padded}@binaharapan.sch.id",
                'email_verified_at' => $now,
                'password' => $passwordHash,
                'role' => UserRole::Parent->value,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        foreach (array_chunk($parentRows, 200) as $chunk) {
            DB::table('users')->insert($chunk);
        }

        $parentIds = DB::table('users')
            ->where('role', UserRole::Parent->value)
            ->where('id', '!=', $demoParent->id)
            ->orderBy('id')
            ->pluck('id')
            ->all();

        $studentRows = [];
        $studentSeq = 3; // 1 & 2 are demo children

        foreach ($parentIds as $parentPos => $parentId) {
            $childrenCount = $parentPos < 99 ? 2 : 1;

            for ($c = 0; $c < $childrenCount; $c++) {
                $padded = str_pad((string) $studentSeq, 4, '0', STR_PAD_LEFT);
                $studentRows[] = [
                    'parent_id' => $parentId,
                    'full_name' => "Siswa Bina Harapan {$padded}",
                    'nis' => "2026{$padded}",
                    'class_name' => $classes[($studentSeq - 3) % count($classes)],
                    'academic_year' => '2026/2027',
                    'monthly_fee' => $defaultFee,
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
                $studentSeq++;
            }
        }

        foreach (array_chunk($studentRows, 200) as $chunk) {
            DB::table('students')->insert($chunk);
        }

        // 4. Generate realistic payment distribution across the 798 non-demo students for current period:
        //    - 450 Verified
        //    - 150 Pending
        //    -  50 Rejected
        //    - 150 Unpaid (148 other + 2 demo children)
        $otherStudents = DB::table('students')
            ->whereNotIn('id', [$demoChild1->id, $demoChild2->id])
            ->orderBy('id')
            ->get(['id', 'parent_id']);

        $paymentRows = [];
        foreach ($otherStudents as $pos => $student) {
            if ($pos < 450) {
                $createdAt = $now->copy()->subDays(($pos % 10) + 1);
                $paymentRows[] = [
                    'student_id' => $student->id,
                    'submitted_by' => $student->parent_id,
                    'billing_period' => $currentPeriod,
                    'amount' => $defaultFee,
                    'payment_method' => $methods[$pos % count($methods)],
                    'reference_number' => 'TRF-VER-'.str_pad((string) ($pos + 1), 5, '0', STR_PAD_LEFT),
                    'proof_path' => $sampleProofPath,
                    'proof_original_name' => 'bukti-transfer.png',
                    'proof_mime_type' => 'image/png',
                    'status' => PaymentStatus::Verified->value,
                    'student_notes' => 'SPP '.$currentPeriod,
                    'rejection_reason' => null,
                    'verified_by' => $admin->id,
                    'verified_at' => $createdAt->copy()->addHours(4),
                    'created_at' => $createdAt,
                    'updated_at' => $createdAt->copy()->addHours(4),
                ];
            } elseif ($pos < 600) {
                $createdAt = $now->copy()->subHours(($pos % 48) + 1);
                $paymentRows[] = [
                    'student_id' => $student->id,
                    'submitted_by' => $student->parent_id,
                    'billing_period' => $currentPeriod,
                    'amount' => $defaultFee,
                    'payment_method' => $methods[$pos % count($methods)],
                    'reference_number' => 'TRF-PND-'.str_pad((string) ($pos + 1), 5, '0', STR_PAD_LEFT),
                    'proof_path' => $sampleProofPath,
                    'proof_original_name' => 'bukti-transfer.png',
                    'proof_mime_type' => 'image/png',
                    'status' => PaymentStatus::Pending->value,
                    'student_notes' => 'Mohon segera diverifikasi',
                    'rejection_reason' => null,
                    'verified_by' => null,
                    'verified_at' => null,
                    'created_at' => $createdAt,
                    'updated_at' => $createdAt,
                ];
            } elseif ($pos < 650) {
                $createdAt = $now->copy()->subDays(($pos % 5) + 1);
                $paymentRows[] = [
                    'student_id' => $student->id,
                    'submitted_by' => $student->parent_id,
                    'billing_period' => $currentPeriod,
                    'amount' => $defaultFee,
                    'payment_method' => $methods[$pos % count($methods)],
                    'reference_number' => 'TRF-REJ-'.str_pad((string) ($pos + 1), 5, '0', STR_PAD_LEFT),
                    'proof_path' => $sampleProofPath,
                    'proof_original_name' => 'bukti-transfer-buram.png',
                    'proof_mime_type' => 'image/png',
                    'status' => PaymentStatus::Rejected->value,
                    'student_notes' => 'SPP '.$currentPeriod,
                    'rejection_reason' => 'Foto bukti transfer buram / nominal tidak terlihat jelas.',
                    'verified_by' => $admin->id,
                    'verified_at' => $createdAt->copy()->addHours(2),
                    'created_at' => $createdAt,
                    'updated_at' => $createdAt->copy()->addHours(2),
                ];
            }
        }

        foreach (array_chunk($paymentRows, 200) as $chunk) {
            DB::table('payments')->insert($chunk);
        }
    }
}
