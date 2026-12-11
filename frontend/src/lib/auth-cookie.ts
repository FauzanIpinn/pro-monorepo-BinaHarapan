import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { UserRole } from "./types";

export const AUTH_TOKEN_COOKIE = "bh_token";
export const AUTH_ROLE_COOKIE = "bh_role";

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function getLaravelApiUrl(): string {
  const raw = process.env.LARAVEL_API_URL || "http://127.0.0.1:8000";
  return raw.replace(/\/+$/, "");
}

export function setAuthCookies(
  response: NextResponse,
  token: string,
  role: UserRole,
): void {
  const baseOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  };

  response.cookies.set(AUTH_TOKEN_COOKIE, token, baseOptions);
  response.cookies.set(AUTH_ROLE_COOKIE, role, baseOptions);
}

export function clearAuthCookies(response: NextResponse): void {
  const clearOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  };

  response.cookies.set(AUTH_TOKEN_COOKIE, "", clearOptions);
  response.cookies.set(AUTH_ROLE_COOKIE, "", clearOptions);
}

export async function readAuthCookies(): Promise<{
  token: string | null;
  role: UserRole | null;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_TOKEN_COOKIE)?.value || null;
  const rawRole = cookieStore.get(AUTH_ROLE_COOKIE)?.value || null;

  const role: UserRole | null =
    rawRole === "parent" || rawRole === "admin" || rawRole === "treasurer"
      ? rawRole
      : null;

  return { token, role };
}
