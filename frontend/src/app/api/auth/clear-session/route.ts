import { type NextRequest, NextResponse } from "next/server";
import { clearAuthCookies } from "@/lib/auth-cookie";

export function GET(request: NextRequest): NextResponse {
  const expired = request.nextUrl.searchParams.get("expired") === "1";
  const target = new URL(expired ? "/login?expired=1" : "/login", request.url);
  const response = NextResponse.redirect(target);
  clearAuthCookies(response);
  return response;
}
