"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ClipboardCheck,
  GraduationCap,
  LineChart,
  LogOut,
  ReceiptText,
} from "lucide-react";
import type { AuthUser, UserRole } from "@/lib/types";
import { PortalUserProvider } from "./PortalUserContext";

interface NavItem {
  href: string;
  label: string;
  Icon: typeof ReceiptText;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/parent",
    label: "Pembayaran SPP",
    Icon: ReceiptText,
    roles: ["parent"],
  },
  {
    href: "/admin",
    label: "Verifikasi Admin",
    Icon: ClipboardCheck,
    roles: ["admin"],
  },
  {
    href: "/treasurer",
    label: "Monitoring & Riwayat",
    Icon: LineChart,
    roles: ["treasurer", "admin"],
  },
];

export function PortalShell({
  user,
  children,
}: {
  user: AuthUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <PortalUserProvider user={user}>
      <div className="flex min-h-screen flex-col bg-background">
        <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-sm">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-6">
              <Link
                href={visibleNav[0]?.href ?? "/"}
                className="flex items-center gap-2.5"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white shadow-xs">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="leading-tight">
                  <span className="block text-sm font-semibold tracking-tight text-foreground">
                    Yayasan Bina Harapan
                  </span>
                  <span className="block text-xs text-foreground-muted">
                    Portal SPP Terpadu
                  </span>
                </div>
              </Link>

              <nav aria-label="Menu utama" className="hidden items-center gap-1 md:flex">
                {visibleNav.map(({ href, label, Icon }) => {
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <Link
                      key={href}
                      href={href}
                      className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        active
                          ? "bg-brand-soft text-brand"
                          : "text-foreground-muted hover:bg-surface-subtle hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <p className="text-sm font-medium leading-tight text-foreground">
                  {user.name}
                </p>
                <p className="mt-0.5 text-xs text-foreground-muted">
                  {user.role === "parent" && user.children
                    ? `Orang Tua / Wali · ${user.children.length} anak terdaftar`
                    : user.role_label}
                </p>
              </div>

              <span className="inline-flex items-center rounded-full border border-brand-border bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand sm:hidden">
                {user.role_label}
              </span>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
              </button>
            </div>
          </div>

          {visibleNav.length > 1 && (
            <nav
              aria-label="Menu mobile"
              className="flex items-center gap-1 border-t border-border px-4 py-2 md:hidden"
            >
              {visibleNav.map(({ href, label, Icon }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? "bg-brand-soft text-brand"
                        : "text-foreground-muted hover:bg-surface-subtle hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>

        <footer className="border-t border-border bg-surface py-4 text-center text-xs text-foreground-muted">
          Yayasan Bina Harapan · Sistem Pembayaran & Verifikasi SPP
        </footer>
      </div>
    </PortalUserProvider>
  );
}
