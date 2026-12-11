<?php

use App\Http\Controllers\Api\AdminPaymentController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ParentPaymentController;
use App\Http\Controllers\Api\PaymentProofController;
use App\Http\Controllers\Api\TreasurerPaymentController;
use Illuminate\Support\Facades\Route;

// Public authentication endpoint
Route::prefix('auth')->group(function (): void {
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
});

// Protected API endpoints
Route::middleware('auth:sanctum')->group(function (): void {
    Route::prefix('auth')->group(function (): void {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
    });

    // Protected proof file streaming/download (enforced by PaymentPolicy::view)
    Route::get('/payments/{payment}/proof', [PaymentProofController::class, 'show']);

    // Parent / Guardian endpoints (1 Parent -> 1 or many Students)
    Route::middleware('role:parent')->prefix('parent')->group(function (): void {
        Route::get('/children', [ParentPaymentController::class, 'children']);
        Route::get('/payments', [ParentPaymentController::class, 'index']);
        Route::get('/payments/status', [ParentPaymentController::class, 'periodStatus']);
        Route::post('/payments', [ParentPaymentController::class, 'store']);
    });

    // Admin endpoints (verification authority)
    Route::middleware('role:admin')->prefix('admin')->group(function (): void {
        Route::get('/payments', [AdminPaymentController::class, 'index']);
        Route::get('/payments/{payment}', [AdminPaymentController::class, 'show']);
        Route::patch('/payments/{payment}/verify', [AdminPaymentController::class, 'verify']);
        Route::patch('/payments/{payment}/reject', [AdminPaymentController::class, 'reject']);
    });

    // Treasurer / Sub-Admin endpoints (read-only monitoring & filtering; Admin may also view)
    Route::middleware('role:treasurer,admin')->prefix('treasurer')->group(function (): void {
        Route::get('/payments', [TreasurerPaymentController::class, 'index']);
        Route::get('/payments/{payment}', [TreasurerPaymentController::class, 'show']);
        Route::get('/summary', [TreasurerPaymentController::class, 'summary']);
        Route::get('/classes', [TreasurerPaymentController::class, 'classes']);
        Route::get('/unpaid-students', [TreasurerPaymentController::class, 'unpaidStudents']);
    });
});
