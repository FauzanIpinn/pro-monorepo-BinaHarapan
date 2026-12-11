<?php

return [
    'default_monthly_fee' => (int) env('SPP_DEFAULT_MONTHLY_FEE', 350000),
    'timezone' => env('SPP_TIMEZONE', 'Asia/Jakarta'),
    'proof_disk' => env('SPP_PROOF_DISK', 'local'),
    'proof_directory' => 'payment-proofs',
    'proof_max_kb' => (int) env('SPP_PROOF_MAX_KB', 2048),
    'allowed_proof_mimes' => [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'application/pdf' => 'pdf',
    ],
    'billing_period_past_months' => (int) env('SPP_PERIOD_PAST_MONTHS', 12),
    'billing_period_future_months' => (int) env('SPP_PERIOD_FUTURE_MONTHS', 12),
];
