import { NextResponse } from "next/server";
import {
  clearAuthCookies,
  getLaravelApiUrl,
  readAuthCookies,
  setAuthCookies,
} from "@/lib/auth-cookie";
import type { AuthUser } from "@/lib/types";

export async function GET(): Promise<NextResponse> {
  const { token } = await readAuthCookies();

  if (!token) {
    return NextResponse.json({ message: "Unauthenticated." }, { status: 401 });
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${getLaravelApiUrl()}/api/auth/me`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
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

  const data = (await upstream.json().catch(() => ({}))) as {
    user?: AuthUser;
    message?: string;
  };

  if (upstream.status === 401) {
    const response = NextResponse.json(
      { message: data.message || "Sesi Anda telah berakhir. Silakan login kembali." },
      { status: 401 },
    );
    clearAuthCookies(response);
    return response;
  }

  if (!upstream.ok || !data.user) {
    return NextResponse.json(data, { status: upstream.status });
  }

  const response = NextResponse.json({ user: data.user });
  setAuthCookies(response, token, data.user.role);
  return response;
}
