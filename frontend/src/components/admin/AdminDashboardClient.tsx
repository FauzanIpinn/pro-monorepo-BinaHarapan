"use client";

import { useEffect, useState } from "react";
import {
  CheckSquare,
  Eye,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { VerificationModal } from "@/components/admin/VerificationModal";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Pagination } from "@/components/ui/Pagination";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ApiClientError, apiFetch, buildQueryString } from "@/lib/api-client";
import {
  formatBillingPeriod,
  formatDateTime,
  formatPaymentMethod,
  formatRupiah,
  getBillingPeriodOptions,
} from "@/lib/format";
import type {
  PaginatedResponse,
  PaymentItem,
  PaymentStatus,
} from "@/lib/types";

const PERIOD_OPTIONS = getBillingPeriodOptions(6, 3);

const STATUS_TABS: Array<{ value: PaymentStatus | ""; label: string }> = [
  { value: "pending", label: "Menunggu Verifikasi" },
  { value: "", label: "Semua" },
  { value: "verified", label: "Lunas" },
  { value: "rejected", label: "Ditolak" },
];

export function AdminDashboardClient() {
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "">("pending");
  const [periodFilter, setPeriodFilter] = useState<string>("");
  const [classFilter, setClassFilter] = useState<string>("");
  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [classes, setClasses] = useState<string[]>([]);
  const [payments, setPayments] = useState<PaginatedResponse<PaymentItem> | null>(
    null,
  );
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: "success" | "info";
    message: string;
  } | null>(null);
  const [activePayment, setActivePayment] = useState<PaymentItem | null>(null);

  const requestKey = `${statusFilter}|${periodFilter}|${classFilter}|${debouncedSearch}|${page}|${reloadTick}`;
  const loading = loadedKey !== requestKey;

  // Debounce search query cleanly
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Fetch distinct classes for dropdown
  useEffect(() => {
    let cancelled = false;
    async function fetchClasses() {
      try {
        const res = await apiFetch<{ data: string[] }>(
          "/api/backend/treasurer/classes",
        );
        if (!cancelled) {
          setClasses(res.data);
        }
      } catch {
        // Non-critical helper
      }
    }
    void fetchClasses();
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch paginated payment queue
  useEffect(() => {
    let cancelled = false;

    async function fetchPayments() {
      try {
        const res = await apiFetch<PaginatedResponse<PaymentItem>>(
          `/api/backend/admin/payments${buildQueryString({
            status: statusFilter || undefined,
            billing_period: periodFilter || undefined,
            class_name: classFilter || undefined,
            search: debouncedSearch || undefined,
            page,
            per_page: 20,
          })}`,
        );
        if (!cancelled) {
          setPayments(res);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat daftar pembayaran SPP.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadedKey(requestKey);
        }
      }
    }

    void fetchPayments();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, periodFilter, classFilter, debouncedSearch, page, requestKey]);

  function triggerReload() {
    setReloadTick((t) => t + 1);
  }

  function handleResetFilters() {
    setStatusFilter("pending");
    setPeriodFilter("");
    setClassFilter("");
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  }

  function handleDecisionSaved(
    updated: PaymentItem,
    action: "verified" | "rejected",
  ) {
    setActivePayment(null);
    setFeedback({
      variant: action === "verified" ? "success" : "info",
      message:
        action === "verified"
          ? `Pembayaran #${updated.id} (${updated.student?.full_name || "Siswa"}) berhasil diverifikasi sebagai Lunas.`
          : `Pembayaran #${updated.id} (${updated.student?.full_name || "Siswa"}) ditolak. Orang tua kini dapat mengunggah ulang bukti bayar.`,
    });
    triggerReload();
  }

  const hasCustomFilters =
    periodFilter !== "" || classFilter !== "" || searchInput.trim() !== "";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Verifikasi Pembayaran SPP
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Periksa bukti transfer siswa, verifikasi pembayaran yang sah, atau tolak dengan alasan jelas agar siswa bisa memperbaiki.
          </p>
        </div>

        <button
          type="button"
          onClick={triggerReload}
          disabled={loading}
          className="inline-flex h-10 items-center gap-2 self-start rounded-xl border border-border bg-surface px-4 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle disabled:opacity-50 sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Segarkan Antrean</span>
        </button>
      </div>

      {feedback && (
        <AlertBanner
          variant={feedback.variant}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {error && (
        <AlertBanner
          variant="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Status Tabs & Quick Filters */}
      <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
        <div className="flex flex-col gap-4 border-b border-border p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.value || "all"}
                  type="button"
                  onClick={() => {
                    if (statusFilter === tab.value) return;
                    setStatusFilter(tab.value);
                    setPage(1);
                  }}
                  className={`inline-flex h-9 items-center rounded-lg px-3.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-brand text-white"
                      : "border border-border bg-surface-subtle text-foreground-muted hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="relative lg:col-span-5">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-foreground-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => {
                  setSearchInput(event.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama siswa, wali, NIS, atau nomor referensi..."
                className="h-10 w-full rounded-xl border border-border bg-surface pr-3 pl-9 text-xs text-foreground placeholder:text-foreground-muted/70 focus:border-brand focus:outline-none"
              />
            </div>

            <div className="lg:col-span-3">
              <select
                aria-label="Filter periode tagihan"
                value={periodFilter}
                onChange={(event) => {
                  setPeriodFilter(event.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus:border-brand focus:outline-none"
              >
                <option value="">Semua Periode</option>
                {PERIOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <select
                aria-label="Filter kelas"
                value={classFilter}
                onChange={(event) => {
                  setClassFilter(event.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus:border-brand focus:outline-none"
              >
                <option value="">Semua Kelas</option>
                {classes.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-1">
              <button
                type="button"
                disabled={!hasCustomFilters}
                onClick={handleResetFilters}
                title="Reset filter"
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-surface text-xs font-medium text-foreground-muted transition-colors hover:bg-surface-subtle hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="lg:hidden">Reset</span>
              </button>
            </div>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="h-14 animate-pulse rounded-xl bg-surface-subtle"
              />
            ))}
          </div>
        ) : !payments || payments.data.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-foreground">
              Tidak ada data pembayaran ditemukan
            </p>
            <p className="mt-1 text-xs text-foreground-muted">
              {statusFilter === "pending"
                ? "Semua pengajuan SPP saat ini sudah selesai diverifikasi."
                : "Coba ubah filter atau kata kunci pencarian Anda."}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/70 text-xs font-semibold text-foreground-muted">
                    <th className="px-5 py-3">Siswa</th>
                    <th className="px-4 py-3">Periode</th>
                    <th className="px-4 py-3">Nominal</th>
                    <th className="px-4 py-3">Metode & Ref</th>
                    <th className="px-4 py-3">Diajukan</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {payments.data.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-surface-subtle/40"
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-foreground">
                          {item.student?.full_name || "—"}
                        </div>
                        <div className="mt-0.5 text-xs text-foreground-muted">
                          <span className="font-mono">
                            {item.student?.nis || "—"}
                          </span>{" "}
                          · {item.student?.class_name || "—"}
                          {item.student?.parent?.name
                            ? ` · Wali: ${item.student.parent.name}`
                            : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-foreground whitespace-nowrap">
                        {formatBillingPeriod(item.billing_period)}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-foreground tabular-nums whitespace-nowrap">
                        {formatRupiah(item.amount)}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-foreground">
                        <div>{formatPaymentMethod(item.payment_method)}</div>
                        {item.reference_number && (
                          <div className="mt-0.5 font-mono text-[11px] text-foreground-muted">
                            {item.reference_number}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-foreground-muted tabular-nums whitespace-nowrap">
                        {formatDateTime(item.created_at)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {item.status === "pending" ? (
                          <button
                            type="button"
                            onClick={() => setActivePayment(item)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-medium text-white transition-colors hover:bg-brand-hover"
                          >
                            <CheckSquare className="h-3.5 w-3.5" />
                            <span>Tinjau</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActivePayment(item)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Detail</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              meta={payments.meta}
              onPageChange={(nextPage) => setPage(nextPage)}
              disabled={loading}
            />
          </>
        )}
      </section>

      <VerificationModal
        key={activePayment?.id ?? "closed"}
        payment={activePayment}
        onClose={() => setActivePayment(null)}
        onUpdated={handleDecisionSaved}
        onConflictRefresh={triggerReload}
      />
    </div>
  );
}
