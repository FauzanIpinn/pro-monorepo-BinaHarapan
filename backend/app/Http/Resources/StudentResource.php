<?php

namespace App\Http\Resources;

use App\Models\Student;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Student
 */
class StudentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'parent_id' => $this->parent_id,
            'full_name' => $this->full_name,
            'nis' => $this->nis,
            'class_name' => $this->class_name,
            'academic_year' => $this->academic_year,
            'monthly_fee' => $this->monthly_fee,
            'is_active' => $this->is_active,
            'parent' => $this->whenLoaded('parent', fn () => $this->parent ? [
                'id' => $this->parent->id,
                'name' => $this->parent->name,
                'email' => $this->parent->email,
            ] : null),
        ];
    }
}
