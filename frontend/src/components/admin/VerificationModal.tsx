"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  X,
  XCircle,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ApiClientError, apiFetch, buildProofUrl } from "@/lib/api-client";
import {
  formatBillingPeriod,
  formatDateTime,
  formatPaymentMethod,
  formatRupiah,
} from "@/lib/format";
import type { PaymentItem } from "@/lib/types";

interface VerificationModalProps {
  payment: PaymentItem | null;
  onClose: () => void;
  onUpdated: (updated: PaymentItem, action: "verified" | "rejected") => void;
  onConflictRefresh: () => void;
}

const QUICK_REJECT_REASONS = [
  "Foto bukti transfer buram / nominal tidak terbaca jelas.",
  "Nominal transfer tidak sesuai dengan tagihan SPP periode ini.",
  "Bukti pembayaran tidak valid atau tidak memuat tanggal & referensi transfer.",
];

export function VerificationModal({
  payment,
  onClose,
  onUpdated,
  onConflictRefresh,
}: VerificationModalProps) {
  const [failedPaymentId, setFailedPaymentId] = useState<number | null>(null);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [submitting, setSubmitting] = useState<"verify" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!payment) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [payment, submitting, onClose]);

  if (!payment) return null;

  const previewUrl = buildProofUrl(payment.id, false);
  const downloadUrl = buildProofUrl(payment.id, true);
  const isPdf = payment.proof.mime_type.toLowerCase() === "application/pdf";
  const imageError = failedPaymentId === payment.id;

  async function handleVerify() {
    if (!payment) return;
    setError(null);
    setSubmitting("verify");

    try {
      const response = await apiFetch<{ message: string; data: PaymentItem }>(
        `/api/backend/admin/payments/${payment.id}/verify`,
        { method: "PATCH" },
      );
      onUpdated(response.data, "verified");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        if (err.status === 409) {
          onConflictRefresh();
        }
      } else {
        setError("Gagal memverifikasi pembayaran. Silakan coba lagi.");
      }
    } finally {
      setSubmitting(null);
    }
  }

  async function handleReject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payment) return;

    const trimmed = rejectReason.trim();
    if (trimmed.length < 5) {
      setError("Alasan penolakan minimal 5 karakter agar jelas bagi siswa.");
      return;
    }

    setError(null);
    setSubmitting("reject");

    try {
      const response = await apiFetch<{ message: string; data: PaymentItem }>(
        `/api/backend/admin/payments/${payment.id}/reject`,
        {
          method: "PATCH",
          body: JSON.stringify({ rejection_reason: trimmed }),
        },
      );
      setRejectReason("");
      setShowRejectBox(false);
      onUpdated(response.data, "rejected");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        if (err.status === 409) {
          onConflictRefresh();
        }
      } else {
        setError("Gagal menolak pembayaran. Silakan coba lagi.");
      }
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="verify-modal-title"
                className="text-base font-semibold text-foreground"
              >
                Tinjau Pembayaran #{payment.id}
              </h2>
              <StatusBadge status={payment.status} />
            </div>
            <p className="mt-1 text-xs text-foreground-muted">
              {payment.student?.full_name || "Siswa"} · NIS{" "}
              <span className="font-mono">{payment.student?.nis || "—"}</span> ·
              Kelas {payment.student?.class_name || "—"}
              {payment.student?.parent?.name
                ? ` · Wali: ${payment.student.parent.name}`
                : ""}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={downloadUrl}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh Bukti</span>
            </a>
            <button
              type="button"
              disabled={submitting !== null}
              onClick={onClose}
              aria-label="Tutup modal"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-foreground-muted transition-colors hover:bg-surface-subtle hover:text-foreground disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body Side-by-Side */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Left: Proof Viewer */}
          <div className="flex flex-col justify-center border-b border-border bg-surface-subtle p-4 lg:col-span-7 lg:border-r lg:border-b-0 lg:p-5">
            {isPdf ? (
              <div className="flex flex-col gap-2.5">
                <iframe
                  src={previewUrl}
                  sandbox=""
                  title={payment.proof.original_name}
                  className="h-[54vh] w-full rounded-xl border border-border bg-white"
                />
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 self-end text-xs font-medium text-brand hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Buka PDF di tab baru</span>
                </a>
              </div>
            ) : imageError ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface px-6 py-14 text-center">
                <FileText className="h-8 w-8 text-foreground-muted" />
                <p className="mt-3 text-sm font-medium text-foreground">
                  Gambar tidak dapat dirender langsung
                </p>
                <p className="mt-1 text-xs text-foreground-muted">
                  Gunakan tombol Unduh Bukti di kanan atas untuk membuka file.
                </p>
              </div>
            ) : (
              <div className="flex items-center justify-center rounded-xl border border-border bg-surface p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  key={payment.id}
                  src={previewUrl}
                  alt={`Bukti transfer ${payment.proof.original_name}`}
                  onError={() => setFailedPaymentId(payment.id)}
                  className="max-h-[58vh] w-auto rounded-lg object-contain"
                />
              </div>
            )}
            <p className="mt-2.5 truncate text-center text-xs text-foreground-muted">
              {payment.proof.original_name} ({payment.proof.mime_type})
            </p>
          </div>

          {/* Right: Metadata & Verification Decision */}
          <div className="flex flex-col justify-between gap-5 p-5 lg:col-span-5">
            <div className="space-y-4">
              {error && (
                <AlertBanner
                  variant="error"
                  message={error}
                  onDismiss={() => setError(null)}
                />
              )}

              <div className="rounded-xl border border-border bg-surface-subtle/60 p-4">
                <p className="text-xs text-foreground-muted">
                  Nominal Tagihan SPP · {formatBillingPeriod(payment.billing_period)}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                  {formatRupiah(payment.amount)}
                </p>
              </div>

              <dl className="space-y-3 text-xs">
                <div className="flex justify-between gap-3 border-b border-border pb-2.5">
                  <dt className="text-foreground-muted">Nama Siswa</dt>
                  <dd className="text-right font-medium text-foreground">
                    {payment.student?.full_name || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border pb-2.5">
                  <dt className="text-foreground-muted">Orang Tua / Wali</dt>
                  <dd className="text-right font-medium text-foreground">
                    {payment.submitted_by?.name ||
                      payment.student?.parent?.name ||
                      "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border pb-2.5">
                  <dt className="text-foreground-muted">NIS / Kelas</dt>
                  <dd className="text-right font-medium text-foreground">
                    <span className="font-mono">{payment.student?.nis || "—"}</span>{" "}
                    · {payment.student?.class_name || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border pb-2.5">
                  <dt className="text-foreground-muted">Metode Pembayaran</dt>
                  <dd className="text-right font-medium text-foreground">
                    {formatPaymentMethod(payment.payment_method)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border pb-2.5">
                  <dt className="text-foreground-muted">Nomor Referensi</dt>
                  <dd className="text-right font-mono font-medium text-foreground">
                    {payment.reference_number || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border pb-2.5">
                  <dt className="text-foreground-muted">Waktu Pengajuan</dt>
                  <dd className="text-right font-medium text-foreground tabular-nums">
                    {formatDateTime(payment.created_at)}
                  </dd>
                </div>
                {payment.student_notes && (
                  <div className="rounded-lg border border-border bg-surface-subtle/50 p-3">
                    <dt className="font-medium text-foreground-muted">
                      Catatan Orang Tua / Wali
                    </dt>
                    <dd className="mt-1 text-foreground">
                      {payment.student_notes}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Action Area */}
            {payment.status === "pending" ? (
              <div className="space-y-3 border-t border-border pt-4">
                {!showRejectBox ? (
                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      disabled={submitting !== null}
                      onClick={() => void handleVerify()}
                      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting === "verify" ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Memverifikasi...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Verifikasi & Tandai Lunas</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={submitting !== null}
                      onClick={() => {
                        setShowRejectBox(true);
                        setError(null);
                      }}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-medium text-rose-800 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <XCircle className="h-4 w-4" />
                      <span>Tolak Pembayaran</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleReject} className="space-y-3">
                    <div>
                      <label
                        htmlFor="reject-reason-input"
                        className="block text-xs font-semibold text-foreground"
                      >
                        Alasan Penolakan <span className="text-rose-600">*</span>
                      </label>
                      <textarea
                        id="reject-reason-input"
                        rows={3}
                        required
                        minLength={5}
                        maxLength={500}
                        value={rejectReason}
                        onChange={(event) => setRejectReason(event.target.value)}
                        placeholder="Jelaskan alasan penolakan agar siswa dapat mengunggah bukti yang benar..."
                        className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-foreground placeholder:text-foreground-muted/70 focus:border-rose-500 focus:outline-none"
                      />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {QUICK_REJECT_REASONS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRejectReason(preset)}
                            className="rounded-md border border-border bg-surface-subtle px-2 py-1 text-[11px] text-foreground-muted transition-colors hover:border-border-strong hover:text-foreground"
                          >
                            {preset.slice(0, 32)}...
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={submitting !== null}
                        onClick={() => {
                          setShowRejectBox(false);
                          setError(null);
                        }}
                        className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-border bg-surface px-3 text-xs font-medium text-foreground hover:bg-surface-subtle"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={submitting !== null}
                        className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-rose-800 disabled:opacity-60"
                      >
                        {submitting === "reject" ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Menolak...</span>
                          </>
                        ) : (
                          <span>Konfirmasi Penolakan</span>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-surface-subtle p-3.5 text-xs">
                <p className="font-semibold text-foreground">
                  Status Sudah Final ({payment.status_label})
                </p>
                <p className="mt-1 text-foreground-muted">
                  Diproses pada {formatDateTime(payment.verified_at)}
                  {payment.verified_by ? ` oleh ${payment.verified_by.name}` : ""}.
                </p>
                {payment.rejection_reason && (
                  <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-rose-800">
                    {payment.rejection_reason}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
