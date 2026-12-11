<?php

namespace Tests\Feature;

use App\Models\Student;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_parent_can_login_fetch_profile_with_children_and_logout(): void
    {
        $parent = User::factory()->parent()->create([
            'name' => 'Hendra Santoso',
        ]);

        Student::factory()->create([
            'parent_id' => $parent->id,
            'full_name' => 'Budi Santoso',
            'nis' => '20269901',
            'class_name' => 'XII-IPA-1',
        ]);

        Student::factory()->create([
            'parent_id' => $parent->id,
            'full_name' => 'Siti Santoso',
            'nis' => '20269902',
            'class_name' => 'X-IPA-2',
        ]);

        $loginResponse = $this->postJson('/api/auth/login', [
            'email' => $parent->email,
            'password' => 'password',
            'device_name' => 'phpunit',
        ]);

        $loginResponse
            ->assertOk()
            ->assertJsonPath('token_type', 'Bearer')
            ->assertJsonPath('user.role', 'parent')
            ->assertJsonCount(2, 'user.children')
            ->assertJsonPath('user.children.0.full_name', 'Budi Santoso');

        $token = $loginResponse->json('token');

        $this->withToken($token)
            ->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('user.email', $parent->email)
            ->assertJsonCount(2, 'user.children');

        $this->withToken($token)
            ->postJson('/api/auth/logout')
            ->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_login_fails_with_wrong_password(): void
    {
        $user = User::factory()->admin()->create();

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'wrong-password',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);
    }
}
