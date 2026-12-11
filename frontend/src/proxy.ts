import { type NextRequest, NextResponse } from "next/server";
import {
  AUTH_ROLE_COOKIE,
  AUTH_TOKEN_COOKIE,
  clearAuthCookies,
} from "@/lib/auth-cookie";
import { roleHomePath } from "@/lib/format";
import type { UserRole } from "@/lib/types";

function parseRole(raw: string | undefined): UserRole | null {
  if (raw === "parent" || raw === "admin" || raw === "treasurer") {
    return raw;
  }
  return null;
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname, searchParams } = request.nextUrl;
  const token = request.cookies.get(AUTH_TOKEN_COOKIE)?.value;
  const role = parseRole(request.cookies.get(AUTH_ROLE_COOKIE)?.value);
  const isAuthenticated = Boolean(token && role);

  if (pathname === "/") {
    const destination = isAuthenticated && role ? roleHomePath(role) : "/login";
    return NextResponse.redirect(new URL(destination, request.url));
  }

  if (pathname === "/login") {
    // If redirected due to expired/revoked Sanctum token, clear stale cookies instead of looping back
    if (searchParams.get("expired") === "1") {
      const response = NextResponse.next();
      if (token || role) {
        clearAuthCookies(response);
      }
      return response;
    }

    if (isAuthenticated && role) {
      return NextResponse.redirect(new URL(roleHomePath(role), request.url));
    }
    return NextResponse.next();
  }

  const portalRules: Array<{ prefix: string; allowed: UserRole[] }> = [
    { prefix: "/parent", allowed: ["parent"] },
    { prefix: "/admin", allowed: ["admin"] },
    { prefix: "/treasurer", allowed: ["treasurer", "admin"] },
  ];

  const matchedRule = portalRules.find(
    (rule) => pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`),
  );

  if (matchedRule) {
    if (!isAuthenticated || !role) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    if (!matchedRule.allowed.includes(role)) {
      return NextResponse.redirect(new URL(roleHomePath(role), request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/parent/:path*", "/admin/:path*", "/treasurer/:path*"],
};
