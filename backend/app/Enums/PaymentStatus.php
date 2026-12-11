<?php

namespace App\Enums;

enum PaymentStatus: string
{
    case Pending = 'pending';
    case Verified = 'verified';
    case Rejected = 'rejected';

    public function isBlockingNewPayment(): bool
    {
        return in_array($this, [self::Pending, self::Verified], true);
    }

    public function label(): string
    {
        return match ($this) {
            self::Pending => 'Menunggu Verifikasi',
            self::Verified => 'Terverifikasi (Lunas)',
            self::Rejected => 'Ditolak',
        };
    }
}
