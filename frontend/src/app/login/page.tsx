import type { Metadata } from "next";
import { CheckCircle2, GraduationCap, ShieldCheck } from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "Masuk",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string; next?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-12">
      <section className="flex flex-col justify-between bg-[#0a291e] px-6 py-10 text-emerald-50 sm:px-12 lg:col-span-5 lg:px-12 lg:py-14">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/30">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">
              Yayasan Bina Harapan
            </p>
            <p className="text-xs text-emerald-200/80">
              Sistem Administrasi SPP
            </p>
          </div>
        </div>

        <div className="my-10 max-w-md lg:my-0">
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Pembayaran SPP tertib, terverifikasi, dan transparan untuk 800 siswa.
          </h1>
          <p className="mt-4 text-sm leading-6 text-emerald-100/80">
            Satu pintu untuk pengajuan bukti pembayaran oleh Orang Tua / Wali
            (mendukung lebih dari 1 anak), verifikasi berlapis oleh Admin, serta
            pemantauan riwayat dan laporan kolektibilitas oleh Bendahara.
          </p>

          <ul className="mt-8 space-y-3.5 text-sm text-emerald-100/90">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>
                Terkunci otomatis 1 kali pembayaran aktif per periode tagihan.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>
                Bukti transfer tersimpan privat dan diverifikasi langsung oleh Admin.
              </span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-emerald-200/65">
          © 2026 Yayasan Bina Harapan
        </p>
      </section>

      <main className="flex items-center justify-center bg-background px-4 py-12 sm:px-8 lg:col-span-7">
        <LoginForm
          expired={params.expired === "1"}
          nextPath={params.next}
        />
      </main>
    </div>
  );
}
