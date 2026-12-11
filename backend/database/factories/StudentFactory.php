<?php

namespace Database\Factories;

use App\Models\Student;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Student>
 */
class StudentFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $classes = [
            'X-IPA-1', 'X-IPA-2', 'X-IPS-1', 'X-IPS-2',
            'XI-IPA-1', 'XI-IPA-2', 'XI-IPS-1', 'XI-IPS-2',
            'XII-IPA-1', 'XII-IPA-2', 'XII-IPS-1', 'XII-IPS-2',
        ];

        return [
            'parent_id' => User::factory()->parent(),
            'full_name' => fake()->name(),
            'nis' => fake()->unique()->numerify('2026####'),
            'class_name' => fake()->randomElement($classes),
            'academic_year' => '2026/2027',
            'monthly_fee' => config('spp.default_monthly_fee', 350000),
            'is_active' => true,
        ];
    }
}
