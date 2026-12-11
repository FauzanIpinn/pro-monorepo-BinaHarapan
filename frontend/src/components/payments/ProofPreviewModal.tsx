"use client";

import { useEffect, useState } from "react";
import { Download, ExternalLink, FileText, X } from "lucide-react";
import { buildProofUrl } from "@/lib/api-client";
import {
  formatBillingPeriod,
  formatDateTime,
  formatPaymentMethod,
  formatRupiah,
} from "@/lib/format";
import type { PaymentItem } from "@/lib/types";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface ProofPreviewModalProps {
  payment: PaymentItem | null;
  onClose: () => void;
}

export function ProofPreviewModal({ payment, onClose }: ProofPreviewModalProps) {
  const [failedPaymentId, setFailedPaymentId] = useState<number | null>(null);

  useEffect(() => {
    if (!payment) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [payment, onClose]);

  if (!payment) return null;

  const previewUrl = buildProofUrl(payment.id, false);
  const downloadUrl = buildProofUrl(payment.id, true);
  const isPdf = payment.proof.mime_type.toLowerCase() === "application/pdf";
  const imageError = failedPaymentId === payment.id;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proof-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="proof-modal-title"
                className="text-base font-semibold text-foreground"
              >
                Bukti Pembayaran #{payment.id}
              </h2>
              <StatusBadge status={payment.status} />
            </div>
            <p className="mt-1 truncate text-xs text-foreground-muted">
              {payment.student?.full_name
                ? `${payment.student.full_name} (${payment.student.nis} · ${payment.student.class_name}) · `
                : ""}
              Periode {formatBillingPeriod(payment.billing_period)} ·{" "}
              <span className="font-mono font-medium text-foreground tabular-nums">
                {formatRupiah(payment.amount)}
              </span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={downloadUrl}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal bukti"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-foreground-muted transition-colors hover:bg-surface-subtle hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-surface-subtle p-4 sm:p-5">
          {isPdf ? (
            <div className="flex flex-col gap-3">
              <iframe
                src={previewUrl}
                sandbox=""
                title={payment.proof.original_name}
                className="h-[58vh] w-full rounded-xl border border-border bg-white"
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
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
              <FileText className="h-8 w-8 text-foreground-muted" />
              <p className="mt-3 text-sm font-medium text-foreground">
                Pratinjau gambar tidak tersedia
              </p>
              <p className="mt-1 text-xs text-foreground-muted">
                File mungkin tidak dapat dirender langsung oleh browser. Gunakan tombol Unduh untuk membukanya.
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-center rounded-xl border border-border bg-surface p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={payment.id}
                src={previewUrl}
                alt={`Bukti pembayaran ${payment.proof.original_name}`}
                onError={() => setFailedPaymentId(payment.id)}
                className="max-h-[58vh] w-auto rounded-lg object-contain"
              />
            </div>
          )}

          <dl className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface p-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-foreground-muted">Nama File</dt>
              <dd className="mt-0.5 truncate font-medium text-foreground">
                {payment.proof.original_name}
              </dd>
            </div>
            <div>
              <dt className="text-foreground-muted">Metode & Nomor Referensi</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {formatPaymentMethod(payment.payment_method)}
                {payment.reference_number ? (
                  <span className="ml-1.5 font-mono text-foreground-muted">
                    ({payment.reference_number})
                  </span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-foreground-muted">Diajukan Oleh / Pada</dt>
              <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                {payment.submitted_by?.name || payment.student?.parent?.name
                  ? `${payment.submitted_by?.name || payment.student?.parent?.name} · `
                  : ""}
                {formatDateTime(payment.created_at)}
              </dd>
            </div>
            <div>
              <dt className="text-foreground-muted">Status Verifikasi</dt>
              <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                {payment.verified_at
                  ? `${formatDateTime(payment.verified_at)}${payment.verified_by ? ` oleh ${payment.verified_by.name}` : ""}`
                  : "Belum diproses admin"}
              </dd>
            </div>
            {payment.student_notes && (
              <div className="sm:col-span-2">
                <dt className="text-foreground-muted">Catatan Orang Tua / Wali</dt>
                <dd className="mt-0.5 text-foreground">{payment.student_notes}</dd>
              </div>
            )}
            {payment.rejection_reason && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 sm:col-span-2">
                <dt className="font-semibold text-rose-900">Alasan Penolakan Admin</dt>
                <dd className="mt-0.5 text-rose-800">{payment.rejection_reason}</dd>
              </div>
            )}
          </dl>
        </div>
      </div>
    </div>
  );
}
