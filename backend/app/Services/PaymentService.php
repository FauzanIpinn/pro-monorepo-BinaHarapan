<?php

namespace App\Services;

use App\Enums\PaymentStatus;
use App\Exceptions\DuplicatePaymentException;
use App\Exceptions\PaymentStateTransitionException;
use App\Models\Payment;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

class PaymentService
{
    /**
     * Submit a new SPP payment for a student by their Parent/Guardian with a private proof file.
     *
     * Guarded at two layers:
     * 1. Explicit pre-check for clear user feedback (pending vs verified).
     * 2. PostgreSQL partial unique index on (student_id, billing_period)
     *    WHERE status IN ('pending', 'verified') to prevent concurrent double-submits.
     *
     * @param  array<string, mixed>  $data
     */
    public function submit(Student $student, User $submitter, array $data, UploadedFile $proof): Payment
    {
        if (! $student->is_active) {
            throw new PaymentStateTransitionException('Status siswa tidak aktif sehingga tidak dapat diajukan pembayaran.');
        }

        $billingPeriod = (string) $data['billing_period'];

        $existingActive = Payment::query()
            ->where('student_id', $student->id)
            ->where('billing_period', $billingPeriod)
            ->whereIn('status', [PaymentStatus::Pending->value, PaymentStatus::Verified->value])
            ->first();

        if ($existingActive) {
            throw new DuplicatePaymentException($this->duplicateMessageFor($existingActive->status, $student->full_name, $billingPeriod));
        }

        /** @var array<string, string> $allowedMimes */
        $allowedMimes = config('spp.allowed_proof_mimes', [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'application/pdf' => 'pdf',
        ]);

        // Always trust server-detected MIME (finfo magic bytes), NEVER client-supplied Content-Type or extension
        $detectedMime = strtolower((string) $proof->getMimeType());
        if (! array_key_exists($detectedMime, $allowedMimes)) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'proof' => ['Tipe file bukti pembayaran tidak valid atau tidak didukung.'],
            ]);
        }

        $safeExtension = $allowedMimes[$detectedMime];
        $safeOriginalName = preg_replace('/[^\w.\- ]+/u', '_', basename($proof->getClientOriginalName())) ?: "bukti.{$safeExtension}";

        $disk = (string) config('spp.proof_disk', 'local');
        $directory = trim((string) config('spp.proof_directory', 'payment-proofs'), '/').'/'.$billingPeriod;
        $filename = Str::uuid()->toString().'.'.$safeExtension;
        $storedPath = $proof->storeAs($directory, $filename, $disk);

        if ($storedPath === false) {
            throw new \RuntimeException('Gagal menyimpan file bukti pembayaran.');
        }

        try {
            $payment = DB::transaction(function () use ($student, $submitter, $data, $billingPeriod, $storedPath, $safeOriginalName, $detectedMime): Payment {
                return Payment::query()->create([
                    'student_id' => $student->id,
                    'submitted_by' => $submitter->id,
                    'billing_period' => $billingPeriod,
                    // Server-side source of truth: prevents client-side fee tampering
                    'amount' => $student->monthly_fee,
                    'payment_method' => $data['payment_method'] ?? 'bank_transfer',
                    'reference_number' => $data['reference_number'] ?? null,
                    'proof_path' => $storedPath,
                    'proof_original_name' => $safeOriginalName,
                    'proof_mime_type' => $detectedMime,
                    'status' => PaymentStatus::Pending,
                    'student_notes' => $data['student_notes'] ?? null,
                ]);
            });
        } catch (QueryException $e) {
            Storage::disk($disk)->delete($storedPath);

            if ($this->isUniqueConstraintViolation($e)) {
                throw new DuplicatePaymentException(
                    "Pembayaran SPP {$student->full_name} untuk periode {$billingPeriod} sudah terdaftar atau sedang menunggu verifikasi."
                );
            }

            throw $e;
        } catch (Throwable $e) {
            Storage::disk($disk)->delete($storedPath);
            throw $e;
        }

        return $payment->load(['student.parent', 'submitter', 'verifier']);
    }

    /**
     * Atomically verify a pending payment using row-level locking.
     */
    public function verify(Payment $payment, User $admin): Payment
    {
        return DB::transaction(function () use ($payment, $admin): Payment {
            $locked = Payment::query()
                ->whereKey($payment->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $locked->isPending()) {
                throw new PaymentStateTransitionException(
                    "Pembayaran #{$locked->id} tidak dapat diverifikasi karena status saat ini adalah '{$locked->status->value}'."
                );
            }

            $locked->update([
                'status' => PaymentStatus::Verified,
                'rejection_reason' => null,
                'verified_by' => $admin->id,
                'verified_at' => now(),
            ]);

            return $locked->fresh(['student.parent', 'submitter', 'verifier']);
        });
    }

    /**
     * Atomically reject a pending payment with a required reason.
     * Rejected records stay in the database for audit history while freeing the partial unique constraint.
     */
    public function reject(Payment $payment, User $admin, string $reason): Payment
    {
        return DB::transaction(function () use ($payment, $admin, $reason): Payment {
            $locked = Payment::query()
                ->whereKey($payment->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $locked->isPending()) {
                throw new PaymentStateTransitionException(
                    "Pembayaran #{$locked->id} tidak dapat ditolak karena status saat ini adalah '{$locked->status->value}'."
                );
            }

            $locked->update([
                'status' => PaymentStatus::Rejected,
                'rejection_reason' => $reason,
                'verified_by' => $admin->id,
                'verified_at' => now(),
            ]);

            return $locked->fresh(['student.parent', 'submitter', 'verifier']);
        });
    }

    /**
     * Compute aggregate SPP summary for Treasurer reporting across active students.
     *
     * @return array<string, int|float|string|null>
     */
    public function summarize(string $billingPeriod, ?string $className = null): array
    {
        $studentQuery = Student::query()->where('is_active', true);

        if ($className !== null && $className !== '') {
            $studentQuery->where('class_name', $className);
        }

        $totalStudents = (int) (clone $studentQuery)->count();
        $expectedTotalAmount = (int) (clone $studentQuery)->sum('monthly_fee');

        $paymentBaseQuery = Payment::query()
            ->where('payments.billing_period', $billingPeriod)
            ->whereHas('student', function ($query) use ($className): void {
                $query->where('is_active', true);
                if ($className !== null && $className !== '') {
                    $query->where('class_name', $className);
                }
            });

        $aggregates = (clone $paymentBaseQuery)
            ->selectRaw('status, COUNT(*) as total_count, COALESCE(SUM(amount), 0) as total_amount')
            ->groupBy('status')
            ->get()
            ->keyBy(fn ($row) => $row->status instanceof PaymentStatus ? $row->status->value : (string) $row->status);

        $verifiedCount = (int) ($aggregates->get(PaymentStatus::Verified->value)?->total_count ?? 0);
        $pendingCount = (int) ($aggregates->get(PaymentStatus::Pending->value)?->total_count ?? 0);
        $rejectedCount = (int) ($aggregates->get(PaymentStatus::Rejected->value)?->total_count ?? 0);

        $totalVerifiedAmount = (int) ($aggregates->get(PaymentStatus::Verified->value)?->total_amount ?? 0);
        $totalPendingAmount = (int) ($aggregates->get(PaymentStatus::Pending->value)?->total_amount ?? 0);

        $activePaidStudents = $verifiedCount + $pendingCount;
        $unpaidCount = max(0, $totalStudents - $activePaidStudents);

        $collectionRate = $totalStudents > 0
            ? round(($verifiedCount / $totalStudents) * 100, 2)
            : 0.0;

        return [
            'billing_period' => $billingPeriod,
            'class_name' => $className ?: null,
            'total_students' => $totalStudents,
            'verified_count' => $verifiedCount,
            'pending_count' => $pendingCount,
            'rejected_count' => $rejectedCount,
            'unpaid_count' => $unpaidCount,
            'total_verified_amount' => $totalVerifiedAmount,
            'total_pending_amount' => $totalPendingAmount,
            'expected_total_amount' => $expectedTotalAmount,
            'collection_rate_percent' => $collectionRate,
        ];
    }

    private function duplicateMessageFor(PaymentStatus $status, string $studentName, string $billingPeriod): string
    {
        if ($status === PaymentStatus::Verified) {
            return "SPP {$studentName} untuk periode {$billingPeriod} sudah lunas (terverifikasi) dan tidak dapat dibayar lebih dari satu kali.";
        }

        return "Pembayaran SPP {$studentName} untuk periode {$billingPeriod} sudah diajukan dan sedang menunggu verifikasi admin.";
    }

    private function isUniqueConstraintViolation(QueryException $e): bool
    {
        $sqlState = (string) ($e->errorInfo[0] ?? $e->getCode());

        if ($sqlState === '23505') {
            return true;
        }

        return $sqlState === '23000'
            && str_contains(strtolower($e->getMessage()), 'unique');
    }
}
