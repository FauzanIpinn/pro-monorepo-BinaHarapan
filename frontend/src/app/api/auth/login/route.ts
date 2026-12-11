import { NextResponse } from "next/server";
import { setAuthCookies } from "@/lib/auth-cookie";
import { laravelHttp } from "@/lib/laravel-http";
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
    "Content-Type": "application/json",
  };
  if (forwardedFor) {
    upstreamHeaders["X-Forwarded-For"] = forwardedFor;
  }

  let upstream;
  try {
    upstream = await laravelHttp("/api/auth/login", {
      method: "POST",
      headers: upstreamHeaders,
      body: JSON.stringify(body),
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

  const data = upstream.json<
    Partial<LaravelLoginResponse> & {
      message?: string;
      errors?: Record<string, string[]>;
    }
  >();

  if (upstream.status < 200 || upstream.status >= 300 || !data.token || !data.user) {
    return NextResponse.json(data, { status: upstream.status || 401 });
  }

  const response = NextResponse.json({
    message: data.message || "Login berhasil.",
    user: data.user,
  });

  setAuthCookies(response, data.token, data.user.role);
  return response;
}
