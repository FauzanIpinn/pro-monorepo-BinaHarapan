import { NextResponse } from "next/server";
import { clearAuthCookies, readAuthCookies } from "@/lib/auth-cookie";
import { laravelHttp } from "@/lib/laravel-http";

export async function POST(): Promise<NextResponse> {
  const { token } = await readAuthCookies();

  if (token) {
    try {
      await laravelHttp("/api/auth/logout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch {
      // Best-effort upstream revoke; local session cookies are still cleared below
    }
  }

  const response = NextResponse.json({ message: "Logout berhasil." });
  clearAuthCookies(response);
  return response;
}
