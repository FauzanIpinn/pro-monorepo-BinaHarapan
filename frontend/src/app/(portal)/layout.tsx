import { redirect } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { PortalShell } from "@/components/layout/PortalShell";
import { getLaravelApiUrl, readAuthCookies } from "@/lib/auth-cookie";
import type { AuthUser } from "@/lib/types";

async function fetchSessionUser(token: string): Promise<{
  user: AuthUser | null;
  unreachable: boolean;
}> {
  try {
    const response = await fetch(`${getLaravelApiUrl()}/api/auth/me`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    if (response.status === 401) {
      return { user: null, unreachable: false };
    }

    if (!response.ok) {
      return { user: null, unreachable: true };
    }

    const payload = (await response.json()) as { user?: AuthUser };
    return { user: payload.user ?? null, unreachable: false };
  } catch {
    return { user: null, unreachable: true };
  }
}

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { token } = await readAuthCookies();

  if (!token) {
    redirect("/login");
  }

  const { user, unreachable } = await fetchSessionUser(token);

  if (unreachable) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xs">
          <div className="flex items-center gap-3 text-rose-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <h1 className="text-base font-semibold text-foreground">
              Backend Laravel Tidak Terjangkau
            </h1>
          </div>
          <p className="mt-2 text-sm leading-6 text-foreground-muted">
            Portal tidak dapat memverifikasi sesi ke server API Laravel di{" "}
            <code className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-foreground">
              {getLaravelApiUrl()}
            </code>
            . Pastikan perintah{" "}
            <code className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-foreground">
              php artisan serve
            </code>{" "}
            sedang berjalan, lalu muat ulang halaman.
          </p>
          <a
            href=""
            className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-xl bg-brand px-4 text-sm font-medium text-white transition-colors hover:bg-brand-hover"
          >
            Muat Ulang Halaman
          </a>
        </div>
      </div>
    );
  }

  if (!user) {
    redirect("/api/auth/clear-session?expired=1");
  }

  return <PortalShell user={user}>{children}</PortalShell>;
}
