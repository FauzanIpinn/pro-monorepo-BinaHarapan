<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PaymentFilterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'status' => ['nullable', 'string', 'in:pending,verified,rejected'],
            'billing_period' => ['nullable', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'class_name' => ['nullable', 'string', 'max:50'],
            'payment_method' => ['nullable', 'string', 'in:bank_transfer,e_wallet,cash'],
            'student_id' => ['nullable', 'integer', 'min:1'],
            'search' => ['nullable', 'string', 'max:100'],
            'date_field' => ['nullable', 'string', 'in:created_at,verified_at'],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => array_filter([
                'nullable',
                'date_format:Y-m-d',
                $this->filled('date_from') ? 'after_or_equal:date_from' : null,
            ]),
            'sort_by' => ['nullable', 'string', 'in:created_at,verified_at,amount,billing_period,status'],
            'sort_dir' => ['nullable', 'string', 'in:asc,desc'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }
}
