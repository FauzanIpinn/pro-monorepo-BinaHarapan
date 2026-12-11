<?php

namespace App\Http\Requests;

use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

class StorePaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isParent() ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $maxKb = (int) config('spp.proof_max_kb', 2048);
        $tz = (string) config('spp.timezone', 'Asia/Jakarta');
        $pastMonths = (int) config('spp.billing_period_past_months', 12);
        $futureMonths = (int) config('spp.billing_period_future_months', 12);

        $nowLocal = CarbonImmutable::now($tz)->startOfMonth();
        $minPeriod = $nowLocal->subMonths($pastMonths)->format('Y-m');
        $maxPeriod = $nowLocal->addMonths($futureMonths)->format('Y-m');

        return [
            // Intentionally avoid `exists:students,id` here so nonexistent IDs and
            // other parents' student IDs both produce a uniform 403 Forbidden (no ID enumeration).
            'student_id' => ['required', 'integer', 'min:1'],
            'billing_period' => [
                'required',
                'string',
                'regex:/^\d{4}-(0[1-9]|1[0-2])$/',
                function (string $attribute, mixed $value, Closure $fail) use ($minPeriod, $maxPeriod): void {
                    $period = (string) $value;
                    if ($period < $minPeriod || $period > $maxPeriod) {
                        $fail("Periode tagihan harus berada di antara {$minPeriod} hingga {$maxPeriod}.");
                    }
                },
            ],
            'payment_method' => ['nullable', 'string', 'in:bank_transfer,e_wallet,cash'],
            'reference_number' => ['nullable', 'string', 'max:100'],
            'student_notes' => ['nullable', 'string', 'max:500'],
            'proof' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,pdf', "max:{$maxKb}"],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'student_id.required' => 'Siswa yang dibayarkan SPP-nya wajib dipilih.',
            'billing_period.regex' => 'Format periode tagihan harus YYYY-MM (contoh: 2026-12).',
            'proof.required' => 'Bukti pembayaran wajib diunggah.',
            'proof.mimes' => 'Bukti pembayaran harus berupa file JPG, JPEG, PNG, WEBP, atau PDF.',
        ];
    }
}
