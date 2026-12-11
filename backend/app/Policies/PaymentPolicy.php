<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\Payment;
use App\Models\Student;
use App\Models\User;

class PaymentPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasAnyRole(UserRole::Admin, UserRole::Treasurer);
    }

    public function view(User $user, Payment $payment): bool
    {
        if ($user->hasAnyRole(UserRole::Admin, UserRole::Treasurer)) {
            return true;
        }

        $payment->loadMissing('student');

        return $user->isParent()
            && $payment->student !== null
            && $payment->student->parent_id === $user->id;
    }

    public function createForStudent(User $user, Student $student): bool
    {
        return $user->isParent()
            && $student->parent_id === $user->id
            && $student->is_active;
    }

    public function verify(User $user, Payment $payment): bool
    {
        return $user->isAdmin();
    }

    public function reject(User $user, Payment $payment): bool
    {
        return $user->isAdmin();
    }
}
