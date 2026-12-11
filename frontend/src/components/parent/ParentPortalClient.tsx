"use client";

import { useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  ReceiptText,
  RefreshCw,
  UserCheck,
  Users,
} from "lucide-react";
import { usePortalUser } from "@/components/layout/PortalUserContext";
import { ParentPaymentUploadForm } from "@/components/parent/ParentPaymentUploadForm";
import { ProofPreviewModal } from "@/components/payments/ProofPreviewModal";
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
  PaymentStatus,
  PeriodStatusResponse,
} from "@/lib/types";

const PERIOD_OPTIONS = getBillingPeriodOptions(6, 3);

export function ParentPortalClient() {
  const user = usePortalUser();
  const children = user.children ?? [];

  const [selectedChildId, setSelectedChildId] = useState<number | null>(
    children[0]?.id ?? null,
  );
  const [selectedPeriod, setSelectedPeriod] = useState<string>(
    getCurrentBillingPeriod,
  );

  const [periodStatus, setPeriodStatus] = useState<PeriodStatusResponse | null>(
    null,
  );
  const [loadedStatusKey, setLoadedStatusKey] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusReloadTick, setStatusReloadTick] = useState(0);

  const [historyChildFilter, setHistoryChildFilter] = useState<string>("");
  const [historyStatusFilter, setHistoryStatusFilter] = useState<
    PaymentStatus | ""
  >("");
  const [historyPage, setHistoryPage] = useState(1);
  const [history, setHistory] = useState<PaginatedResponse<PaymentItem> | null>(
    null,
  );
  const [loadedHistoryKey, setLoadedHistoryKey] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyReloadTick, setHistoryReloadTick] = useState(0);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [previewPayment, setPreviewPayment] = useState<PaymentItem | null>(
    null,
  );

  const selectedChild =
    children.find((child) => child.id === selectedChildId) ?? children[0] ?? null;

  const statusKey = selectedChildId
    ? `${selectedChildId}|${selectedPeriod}|${statusReloadTick}`
    : null;
  const statusLoading = statusKey !== null && loadedStatusKey !== statusKey;

  const historyKey = `${historyPage}|${historyChildFilter}|${historyStatusFilter}|${historyReloadTick}`;
  const historyLoading = loadedHistoryKey !== historyKey;

  useEffect(() => {
    if (!selectedChildId || !statusKey) return;
    let cancelled = false;

    async function fetchStatus() {
      try {
        const data = await apiFetch<PeriodStatusResponse>(
          `/api/backend/parent/payments/status${buildQueryString({
            student_id: selectedChildId,
            billing_period: selectedPeriod,
          })}`,
        );
        if (!cancelled) {
          setPeriodStatus(data);
          setStatusError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setStatusError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat status tagihan periode ini.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadedStatusKey(statusKey);
        }
      }
    }

    void fetchStatus();
    return () => {
      cancelled = true;
    };
  }, [selectedChildId, selectedPeriod, statusKey]);

  useEffect(() => {
    let cancelled = false;

    async function fetchHistory() {
      try {
        const data = await apiFetch<PaginatedResponse<PaymentItem>>(
          `/api/backend/parent/payments${buildQueryString({
            page: historyPage,
            per_page: 10,
            student_id: historyChildFilter || undefined,
            status: historyStatusFilter || undefined,
          })}`,
        );
        if (!cancelled) {
          setHistory(data);
          setHistoryError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setHistoryError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat riwayat pembayaran.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadedHistoryKey(historyKey);
        }
      }
    }

    void fetchHistory();
    return () => {
      cancelled = true;
    };
  }, [historyPage, historyChildFilter, historyStatusFilter, historyKey]);

  function refreshPeriodStatus() {
    if (!selectedChildId) return;
    setStatusError(null);
    setStatusReloadTick((tick) => tick + 1);
  }

  function handlePaymentSubmitted(created: PaymentItem) {
    const childName = created.student?.full_name || selectedChild?.full_name || "Siswa";
    setSuccessMessage(
      `Pengajuan SPP ${childName} periode ${formatBillingPeriod(created.billing_period)} berhasil dikirim. Mohon tunggu verifikasi Admin.`,
    );
    refreshPeriodStatus();
    setHistoryPage(1);
    setHistoryReloadTick((tick) => tick + 1);
  }

  if (children.length === 0) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <AlertBanner
          variant="warning"
          title="Belum Ada Data Siswa Terhubung"
          message="Akun Orang Tua Anda belum dihubungkan dengan data siswa. Silakan hubungi Admin Tata Usaha Yayasan Bina Harapan."
        />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Header Identitas Orang Tua & Periode */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Pembayaran SPP — Orang Tua / Wali
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            {user.name} · {children.length} siswa terdaftar di Yayasan Bina Harapan
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label
            htmlFor="parent-period-select"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground-muted"
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Periode Tagihan</span>
          </label>
          <select
            id="parent-period-select"
            value={selectedPeriod}
            onChange={(event) => {
              setSelectedPeriod(event.target.value);
              setSuccessMessage(null);
            }}
            className="h-10 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-foreground focus:border-brand focus:outline-none"
          >
            {PERIOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Child Switcher (Mendukung 1 Anak maupun Banyak Anak / Kakak-Beradik) */}
      <section aria-label="Pilih anak untuk pembayaran SPP">
        <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-foreground-muted">
          <Users className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
          <span>
            {children.length > 1
              ? "Pilih Anak yang Akan Dibayarkan SPP-nya"
              : "Data Siswa Terdaftar"}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {children.map((child) => {
            const isSelected = child.id === selectedChild?.id;
            return (
              <button
                key={child.id}
                type="button"
                onClick={() => {
                  if (child.id === selectedChildId) return;
                  setSelectedChildId(child.id);
                  setSuccessMessage(null);
                }}
                aria-pressed={isSelected}
                className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-all ${
                  isSelected
                    ? "border-brand bg-brand-soft/80 ring-1 ring-brand"
                    : "border-border bg-surface hover:border-border-strong hover:bg-surface-subtle/50"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {child.full_name}
                    </span>
                    {isSelected && (
                      <UserCheck
                        className="h-4 w-4 shrink-0 text-brand"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-foreground-muted">
                    NIS <span className="font-mono">{child.nis}</span> · Kelas{" "}
                    {child.class_name}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <span className="block font-mono text-xs font-semibold text-foreground tabular-nums">
                    {formatRupiah(child.monthly_fee)}
                  </span>
                  <span className="block text-[11px] text-foreground-muted">
                    / bulan
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {successMessage && (
        <AlertBanner
          variant="success"
          title="Pembayaran Terkirim"
          message={successMessage}
          onDismiss={() => setSuccessMessage(null)}
        />
      )}

      {/* Panel Status & Form Pembayaran Anak Terpilih */}
      {selectedChild && (
        <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Status SPP {selectedChild.full_name} —{" "}
                {formatBillingPeriod(selectedPeriod)}
              </h2>
              <p className="mt-0.5 text-xs text-foreground-muted">
                NIS <span className="font-mono">{selectedChild.nis}</span> · Kelas{" "}
                {selectedChild.class_name} · TA {selectedChild.academic_year}
              </p>
            </div>
            <button
              type="button"
              onClick={refreshPeriodStatus}
              disabled={statusLoading}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground-muted transition-colors hover:bg-surface-subtle hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${statusLoading ? "animate-spin" : ""}`}
              />
              <span>Segarkan</span>
            </button>
          </div>

          <div className="mt-5">
            {statusLoading ? (
              <div className="space-y-3 py-4">
                <div className="h-16 animate-pulse rounded-xl bg-surface-subtle" />
                <div className="h-28 animate-pulse rounded-xl bg-surface-subtle" />
              </div>
            ) : statusError ? (
              <AlertBanner variant="error" message={statusError} />
            ) : periodStatus && !periodStatus.can_pay && periodStatus.active_payment ? (
              <div className="space-y-4">
                <div
                  className={`rounded-xl border p-5 ${
                    periodStatus.active_payment.status === "verified"
                      ? "border-emerald-200 bg-emerald-50/70"
                      : "border-amber-200 bg-amber-50/70"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      {periodStatus.active_payment.status === "verified" ? (
                        <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
                      ) : (
                        <Clock className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-foreground">
                            {periodStatus.active_payment.status === "verified"
                              ? `SPP ${selectedChild.full_name} Periode Ini Sudah Lunas`
                              : `Pembayaran ${selectedChild.full_name} Menunggu Verifikasi Admin`}
                          </h3>
                          <StatusBadge status={periodStatus.active_payment.status} />
                        </div>
                        <p className="mt-1.5 max-w-2xl text-sm text-foreground-muted">
                          {periodStatus.active_payment.status === "verified"
                            ? "Pembayaran SPP untuk periode ini telah diverifikasi oleh Admin. Sesuai aturan Yayasan Bina Harapan, pembayaran tidak dapat dilakukan lebih dari satu kali untuk siswa dan periode yang sama."
                            : "Bukti pembayaran sudah diterima dan sedang dalam antrean verifikasi Admin. Form pembayaran untuk anak ini dikunci sementara agar tidak terjadi pembayaran ganda."}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewPayment(periodStatus.active_payment)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 text-xs font-medium text-foreground shadow-2xs transition-colors hover:bg-surface-subtle"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Lihat Bukti</span>
                    </button>
                  </div>

                  <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-black/8 pt-4 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-foreground-muted">Nominal Dibayar</dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-foreground tabular-nums">
                        {formatRupiah(periodStatus.active_payment.amount)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-foreground-muted">Diajukan Pada</dt>
                      <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                        {formatDateTime(periodStatus.active_payment.created_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-foreground-muted">Metode & Referensi</dt>
                      <dd className="mt-0.5 font-medium text-foreground">
                        {formatPaymentMethod(
                          periodStatus.active_payment.payment_method,
                        )}
                        {periodStatus.active_payment.reference_number
                          ? ` · ${periodStatus.active_payment.reference_number}`
                          : ""}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="flex items-center gap-2 text-xs text-foreground-muted">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Pembayaran untuk{" "}
                    <strong className="font-medium text-foreground">
                      {selectedChild.full_name}
                    </strong>{" "}
                    periode{" "}
                    <strong className="font-medium text-foreground">
                      {formatBillingPeriod(selectedPeriod)}
                    </strong>{" "}
                    terkunci.{" "}
                    {children.length > 1
                      ? "Pilih anak lain di atas bila ingin membayar SPP saudara kandungnya."
                      : ""}
                  </span>
                </div>
              </div>
            ) : periodStatus && !periodStatus.can_pay ? (
              <AlertBanner
                variant="warning"
                title="Pembayaran Tidak Tersedia"
                message={`Status siswa ${selectedChild.full_name} saat ini tidak aktif sehingga pengajuan pembayaran tidak dapat dilakukan. Hubungi Admin Tata Usaha.`}
              />
            ) : periodStatus ? (
              <ParentPaymentUploadForm
                key={`${selectedChild.id}-${selectedPeriod}`}
                student={periodStatus.student}
                billingPeriod={periodStatus.billing_period}
                latestRejected={periodStatus.latest_rejected_payment}
                onSuccess={handlePaymentSubmitted}
                onConflictRefresh={refreshPeriodStatus}
              />
            ) : null}
          </div>
        </section>
      )}

      {/* Riwayat Pembayaran Semua Anak */}
      <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <ReceiptText className="h-4 w-4 text-brand" aria-hidden="true" />
            <h2 className="text-base font-semibold text-foreground">
              Riwayat Pembayaran SPP
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {children.length > 1 && (
              <select
                aria-label="Filter anak"
                value={historyChildFilter}
                onChange={(event) => {
                  setHistoryChildFilter(event.target.value);
                  setHistoryPage(1);
                }}
                className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground focus:border-brand focus:outline-none"
              >
                <option value="">Semua Anak</option>
                {children.map((child) => (
                  <option key={child.id} value={String(child.id)}>
                    {child.full_name} ({child.class_name})
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter status riwayat"
              value={historyStatusFilter}
              onChange={(event) => {
                setHistoryStatusFilter(event.target.value as PaymentStatus | "");
                setHistoryPage(1);
              }}
              className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground focus:border-brand focus:outline-none"
            >
              <option value="">Semua Status</option>
              <option value="verified">Lunas</option>
              <option value="pending">Menunggu Verifikasi</option>
              <option value="rejected">Ditolak</option>
            </select>
          </div>
        </div>

        {historyError ? (
          <div className="p-5">
            <AlertBanner variant="error" message={historyError} />
          </div>
        ) : historyLoading ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-12 animate-pulse rounded-lg bg-surface-subtle"
              />
            ))}
          </div>
        ) : !history || history.data.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-foreground">
              Belum ada riwayat pembayaran
            </p>
            <p className="mt-1 text-xs text-foreground-muted">
              Pengajuan pembayaran SPP anak Anda akan tercatat otomatis di sini.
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
                    <th className="px-5 py-3 text-right">Bukti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {history.data.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-surface-subtle/40"
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-foreground">
                          {item.student?.full_name || "—"}
                        </div>
                        <div className="mt-0.5 text-xs text-foreground-muted">
                          <span className="font-mono">{item.student?.nis || "—"}</span>{" "}
                          · {item.student?.class_name || "—"}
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
                        {item.rejection_reason && (
                          <p className="mt-1 max-w-xs truncate text-xs text-rose-700">
                            {item.rejection_reason}
                          </p>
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
              meta={history.meta}
              onPageChange={(nextPage) => setHistoryPage(nextPage)}
              disabled={historyLoading}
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
