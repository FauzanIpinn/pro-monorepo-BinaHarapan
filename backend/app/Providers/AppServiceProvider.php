<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        // Key login rate-limiting by normalized email + client IP so 700+ parents
        // authenticating behind a single Next.js BFF IP never lock each other out.
        RateLimiter::for('login', function (Request $request): Limit {
            $email = strtolower(trim((string) $request->input('email', 'anonymous')));

            return Limit::perMinute(10)->by($email.'|'.$request->ip());
        });
    }
}
