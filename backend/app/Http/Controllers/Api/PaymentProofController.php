<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

class PaymentProofController extends Controller
{
    public function show(Payment $payment, Request $request): Response
    {
        Gate::authorize('view', $payment);

        $disk = (string) config('spp.proof_disk', 'local');

        if (! Storage::disk($disk)->exists($payment->proof_path)) {
            return response()->json([
                'message' => 'File bukti pembayaran tidak ditemukan di server.',
            ], Response::HTTP_NOT_FOUND);
        }

        /** @var array<string, string> $allowedMimes */
        $allowedMimes = config('spp.allowed_proof_mimes', [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'application/pdf' => 'pdf',
        ]);

        // Re-verify MIME against strict whitelist (never trust arbitrary stored MIME values)
        $detectedMime = strtolower((string) (Storage::disk($disk)->mimeType($payment->proof_path) ?: $payment->proof_mime_type));
        $isAllowedInline = array_key_exists($detectedMime, $allowedMimes);
        $safeContentType = $isAllowedInline ? $detectedMime : 'application/octet-stream';
        $safeFilename = preg_replace('/[^\w.\- ]+/u', '_', basename($payment->proof_original_name)) ?: 'bukti-pembayaran';

        $headers = [
            'Content-Type' => $safeContentType,
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; sandbox",
            'Cache-Control' => 'private, no-store',
        ];

        if ($request->boolean('download') || ! $isAllowedInline) {
            return Storage::disk($disk)->download(
                $payment->proof_path,
                $safeFilename,
                $headers
            );
        }

        return Storage::disk($disk)->response(
            $payment->proof_path,
            $safeFilename,
            $headers
        );
    }
}
