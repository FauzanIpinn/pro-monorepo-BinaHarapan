<?php

namespace App\Http\Controllers\Api;

use App\Enums\PaymentStatus;
use App\Exceptions\DuplicatePaymentException;
use App\Exceptions\PaymentStateTransitionException;
use App\Http\Controllers\Controller;
use App\Http\Requests\PaymentFilterRequest;
use App\Http\Requests\StorePaymentRequest;
use App\Http\Resources\PaymentResource;
use App\Http\Resources\StudentResource;
use App\Models\Payment;
use App\Models\Student;
use App\Services\PaymentService;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\Response;

class ParentPaymentController extends Controller
{
    public function children(Request $request): AnonymousResourceCollection
    {
        $children = $request->user()
            ->children()
            ->orderBy('full_name')
            ->get();

        return StudentResource::collection($children);
    }

    public function index(PaymentFilterRequest $request): AnonymousResourceCollection|JsonResponse
    {
        $parent = $request->user();
        $childIds = $parent->children()->pluck('id')->all();

        $filters = $request->validated();

        if (! empty($filters['student_id']) && ! in_array((int) $filters['student_id'], $childIds, true)) {
            return response()->json([
                'message' => 'Anda tidak memiliki izin mengakses riwayat pembayaran siswa tersebut.',
            ], Response::HTTP_FORBIDDEN);
        }

        $perPage = (int) ($filters['per_page'] ?? 15);

        $payments = Payment::query()
            ->with(['student.parent', 'submitter', 'verifier'])
            ->whereIn('payments.student_id', $childIds)
            ->filter($filters)
            ->paginate($perPage);

        return PaymentResource::collection($payments);
    }

    public function periodStatus(Request $request): JsonResponse
    {
        $validated = $request->validate([
            // Uniform 403 for nonexistent or unowned student_id (prevents ID enumeration)
            'student_id' => ['nullable', 'integer', 'min:1'],
            'billing_period' => ['nullable', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
        ]);

        $parent = $request->user();

        if (! empty($validated['student_id'])) {
            $student = Student::query()
                ->whereKey((int) $validated['student_id'])
                ->where('parent_id', $parent->id)
                ->first();

            if (! $student) {
                return response()->json([
                    'message' => 'Anda tidak memiliki izin melihat status SPP siswa tersebut.',
                ], Response::HTTP_FORBIDDEN);
            }
        } else {
            $student = $parent->children()->orderBy('full_name')->first();

            if (! $student) {
                return response()->json([
                    'message' => 'Belum ada data siswa yang terhubung dengan akun Orang Tua ini.',
                ], Response::HTTP_NOT_FOUND);
            }
        }

        $tz = (string) config('spp.timezone', 'Asia/Jakarta');
        $billingPeriod = $validated['billing_period'] ?? CarbonImmutable::now($tz)->format('Y-m');

        $activePayment = Payment::query()
            ->with(['student.parent', 'submitter', 'verifier'])
            ->where('student_id', $student->id)
            ->where('billing_period', $billingPeriod)
            ->whereIn('status', [PaymentStatus::Pending->value, PaymentStatus::Verified->value])
            ->first();

        $latestRejected = Payment::query()
            ->with(['student.parent', 'submitter', 'verifier'])
            ->where('student_id', $student->id)
            ->where('billing_period', $billingPeriod)
            ->where('status', PaymentStatus::Rejected->value)
            ->latest('id')
            ->first();

        return response()->json([
            'student' => new StudentResource($student),
            'billing_period' => $billingPeriod,
            'monthly_fee' => $student->monthly_fee,
            'can_pay' => $student->is_active && $activePayment === null,
            'active_payment' => $activePayment ? new PaymentResource($activePayment) : null,
            'latest_rejected_payment' => $latestRejected ? new PaymentResource($latestRejected) : null,
        ]);
    }

    public function store(StorePaymentRequest $request, PaymentService $paymentService): JsonResponse
    {
        $parent = $request->user();
        $student = Student::query()
            ->whereKey((int) $request->validated('student_id'))
            ->where('parent_id', $parent->id)
            ->first();

        if (! $student) {
            return response()->json([
                'message' => 'Anda hanya dapat mengajukan pembayaran SPP untuk anak yang terdaftar pada akun Anda.',
            ], Response::HTTP_FORBIDDEN);
        }

        try {
            $payment = $paymentService->submit(
                student: $student,
                submitter: $parent,
                data: $request->validated(),
                proof: $request->file('proof'),
            );
        } catch (DuplicatePaymentException|PaymentStateTransitionException $e) {
            return response()->json([
                'message' => $e->getMessage(),
            ], Response::HTTP_CONFLICT);
        }

        return response()->json([
            'message' => "Pengajuan pembayaran SPP untuk {$student->full_name} berhasil dikirim dan menunggu verifikasi admin.",
            'data' => new PaymentResource($payment),
        ], Response::HTTP_CREATED);
    }
}
