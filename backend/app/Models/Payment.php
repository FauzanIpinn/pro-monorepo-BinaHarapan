<?php

namespace App\Models;

use App\Enums\PaymentStatus;
use Carbon\CarbonImmutable;
use Database\Factories\PaymentFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'student_id',
    'submitted_by',
    'billing_period',
    'amount',
    'payment_method',
    'reference_number',
    'proof_path',
    'proof_original_name',
    'proof_mime_type',
    'status',
    'student_notes',
    'rejection_reason',
    'verified_by',
    'verified_at',
])]
class Payment extends Model
{
    /** @use HasFactory<PaymentFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'amount' => 'integer',
            'status' => PaymentStatus::class,
            'verified_at' => 'datetime',
        ];
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function isPending(): bool
    {
        return $this->status === PaymentStatus::Pending;
    }

    public function isVerified(): bool
    {
        return $this->status === PaymentStatus::Verified;
    }

    public function isRejected(): bool
    {
        return $this->status === PaymentStatus::Rejected;
    }

    /**
     * Escape LIKE/ILIKE wildcard metacharacters so literal `%`, `_`, and `\` search cleanly.
     */
    public static function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], trim($value));
    }

    /**
     * Reusable query filter for Treasurer, Admin, and Parent payment listings.
     *
     * @param  array<string, mixed>  $filters
     */
    public function scopeFilter(Builder $query, array $filters): Builder
    {
        if (! empty($filters['status'])) {
            $query->where('payments.status', $filters['status']);
        }

        if (! empty($filters['billing_period'])) {
            $query->where('payments.billing_period', $filters['billing_period']);
        }

        if (! empty($filters['payment_method'])) {
            $query->where('payments.payment_method', $filters['payment_method']);
        }

        if (! empty($filters['student_id'])) {
            $query->where('payments.student_id', (int) $filters['student_id']);
        }

        if (! empty($filters['class_name'])) {
            $query->whereHas('student', function (Builder $studentQuery) use ($filters): void {
                $studentQuery->where('class_name', $filters['class_name']);
            });
        }

        if (! empty($filters['search'])) {
            $escaped = self::escapeLike((string) $filters['search']);
            $term = '%'.$escaped.'%';
            $isPgsql = $query->getConnection()->getDriverName() === 'pgsql';
            $likeOp = $isPgsql ? 'ILIKE' : 'LIKE';

            $query->where(function (Builder $searchQuery) use ($term, $likeOp): void {
                $searchQuery
                    ->whereRaw("payments.reference_number {$likeOp} ? ESCAPE '\\'", [$term])
                    ->orWhereHas('student', function (Builder $studentQuery) use ($term, $likeOp): void {
                        $studentQuery
                            ->whereRaw("students.full_name {$likeOp} ? ESCAPE '\\'", [$term])
                            ->orWhereRaw("students.nis {$likeOp} ? ESCAPE '\\'", [$term])
                            ->orWhereRaw("students.class_name {$likeOp} ? ESCAPE '\\'", [$term])
                            ->orWhereHas('parent', function (Builder $parentQuery) use ($term, $likeOp): void {
                                $parentQuery
                                    ->whereRaw("users.name {$likeOp} ? ESCAPE '\\'", [$term])
                                    ->orWhereRaw("users.email {$likeOp} ? ESCAPE '\\'", [$term]);
                            });
                    });
            });
        }

        // Convert WIB (Asia/Jakarta) local date boundaries to UTC timestamps
        // so queries remain both WIB-accurate and B-tree index-friendly on PostgreSQL.
        $dateColumn = ($filters['date_field'] ?? 'created_at') === 'verified_at'
            ? 'payments.verified_at'
            : 'payments.created_at';
        $businessTz = (string) config('spp.timezone', 'Asia/Jakarta');

        if (! empty($filters['date_from'])) {
            $fromUtc = CarbonImmutable::createFromFormat('!Y-m-d', (string) $filters['date_from'], $businessTz)
                ->startOfDay()
                ->utc();
            $query->where($dateColumn, '>=', $fromUtc);
        }

        if (! empty($filters['date_to'])) {
            $toUtc = CarbonImmutable::createFromFormat('!Y-m-d', (string) $filters['date_to'], $businessTz)
                ->endOfDay()
                ->utc();
            $query->where($dateColumn, '<=', $toUtc);
        }

        $allowedSortColumns = [
            'created_at' => 'payments.created_at',
            'verified_at' => 'payments.verified_at',
            'amount' => 'payments.amount',
            'billing_period' => 'payments.billing_period',
            'status' => 'payments.status',
        ];

        $sortBy = $allowedSortColumns[$filters['sort_by'] ?? 'created_at'] ?? 'payments.created_at';
        $sortDir = strtolower((string) ($filters['sort_dir'] ?? 'desc')) === 'asc' ? 'asc' : 'desc';

        return $query->orderBy($sortBy, $sortDir)->orderByDesc('payments.id');
    }
}
