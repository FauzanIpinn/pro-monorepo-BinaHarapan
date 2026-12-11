import { NextResponse } from "next/server";
import {
  clearAuthCookies,
  getLaravelApiUrl,
  readAuthCookies,
} from "@/lib/auth-cookie";

export async function POST(): Promise<NextResponse> {
  const { token } = await readAuthCookies();

  if (token) {
    try {
      await fetch(`${getLaravelApiUrl()}/api/auth/logout`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });
    } catch {
      // Best-effort upstream revoke; local session cookies are still cleared below
    }
  }

  const response = NextResponse.json({ message: "Logout berhasil." });
  clearAuthCookies(response);
  return response;
}
