import { Info } from "lucide-react";
import { formatBillingPeriod, formatRupiah } from "@/lib/format";
import type { TreasurerSummary } from "@/lib/types";

interface SummaryStripProps {
  summary: TreasurerSummary | null;
  loading: boolean;
  isAllPeriodsTable?: boolean;
  onViewUnpaid?: () => void;
}

export function SummaryStrip({
  summary,
  loading,
  isAllPeriodsTable = false,
  onViewUnpaid,
}: SummaryStripProps) {
  if (loading) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-xs">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-20 animate-pulse rounded-xl bg-surface-subtle"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!summary) return null;

  const verifiedPct =
    summary.total_students > 0
      ? Math.min(100, (summary.verified_count / summary.total_students) * 100)
      : 0;
  const pendingPct =
    summary.total_students > 0
      ? Math.min(
          100 - verifiedPct,
          (summary.pending_count / summary.total_students) * 100,
        )
      : 0;

  return (
    <section
      aria-label="Ringkasan kolektibilitas SPP"
      className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Ringkasan Kolektibilitas — {formatBillingPeriod(summary.billing_period)}
            {summary.class_name ? ` (Kelas ${summary.class_name})` : ""}
          </h2>
          <p className="mt-0.5 text-xs text-foreground-muted">
            Target total SPP:{" "}
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {formatRupiah(summary.expected_total_amount)}
            </span>{" "}
            dari{" "}
            <span className="font-semibold text-foreground tabular-nums">
              {summary.total_students}
            </span>{" "}
            siswa aktif
          </p>
        </div>

        <p className="font-mono text-sm font-semibold text-brand tabular-nums">
          {summary.collection_rate_percent.toFixed(1)}% Lunas
        </p>
      </div>

      {isAllPeriodsTable && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <Info className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            Tabel riwayat di bawah sedang menampilkan <strong>Semua Periode</strong>, sedangkan kartu ringkasan ini selalu menghitung periode{" "}
            <strong>{formatBillingPeriod(summary.billing_period)}</strong>.
          </span>
        </div>
      )}

      {/* Unified Metric Grid */}
      <dl className="mt-4 grid grid-cols-1 gap-4 divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="pt-2 sm:pt-0 lg:pr-4">
          <dt className="text-xs font-medium text-foreground-muted">
            Dana Terverifikasi (Lunas)
          </dt>
          <dd className="mt-1 font-mono text-xl font-bold text-emerald-800 tabular-nums">
            {formatRupiah(summary.total_verified_amount)}
          </dd>
          <p className="mt-1 text-xs text-foreground-muted tabular-nums">
            {summary.verified_count} dari {summary.total_students} siswa
          </p>
        </div>

        <div className="pt-4 sm:pt-0 lg:px-4">
          <dt className="text-xs font-medium text-foreground-muted">
            Menunggu Verifikasi Admin
          </dt>
          <dd className="mt-1 font-mono text-xl font-bold text-amber-800 tabular-nums">
            {summary.pending_count} siswa
          </dd>
          <p className="mt-1 font-mono text-xs text-foreground-muted tabular-nums">
            {formatRupiah(summary.total_pending_amount)}
          </p>
        </div>

        <div className="pt-4 sm:pt-0 lg:px-4">
          <dt className="text-xs font-medium text-foreground-muted">
            Belum Membayar
          </dt>
          <dd className="mt-1 font-mono text-xl font-bold text-foreground tabular-nums">
            {summary.unpaid_count} siswa
          </dd>
          <p className="mt-1 text-xs text-foreground-muted">
            {onViewUnpaid && summary.unpaid_count > 0 ? (
              <button
                type="button"
                onClick={onViewUnpaid}
                className="font-medium text-brand underline-offset-2 hover:underline"
              >
                Lihat daftar {summary.unpaid_count} siswa →
              </button>
            ) : (
              "Termasuk siswa yang pengajuannya ditolak"
            )}
          </p>
        </div>

        <div className="pt-4 sm:pt-0 lg:pl-4">
          <dt className="text-xs font-medium text-foreground-muted">
            Riwayat Ditolak Admin
          </dt>
          <dd className="mt-1 font-mono text-xl font-bold text-rose-800 tabular-nums">
            {summary.rejected_count} transaksi
          </dd>
          <p className="mt-1 text-xs text-foreground-muted">
            Tersimpan sebagai audit trail
          </p>
        </div>
      </dl>

      {/* Stacked Collection Bar */}
      <div className="mt-5">
        <div
          className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle"
          role="img"
          aria-label={`Kolektibilitas ${summary.collection_rate_percent}% lunas`}
        >
          <div
            className="bg-emerald-600 transition-all duration-300"
            style={{ width: `${verifiedPct}%` }}
          />
          <div
            className="bg-amber-400 transition-all duration-300"
            style={{ width: `${pendingPct}%` }}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-foreground-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            Lunas ({summary.verified_count})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Pending ({summary.pending_count})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-border-strong" />
            Belum Bayar ({summary.unpaid_count})
          </span>
        </div>
      </div>
    </section>
  );
}
