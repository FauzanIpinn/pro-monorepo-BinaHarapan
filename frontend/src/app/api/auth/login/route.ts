import { NextResponse } from "next/server";
import { getLaravelApiUrl, setAuthCookies } from "@/lib/auth-cookie";
import type { AuthUser } from "@/lib/types";

interface LaravelLoginResponse {
  message: string;
  token: string;
  token_type: string;
  user: AuthUser;
}

export async function POST(request: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Format payload login tidak valid." },
      { status: 400 },
    );
  }

  const forwardedFor =
    request.headers.get("x-forwarded-for") ||
    request.headers.get("x-real-ip") ||
    "";

  const upstreamHeaders: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (forwardedFor) {
    upstreamHeaders["X-Forwarded-For"] = forwardedFor;
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${getLaravelApiUrl()}/api/auth/login`, {
      method: "POST",
      headers: upstreamHeaders,
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      {
        message:
          "Tidak dapat terhubung ke server backend Laravel. Pastikan `php artisan serve` sedang berjalan.",
      },
      { status: 502 },
    );
  }

  const data = (await upstream.json().catch(() => ({}))) as Partial<LaravelLoginResponse> & {
    message?: string;
    errors?: Record<string, string[]>;
  };

  if (!upstream.ok || !data.token || !data.user) {
    return NextResponse.json(data, { status: upstream.status || 401 });
  }

  // Never expose raw Sanctum Bearer token to browser JS; store it in HttpOnly cookie
  const response = NextResponse.json({
    message: data.message || "Login berhasil.",
    user: data.user,
  });

  setAuthCookies(response, data.token, data.user.role);
  return response;
}
