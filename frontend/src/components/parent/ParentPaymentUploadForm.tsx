"use client";

import { useEffect, useRef, useState } from "react";
import {
  FileText,
  Image as ImageIcon,
  Loader2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import { formatBillingPeriod, formatRupiah } from "@/lib/format";
import type { PaymentItem, PaymentMethod, StudentProfile } from "@/lib/types";

interface ParentPaymentUploadFormProps {
  student: StudentProfile;
  billingPeriod: string;
  latestRejected: PaymentItem | null;
  onSuccess: (payment: PaymentItem) => void;
  onConflictRefresh: () => void;
}

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ParentPaymentUploadForm({
  student,
  billingPeriod,
  latestRejected,
  onSuccess,
  onConflictRefresh,
}: ParentPaymentUploadFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("bank_transfer");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [studentNotes, setStudentNotes] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function validateAndPickFile(file: File | null) {
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError(
        "Format file tidak didukung. Gunakan gambar JPG, PNG, WEBP, atau dokumen PDF.",
      );
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setError("Ukuran file melebihi batas maksimal 2 MB.");
      return;
    }

    setError(null);
    setSelectedFile(file);
    setPreviewUrl(
      file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
    );
  }

  function clearFile() {
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    validateAndPickFile(file);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedFile) {
      setError("Silakan unggah bukti pembayaran (gambar atau PDF) terlebih dahulu.");
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("student_id", String(student.id));
      formData.append("billing_period", billingPeriod);
      formData.append("payment_method", paymentMethod);
      if (referenceNumber.trim()) {
        formData.append("reference_number", referenceNumber.trim());
      }
      if (studentNotes.trim()) {
        formData.append("student_notes", studentNotes.trim());
      }
      formData.append("proof", selectedFile);

      const response = await apiFetch<{ message: string; data: PaymentItem }>(
        "/api/backend/parent/payments",
        {
          method: "POST",
          body: formData,
        },
      );

      clearFile();
      setReferenceNumber("");
      setStudentNotes("");
      onSuccess(response.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        if (err.status === 409) {
          onConflictRefresh();
        }
      } else {
        setError("Gagal mengirim pembayaran. Periksa koneksi Anda lalu coba lagi.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {latestRejected && (
        <AlertBanner
          variant="warning"
          title="Pengajuan Sebelumnya Ditolak Admin"
          message={
            latestRejected.rejection_reason ||
            "Silakan periksa kembali bukti transfer dan unggah ulang bukti pembayaran yang jelas."
          }
        />
      )}

      {error && (
        <AlertBanner
          variant="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-border bg-brand-soft px-4 py-3.5">
        <div>
          <p className="text-xs font-medium text-brand">
            Tagihan SPP {formatBillingPeriod(billingPeriod)} · {student.full_name} ({student.class_name})
          </p>
          <p className="mt-0.5 font-mono text-xl font-bold tracking-tight text-foreground tabular-nums">
            {formatRupiah(student.monthly_fee)}
          </p>
        </div>
        <p className="max-w-xs text-xs leading-5 text-emerald-900/80">
          Nominal ditetapkan otomatis oleh sistem sekolah. Setelah diajukan, SPP untuk{" "}
          <strong className="font-semibold">{student.full_name}</strong> pada periode ini terkunci agar tidak terjadi pembayaran ganda.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="payment-method"
            className="block text-sm font-medium text-foreground"
          >
            Metode Pembayaran
          </label>
          <select
            id="payment-method"
            value={paymentMethod}
            onChange={(event) =>
              setPaymentMethod(event.target.value as PaymentMethod)
            }
            className="mt-1.5 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground focus:border-brand focus:outline-none"
          >
            <option value="bank_transfer">Transfer Bank</option>
            <option value="e_wallet">E-Wallet (QRIS / GoPay / OVO / DANA)</option>
            <option value="cash">Tunai / Loket Tata Usaha</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="reference-number"
            className="block text-sm font-medium text-foreground"
          >
            Nomor Referensi / Bukti Transfer{" "}
            <span className="font-normal text-foreground-muted">(opsional)</span>
          </label>
          <input
            id="reference-number"
            type="text"
            maxLength={100}
            value={referenceNumber}
            onChange={(event) => setReferenceNumber(event.target.value)}
            placeholder="Contoh: TRF-20261211-001"
            className="mt-1.5 h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground placeholder:text-foreground-muted/70 focus:border-brand focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="proof-file"
          className="block text-sm font-medium text-foreground"
        >
          Unggah Bukti Pembayaran <span className="text-rose-600">*</span>
        </label>

        {!selectedFile ? (
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
              dragActive
                ? "border-brand bg-brand-soft"
                : "border-border-strong bg-surface-subtle/60 hover:border-brand/60 hover:bg-surface-subtle"
            }`}
          >
            <UploadCloud className="h-8 w-8 text-brand" aria-hidden="true" />
            <p className="mt-2.5 text-sm font-medium text-foreground">
              Klik untuk memilih file atau seret bukti ke sini
            </p>
            <p className="mt-1 text-xs text-foreground-muted">
              Format JPG, PNG, WEBP, atau PDF · Maksimal 2 MB
            </p>
          </div>
        ) : (
          <div className="mt-1.5 rounded-xl border border-border bg-surface-subtle p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-brand">
                  {selectedFile.type === "application/pdf" ? (
                    <FileText className="h-5 w-5" />
                  ) : (
                    <ImageIcon className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-foreground-muted tabular-nums">
                    {formatFileSize(selectedFile.size)} · {selectedFile.type}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={clearFile}
                disabled={submitting}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Ganti</span>
              </button>
            </div>

            {previewUrl && (
              <div className="mt-3 overflow-hidden rounded-lg border border-border bg-surface p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Pratinjau bukti pembayaran"
                  className="mx-auto max-h-56 w-auto rounded object-contain"
                />
              </div>
            )}
          </div>
        )}

        <input
          ref={fileInputRef}
          id="proof-file"
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
          className="hidden"
          onChange={(event) => {
            validateAndPickFile(event.target.files?.[0] ?? null);
          }}
        />
      </div>

      <div>
        <label
          htmlFor="student-notes"
          className="block text-sm font-medium text-foreground"
        >
          Catatan Tambahan{" "}
          <span className="font-normal text-foreground-muted">(opsional)</span>
        </label>
        <textarea
          id="student-notes"
          rows={2}
          maxLength={500}
          value={studentNotes}
          onChange={(event) => setStudentNotes(event.target.value)}
          placeholder="Contoh: Transfer dari BCA a.n. Hendra Santoso"
          className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-foreground-muted/70 focus:border-brand focus:outline-none"
        />
      </div>

      <div className="flex items-center justify-end gap-3 pt-1">
        <button
          type="submit"
          disabled={submitting || !selectedFile}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-55"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Mengirim Bukti...</span>
            </>
          ) : (
            <span>
              {latestRejected
                ? `Unggah Ulang Bukti SPP ${student.full_name}`
                : `Ajukan Pembayaran SPP ${student.full_name}`}
            </span>
          )}
        </button>
      </div>
    </form>
  );
}
