<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\PaymentStateTransitionException;
use App\Http\Controllers\Controller;
use App\Http\Requests\PaymentFilterRequest;
use App\Http\Requests\RejectPaymentRequest;
use App\Http\Resources\PaymentResource;
use App\Models\Payment;
use App\Services\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\Response;

class AdminPaymentController extends Controller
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

    public function verify(Payment $payment, Request $request, PaymentService $paymentService): JsonResponse
    {
        try {
            $verified = $paymentService->verify($payment, $request->user());
        } catch (PaymentStateTransitionException $e) {
            return response()->json([
                'message' => $e->getMessage(),
            ], Response::HTTP_CONFLICT);
        }

        return response()->json([
            'message' => 'Pembayaran SPP berhasil diverifikasi.',
            'data' => new PaymentResource($verified),
        ]);
    }

    public function reject(Payment $payment, RejectPaymentRequest $request, PaymentService $paymentService): JsonResponse
    {
        try {
            $rejected = $paymentService->reject(
                payment: $payment,
                admin: $request->user(),
                reason: $request->validated('rejection_reason'),
            );
        } catch (PaymentStateTransitionException $e) {
            return response()->json([
                'message' => $e->getMessage(),
            ], Response::HTTP_CONFLICT);
        }

        return response()->json([
            'message' => 'Pembayaran SPP ditolak. Orang tua dapat mengunggah ulang bukti pembayaran.',
            'data' => new PaymentResource($rejected),
        ]);
    }
}
