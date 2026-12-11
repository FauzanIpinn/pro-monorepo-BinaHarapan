"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { roleHomePath } from "@/lib/format";
import type { AuthUser } from "@/lib/types";

interface LoginResponse {
  message: string;
  user: AuthUser;
}

const SHOW_DEMO_ACCOUNTS =
  process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";

const DEMO_ACCOUNTS = [
  { label: "Orang Tua", email: "orangtua@binaharapan.sch.id", password: "password" },
  { label: "Admin", email: "admin@binaharapan.sch.id", password: "password" },
  { label: "Bendahara", email: "bendahara@binaharapan.sch.id", password: "password" },
] as const;

export function LoginForm({
  expired = false,
  nextPath,
}: {
  expired?: boolean;
  nextPath?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await apiFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          password,
          device_name: "nextjs-web",
        }),
      });

      const defaultDest = roleHomePath(result.user.role);
      const target =
        nextPath && nextPath.startsWith(defaultDest) ? nextPath : defaultDest;

      router.replace(target);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Terjadi kesalahan saat memproses login. Silakan coba lagi.");
      }
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string, demoPassword: string) {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
      <h2 className="text-xl font-semibold tracking-tight text-foreground">
        Masuk ke Portal SPP
      </h2>
      <p className="mt-1.5 text-sm text-foreground-muted">
        Gunakan akun Orang Tua / Wali, Admin, atau Bendahara Yayasan Bina Harapan.
      </p>

      <div className="mt-5 space-y-3">
        {expired && !error && (
          <AlertBanner
            variant="warning"
            message="Sesi login Anda telah berakhir. Silakan masuk kembali."
          />
        )}
        {error && (
          <AlertBanner
            variant="error"
            message={error}
            onDismiss={() => setError(null)}
          />
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-sm font-medium text-foreground"
          >
            Email
          </label>
          <div className="relative mt-1.5">
            <Mail
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-foreground-muted"
              aria-hidden="true"
            />
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nama@binaharapan.sch.id"
              className="h-11 w-full rounded-xl border border-border bg-surface pr-3.5 pl-10 text-sm text-foreground placeholder:text-foreground-muted/70 transition-colors focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="block text-sm font-medium text-foreground"
          >
            Password
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-foreground-muted"
              aria-hidden="true"
            />
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Masukkan password"
              className="h-11 w-full rounded-xl border border-border bg-surface pr-11 pl-10 text-sm text-foreground placeholder:text-foreground-muted/70 transition-colors focus:border-brand focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-foreground-muted transition-colors hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-65"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Memproses...</span>
            </>
          ) : (
            <span>Masuk</span>
          )}
        </button>
      </form>

      {SHOW_DEMO_ACCOUNTS && (
        <div className="mt-6 border-t border-border pt-5">
          <p className="text-xs font-medium text-foreground-muted">
            Isi cepat akun demo (khusus environment development):
          </p>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => fillDemo(account.email, account.password)}
                className="rounded-lg border border-border bg-surface-subtle px-2.5 py-2 text-xs font-medium text-foreground transition-colors hover:border-brand-border hover:bg-brand-soft hover:text-brand"
              >
                {account.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
