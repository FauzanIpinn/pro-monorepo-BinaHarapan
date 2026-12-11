"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Eye,
  Filter,
  Lock,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  UserX,
} from "lucide-react";
import { ProofPreviewModal } from "@/components/payments/ProofPreviewModal";
import { SummaryStrip } from "@/components/treasurer/SummaryStrip";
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
  getCurrentBillingPeriod,
} from "@/lib/format";
import type {
  PaginatedResponse,
  PaymentItem,
  PaymentMethod,
  PaymentStatus,
  TreasurerSummary,
  UnpaidStudentsResponse,
} from "@/lib/types";

const PERIOD_OPTIONS = getBillingPeriodOptions(6, 3);
const CURRENT_PERIOD = getCurrentBillingPeriod();
const ALLOWED_PER_PAGE = new Set([20, 50, 100]);
const ALLOWED_SORT_BY = new Set([
  "created_at",
  "verified_at",
  "amount",
  "billing_period",
  "status",
]);

function parseSafePage(raw: string | null): number {
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

function parseSafePerPage(raw: string | null): number {
  if (!raw) return 20;
  const parsed = Number.parseInt(raw, 10);
  return ALLOWED_PER_PAGE.has(parsed) ? parsed : 20;
}

export function TreasurerDashboardClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Safely parse all URL searchParams (guards against NaN / invalid query edits)
  const activeView: "payments" | "unpaid" =
    searchParams.get("view") === "unpaid" ? "unpaid" : "payments";
  const rawStatus = searchParams.get("status") || "";
  const statusFilter: PaymentStatus | "" =
    rawStatus === "pending" || rawStatus === "verified" || rawStatus === "rejected"
      ? rawStatus
      : "";
  const periodFilter = searchParams.get("billing_period") ?? CURRENT_PERIOD;
  const classFilter = searchParams.get("class_name") || "";
  const rawMethod = searchParams.get("payment_method") || "";
  const methodFilter: PaymentMethod | "" =
    rawMethod === "bank_transfer" || rawMethod === "e_wallet" || rawMethod === "cash"
      ? rawMethod
      : "";
  const searchQuery = searchParams.get("search") || "";
  const dateField =
    searchParams.get("date_field") === "verified_at"
      ? "verified_at"
      : "created_at";
  const dateFrom = searchParams.get("date_from") || "";
  const dateTo = searchParams.get("date_to") || "";
  const rawSortBy = searchParams.get("sort_by") || "created_at";
  const sortBy = ALLOWED_SORT_BY.has(rawSortBy) ? rawSortBy : "created_at";
  const sortDir = searchParams.get("sort_dir") === "asc" ? "asc" : "desc";
  const perPage = parseSafePerPage(searchParams.get("per_page"));
  const page = parseSafePage(searchParams.get("page"));

  // Keep searchDraft cleanly synchronized with Browser Back/Forward URL changes
  const [syncedSearch, setSyncedSearch] = useState(searchQuery);
  const [searchDraft, setSearchDraft] = useState(searchQuery);
  if (searchQuery !== syncedSearch) {
    setSyncedSearch(searchQuery);
    setSearchDraft(searchQuery);
  }

  const [classes, setClasses] = useState<string[]>([]);
  const [summary, setSummary] = useState<TreasurerSummary | null>(null);
  const [loadedSummaryKey, setLoadedSummaryKey] = useState<string | null>(null);

  const [payments, setPayments] = useState<PaginatedResponse<PaymentItem> | null>(
    null,
  );
  const [loadedListKey, setLoadedListKey] = useState<string | null>(null);

  const [unpaidStudents, setUnpaidStudents] =
    useState<UnpaidStudentsResponse | null>(null);
  const [loadedUnpaidKey, setLoadedUnpaidKey] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [previewPayment, setPreviewPayment] = useState<PaymentItem | null>(null);

  const summaryPeriod =
    periodFilter && periodFilter !== "all" ? periodFilter : CURRENT_PERIOD;
  const summaryKey = `${summaryPeriod}|${classFilter}|${reloadTick}`;
  const summaryLoading = loadedSummaryKey !== summaryKey;

  const listKey =
    activeView === "payments"
      ? `${statusFilter}|${periodFilter}|${classFilter}|${methodFilter}|${searchQuery}|${dateField}|${dateFrom}|${dateTo}|${sortBy}|${sortDir}|${perPage}|${page}|${reloadTick}`
      : null;
  const listLoading = listKey !== null && loadedListKey !== listKey;

  const unpaidKey =
    activeView === "unpaid"
      ? `${summaryPeriod}|${classFilter}|${searchQuery}|${perPage}|${page}|${reloadTick}`
      : null;
  const unpaidLoading = unpaidKey !== null && loadedUnpaidKey !== unpaidKey;

  function updateQuery(updates: Record<string, string | number | null>) {
    const next = new URLSearchParams(searchParams.toString());

    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === "") {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    }

    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  // Sync debounced search draft into URL without clobbering browser Back/Forward
  useEffect(() => {
    const trimmed = searchDraft.trim();
    if (trimmed === searchQuery) return;

    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams.toString());
      if (trimmed) {
        next.set("search", trimmed);
      } else {
        next.delete("search");
      }
      next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [searchDraft, searchQuery, searchParams, pathname, router]);

  // Fetch distinct active classes
  useEffect(() => {
    let cancelled = false;
    async function loadClasses() {
      try {
        const res = await apiFetch<{ data: string[] }>(
          "/api/backend/treasurer/classes",
        );
        if (!cancelled) {
          setClasses(res.data);
        }
      } catch {
        // Non-critical
      }
    }
    void loadClasses();
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch summary for selected period
  useEffect(() => {
    let cancelled = false;

    async function loadSummary() {
      try {
        const res = await apiFetch<{ data: TreasurerSummary }>(
          `/api/backend/treasurer/summary${buildQueryString({
            billing_period: summaryPeriod,
            class_name: classFilter || undefined,
          })}`,
        );
        if (!cancelled) {
          setSummary(res.data);
        }
      } catch {
        if (!cancelled) {
          setSummary(null);
        }
      } finally {
        if (!cancelled) {
          setLoadedSummaryKey(summaryKey);
        }
      }
    }

    void loadSummary();
    return () => {
      cancelled = true;
    };
  }, [summaryPeriod, classFilter, summaryKey]);

  // Fetch filtered payment history when on `payments` view
  useEffect(() => {
    if (!listKey) return;
    let cancelled = false;

    async function loadPayments() {
      try {
        const res = await apiFetch<PaginatedResponse<PaymentItem>>(
          `/api/backend/treasurer/payments${buildQueryString({
            status: statusFilter || undefined,
            billing_period:
              periodFilter && periodFilter !== "all" ? periodFilter : undefined,
            class_name: classFilter || undefined,
            payment_method: methodFilter || undefined,
            search: searchQuery || undefined,
            date_field: dateFrom || dateTo ? dateField : undefined,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
            sort_by: sortBy,
            sort_dir: sortDir,
            per_page: perPage,
            page,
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
              : "Gagal memuat riwayat pembayaran SPP.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadedListKey(listKey);
        }
      }
    }

    void loadPayments();
    return () => {
      cancelled = true;
    };
  }, [
    statusFilter,
    periodFilter,
    classFilter,
    methodFilter,
    searchQuery,
    dateField,
    dateFrom,
    dateTo,
    sortBy,
    sortDir,
    perPage,
    page,
    listKey,
  ]);

  // Fetch paginated unpaid students when on `unpaid` view
  useEffect(() => {
    if (!unpaidKey) return;
    let cancelled = false;

    async function loadUnpaid() {
      try {
        const res = await apiFetch<UnpaidStudentsResponse>(
          `/api/backend/treasurer/unpaid-students${buildQueryString({
            billing_period: summaryPeriod,
            class_name: classFilter || undefined,
            search: searchQuery || undefined,
            per_page: perPage,
            page,
          })}`,
        );
        if (!cancelled) {
          setUnpaidStudents(res);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat daftar siswa belum membayar.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadedUnpaidKey(unpaidKey);
        }
      }
    }

    void loadUnpaid();
    return () => {
      cancelled = true;
    };
  }, [summaryPeriod, classFilter, searchQuery, perPage, page, unpaidKey]);

  function handleReset() {
    setSearchDraft("");
    setSyncedSearch("");
    router.replace(pathname, { scroll: false });
  }

  function handleRefresh() {
    setReloadTick((t) => t + 1);
  }

  function switchView(nextView: "payments" | "unpaid") {
    if (nextView === activeView) return;
    updateQuery({
      view: nextView === "unpaid" ? "unpaid" : null,
      page: null,
      billing_period:
        nextView === "unpaid" && periodFilter === "all"
          ? CURRENT_PERIOD
          : periodFilter,
    });
  }

  const hasActiveFilters =
    statusFilter !== "" ||
    periodFilter !== CURRENT_PERIOD ||
    classFilter !== "" ||
    methodFilter !== "" ||
    searchQuery !== "" ||
    dateFrom !== "" ||
    dateTo !== "";

  const isAnyLoading = summaryLoading || listLoading || unpaidLoading;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Monitoring & Riwayat Pembayaran SPP
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-foreground-muted">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Read-Only</span>
            </span>
          </div>
          <p className="mt-1 text-sm text-foreground-muted">
            Pantau kolektibilitas 800 siswa, riwayat transaksi terfilter, serta daftar siswa yang belum membayar SPP Yayasan Bina Harapan.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isAnyLoading}
          className="inline-flex h-10 items-center gap-2 self-start rounded-xl border border-border bg-surface px-4 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle disabled:opacity-50 sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isAnyLoading ? "animate-spin" : ""}`}
          />
          <span>Segarkan Data</span>
        </button>
      </div>

      {/* KPI & Collection Strip */}
      <SummaryStrip
        summary={summary}
        loading={summaryLoading}
        isAllPeriodsTable={activeView === "payments" && periodFilter === "all"}
        onViewUnpaid={() => switchView("unpaid")}
      />

      {error && (
        <AlertBanner
          variant="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Main Monitoring Card */}
      <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
        {/* View Mode Switcher Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-subtle/40 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => switchView("payments")}
              className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                activeView === "payments"
                  ? "bg-brand text-white"
                  : "border border-border bg-surface text-foreground-muted hover:text-foreground"
              }`}
            >
              <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Riwayat Pembayaran</span>
            </button>

            <button
              type="button"
              onClick={() => switchView("unpaid")}
              className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                activeView === "unpaid"
                  ? "bg-brand text-white"
                  : "border border-border bg-surface text-foreground-muted hover:text-foreground"
              }`}
            >
              <UserX className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Siswa Belum Bayar</span>
              {summary && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    activeView === "unpaid"
                      ? "bg-white/20 text-white"
                      : "bg-surface-subtle text-foreground"
                  }`}
                >
                  {summary.unpaid_count}
                </span>
              )}
            </button>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>

        {/* Filter Controls */}
        <div className="space-y-4 border-b border-border p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground-muted">
            <Filter className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
            <span>
              {activeView === "payments"
                ? "Filter Transaksi & Riwayat"
                : `Filter Siswa Belum Bayar (${formatBillingPeriod(summaryPeriod)})`}
            </span>
          </div>

          {/* Row 1: Shared Search, Period, Class (+ Status when viewing payments) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div
              className={`relative ${activeView === "payments" ? "lg:col-span-4" : "lg:col-span-5"}`}
            >
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-foreground-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                placeholder={
                  activeView === "payments"
                    ? "Cari nama siswa, wali, NIS, email, atau referensi..."
                    : "Cari nama siswa, wali, NIS, atau email..."
                }
                className="h-10 w-full rounded-xl border border-border bg-surface pr-3 pl-9 text-xs text-foreground placeholder:text-foreground-muted/70 focus:border-brand focus:outline-none"
              />
            </div>

            <div className="lg:col-span-3">
              <select
                aria-label="Filter periode tagihan"
                value={activeView === "unpaid" ? summaryPeriod : periodFilter}
                onChange={(event) => {
                  updateQuery({ billing_period: event.target.value, page: null });
                }}
                className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus:border-brand focus:outline-none"
              >
                {activeView === "payments" && (
                  <option value="all">Semua Periode</option>
                )}
                {PERIOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {activeView === "payments" && (
              <div className="lg:col-span-2">
                <select
                  aria-label="Filter status pembayaran"
                  value={statusFilter}
                  onChange={(event) => {
                    updateQuery({ status: event.target.value, page: null });
                  }}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus:border-brand focus:outline-none"
                >
                  <option value="">Semua Status</option>
                  <option value="verified">Lunas</option>
                  <option value="pending">Menunggu Verifikasi</option>
                  <option value="rejected">Ditolak</option>
                </select>
              </div>
            )}

            <div
              className={
                activeView === "payments" ? "lg:col-span-3" : "lg:col-span-2"
              }
            >
              <select
                aria-label="Filter kelas"
                value={classFilter}
                onChange={(event) => {
                  updateQuery({ class_name: event.target.value, page: null });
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

            {activeView === "unpaid" && (
              <div className="lg:col-span-2">
                <select
                  aria-label="Jumlah baris per halaman"
                  value={perPage}
                  onChange={(event) => {
                    updateQuery({ per_page: event.target.value, page: null });
                  }}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus:border-brand focus:outline-none"
                >
                  <option value={20}>20 / halaman</option>
                  <option value={50}>50 / halaman</option>
                  <option value={100}>100 / halaman</option>
                </select>
              </div>
            )}
          </div>

          {/* Row 2: Payment-only Method, Date Field, WIB Date Range, Sorting, Per Page */}
          {activeView === "payments" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
              <div className="lg:col-span-2">
                <select
                  aria-label="Filter metode pembayaran"
                  value={methodFilter}
                  onChange={(event) => {
                    updateQuery({ payment_method: event.target.value, page: null });
                  }}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus:border-brand focus:outline-none"
                >
                  <option value="">Semua Metode</option>
                  <option value="bank_transfer">Transfer Bank</option>
                  <option value="e_wallet">E-Wallet</option>
                  <option value="cash">Tunai</option>
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  aria-label="Dasar tanggal filter"
                  value={dateField}
                  onChange={(event) => {
                    updateQuery({ date_field: event.target.value, page: null });
                  }}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus:border-brand focus:outline-none"
                >
                  <option value="created_at">Tgl Ajuan (WIB)</option>
                  <option value="verified_at">Tgl Verifikasi (WIB)</option>
                </select>
              </div>

              <div className="lg:col-span-2">
                <input
                  type="date"
                  aria-label="Dari tanggal"
                  value={dateFrom}
                  max={dateTo || undefined}
                  onChange={(event) => {
                    const nextFrom = event.target.value;
                    const shouldClearTo =
                      Boolean(nextFrom && dateTo && nextFrom > dateTo);
                    updateQuery({
                      date_from: nextFrom,
                      date_to: shouldClearTo ? null : dateTo || null,
                      page: null,
                    });
                  }}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus:border-brand focus:outline-none"
                />
              </div>

              <div className="lg:col-span-2">
                <input
                  type="date"
                  aria-label="Sampai tanggal"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(event) => {
                    const nextTo = event.target.value;
                    const shouldClearFrom =
                      Boolean(nextTo && dateFrom && nextTo < dateFrom);
                    updateQuery({
                      date_to: nextTo,
                      date_from: shouldClearFrom ? null : dateFrom || null,
                      page: null,
                    });
                  }}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus:border-brand focus:outline-none"
                />
              </div>

              <div className="lg:col-span-2">
                <select
                  aria-label="Urutkan berdasarkan"
                  value={`${sortBy}:${sortDir}`}
                  onChange={(event) => {
                    const [nextSortBy, nextSortDir] = event.target.value.split(":");
                    updateQuery({
                      sort_by: nextSortBy,
                      sort_dir: nextSortDir,
                      page: null,
                    });
                  }}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus:border-brand focus:outline-none"
                >
                  <option value="created_at:desc">Terbaru Diajukan</option>
                  <option value="created_at:asc">Terlama Diajukan</option>
                  <option value="verified_at:desc">Terbaru Diverifikasi</option>
                  <option value="billing_period:desc">Periode Terbaru</option>
                  <option value="status:asc">Status (A–Z)</option>
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  aria-label="Jumlah baris per halaman"
                  value={perPage}
                  onChange={(event) => {
                    updateQuery({ per_page: event.target.value, page: null });
                  }}
                  className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-xs text-foreground focus:border-brand focus:outline-none"
                >
                  <option value={20}>20 / halaman</option>
                  <option value={50}>50 / halaman</option>
                  <option value={100}>100 / halaman</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Table Content */}
        {activeView === "payments" ? (
          listLoading ? (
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
                Tidak ada transaksi yang sesuai filter
              </p>
              <p className="mt-1 text-xs text-foreground-muted">
                Ubah kombinasi filter di atas atau klik Reset Filter untuk melihat seluruh riwayat pembayaran.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-subtle/70 text-xs font-semibold text-foreground-muted">
                      <th className="px-5 py-3">Siswa & Wali</th>
                      <th className="px-4 py-3">Periode</th>
                      <th className="px-4 py-3">Nominal</th>
                      <th className="px-4 py-3">Metode & Ref</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Riwayat Waktu</th>
                      <th className="px-5 py-3 text-right">Bukti</th>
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
                        <td className="px-4 py-3.5">
                          <StatusBadge status={item.status} />
                          {item.verified_by && (
                            <p className="mt-1 text-[11px] text-foreground-muted">
                              oleh {item.verified_by.name}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-foreground-muted tabular-nums whitespace-nowrap">
                          <div>Ajuan: {formatDateTime(item.created_at)}</div>
                          {item.verified_at && (
                            <div className="mt-0.5 text-[11px]">
                              Proses: {formatDateTime(item.verified_at)}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPreviewPayment(item)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Lihat</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Pagination
                meta={payments.meta}
                onPageChange={(nextPage) => updateQuery({ page: nextPage })}
                disabled={listLoading}
              />
            </>
          )
        ) : unpaidLoading ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="h-14 animate-pulse rounded-xl bg-surface-subtle"
              />
            ))}
          </div>
        ) : !unpaidStudents || unpaidStudents.data.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-foreground">
              Semua siswa pada filter ini sudah memiliki pembayaran aktif
            </p>
            <p className="mt-1 text-xs text-foreground-muted">
              Tidak ditemukan siswa yang belum membayar untuk periode{" "}
              {formatBillingPeriod(summaryPeriod)}.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/70 text-xs font-semibold text-foreground-muted">
                    <th className="px-5 py-3">Siswa</th>
                    <th className="px-4 py-3">Kelas</th>
                    <th className="px-4 py-3">Orang Tua / Wali</th>
                    <th className="px-4 py-3">Tagihan / Bulan</th>
                    <th className="px-5 py-3">Keterangan Periode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {unpaidStudents.data.map((student) => (
                    <tr
                      key={student.id}
                      className="transition-colors hover:bg-surface-subtle/40"
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-foreground">
                          {student.full_name}
                        </div>
                        <div className="mt-0.5 font-mono text-xs text-foreground-muted">
                          NIS {student.nis}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-foreground whitespace-nowrap">
                        {student.class_name}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-medium text-foreground">
                          {student.parent?.name || "—"}
                        </div>
                        <div className="mt-0.5 text-foreground-muted">
                          {student.parent?.email || "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-foreground tabular-nums whitespace-nowrap">
                        {formatRupiah(student.monthly_fee)}
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        {student.latest_rejected_payment ? (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-medium text-rose-800">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              <span>Pernah Ditolak Admin</span>
                            </span>
                            {student.latest_rejected_payment.rejection_reason && (
                              <p className="mt-1 max-w-xs truncate text-[11px] text-rose-700">
                                {student.latest_rejected_payment.rejection_reason}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-border bg-surface-subtle px-2.5 py-0.5 font-medium text-foreground-muted">
                            Belum Mengajukan
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              meta={unpaidStudents.meta}
              onPageChange={(nextPage) => updateQuery({ page: nextPage })}
              disabled={unpaidLoading}
            />
          </>
        )}
      </section>

      <ProofPreviewModal
        payment={previewPayment}
        onClose={() => setPreviewPayment(null)}
      />
    </div>
  );
}
