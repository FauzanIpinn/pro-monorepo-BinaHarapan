<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRole
{
    /**
     * Restrict access to authenticated users matching one of the given roles.
     *
     * @param  Closure(Request): Response  $next
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'message' => 'Unauthenticated.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $userRole = $user->role?->value ?? (string) $user->role;

        if (! in_array($userRole, $roles, true)) {
            return response()->json([
                'message' => 'Anda tidak memiliki izin untuk mengakses resource ini.',
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}
