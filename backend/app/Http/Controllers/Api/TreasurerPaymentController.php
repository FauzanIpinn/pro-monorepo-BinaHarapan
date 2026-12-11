<?php

namespace App\Http\Controllers\Api;

use App\Enums\PaymentStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\PaymentFilterRequest;
use App\Http\Resources\PaymentResource;
use App\Http\Resources\StudentResource;
use App\Models\Payment;
use App\Models\Student;
use App\Services\PaymentService;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class TreasurerPaymentController extends Controller
{
    public function index(PaymentFilterRequest $request): AnonymousResourceCollection
    {
        $filters = $request->validated();
        $perPage = (int) ($filters['per_page'] ?? 20);

        $payments = Payment::query()
            ->with(['student.parent', 'submitter', 'verifier'])
            ->filter($filters)
            ->paginate($perPage);

        return PaymentResource::collection($payments);
    }

    public function show(Payment $payment): JsonResponse
    {
        $payment->load(['student.parent', 'submitter', 'verifier']);

        return response()->json([
            'data' => new PaymentResource($payment),
        ]);
    }

    public function summary(Request $request, PaymentService $paymentService): JsonResponse
    {
        $validated = $request->validate([
            'billing_period' => ['nullable', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'class_name' => ['nullable', 'string', 'max:50'],
        ]);

        $tz = (string) config('spp.timezone', 'Asia/Jakarta');
        $billingPeriod = $validated['billing_period'] ?? CarbonImmutable::now($tz)->format('Y-m');
        $className = $validated['class_name'] ?? null;

        return response()->json([
            'data' => $paymentService->summarize($billingPeriod, $className),
        ]);
    }

    public function classes(): JsonResponse
    {
        $classes = Student::query()
            ->where('is_active', true)
            ->select('class_name')
            ->distinct()
            ->orderBy('class_name')
            ->pluck('class_name');

        return response()->json([
            'data' => $classes,
        ]);
    }

    /**
     * List active students who have neither a pending nor verified payment for a billing period.
     * Includes whether they have a rejected submission in that period.
     */
    public function unpaidStudents(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'billing_period' => ['nullable', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'class_name' => ['nullable', 'string', 'max:50'],
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $tz = (string) config('spp.timezone', 'Asia/Jakarta');
        $billingPeriod = $validated['billing_period'] ?? CarbonImmutable::now($tz)->format('Y-m');
        $perPage = (int) ($validated['per_page'] ?? 20);

        $query = Student::query()
            ->where('students.is_active', true)
            ->with([
                'parent',
                'payments' => fn ($paymentQuery) => $paymentQuery
                    ->where('billing_period', $billingPeriod)
                    ->where('status', PaymentStatus::Rejected->value)
                    ->latest('id'),
            ])
            ->whereDoesntHave('payments', function (Builder $paymentQuery) use ($billingPeriod): void {
                $paymentQuery
                    ->where('billing_period', $billingPeriod)
                    ->whereIn('status', [PaymentStatus::Pending->value, PaymentStatus::Verified->value]);
            });

        if (! empty($validated['class_name'])) {
            $query->where('students.class_name', $validated['class_name']);
        }

        if (! empty($validated['search'])) {
            $escaped = Payment::escapeLike((string) $validated['search']);
            $term = '%'.$escaped.'%';
            $likeOp = $query->getConnection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';

            $query->where(function (Builder $searchQuery) use ($term, $likeOp): void {
                $searchQuery
                    ->whereRaw("students.full_name {$likeOp} ? ESCAPE '\\'", [$term])
                    ->orWhereRaw("students.nis {$likeOp} ? ESCAPE '\\'", [$term])
                    ->orWhereRaw("students.class_name {$likeOp} ? ESCAPE '\\'", [$term])
                    ->orWhereHas('parent', function (Builder $parentQuery) use ($term, $likeOp): void {
                        $parentQuery
                            ->whereRaw("users.name {$likeOp} ? ESCAPE '\\'", [$term])
                            ->orWhereRaw("users.email {$likeOp} ? ESCAPE '\\'", [$term]);
                    });
            });
        }

        $paginated = $query
            ->orderBy('students.class_name')
            ->orderBy('students.full_name')
            ->paginate($perPage);

        $items = $paginated->getCollection()->map(function (Student $student) use ($request): array {
            $base = (new StudentResource($student))->toArray($request);
            $latestRejected = $student->payments->first();

            $base['latest_rejected_payment'] = $latestRejected ? [
                'id' => $latestRejected->id,
                'rejection_reason' => $latestRejected->rejection_reason,
                'verified_at' => $latestRejected->verified_at?->toIso8601String(),
            ] : null;

            return $base;
        })->values();

        return response()->json([
            'billing_period' => $billingPeriod,
            'data' => $items,
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'from' => $paginated->firstItem(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'to' => $paginated->lastItem(),
                'total' => $paginated->total(),
            ],
        ]);
    }
}
