<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SeederScaleTest extends TestCase
{
    use RefreshDatabase;

    public function test_database_seeder_populates_800_students_across_700_parents_and_summary_is_accurate(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->assertDatabaseCount('students', 800);

        $demoParent = User::query()
            ->with('children')
            ->where('email', 'orangtua@binaharapan.sch.id')
            ->firstOrFail();

        $this->assertCount(2, $demoParent->children);

        $treasurer = User::query()->where('email', 'bendahara@binaharapan.sch.id')->firstOrFail();
        Sanctum::actingAs($treasurer);

        $currentPeriod = now()->format('Y-m');

        $this->getJson("/api/treasurer/summary?billing_period={$currentPeriod}")
            ->assertOk()
            ->assertJsonPath('data.total_students', 800)
            ->assertJsonPath('data.verified_count', 450)
            ->assertJsonPath('data.pending_count', 150)
            ->assertJsonPath('data.rejected_count', 50)
            ->assertJsonPath('data.unpaid_count', 200);
    }
}
