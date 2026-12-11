<?php

namespace App\Enums;

enum UserRole: string
{
    case Parent = 'parent';
    case Admin = 'admin';
    case Treasurer = 'treasurer';

    public function label(): string
    {
        return match ($this) {
            self::Parent => 'Orang Tua / Wali',
            self::Admin => 'Admin',
            self::Treasurer => 'Bendahara',
        };
    }
}
