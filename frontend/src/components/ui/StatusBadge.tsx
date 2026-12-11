import { CheckCircle2, Clock, XCircle } from "lucide-react";
import type { PaymentStatus } from "@/lib/types";

interface StatusBadgeProps {
  status: PaymentStatus;
  className?: string;
}

const STATUS_CONFIG: Record<
  PaymentStatus,
  { label: string; classes: string; Icon: typeof CheckCircle2 }
> = {
  verified: {
    label: "Lunas",
    classes: "bg-emerald-50 text-emerald-800 border-emerald-200",
    Icon: CheckCircle2,
  },
  pending: {
    label: "Menunggu Verifikasi",
    classes: "bg-amber-50 text-amber-800 border-amber-200",
    Icon: Clock,
  },
  rejected: {
    label: "Ditolak",
    classes: "bg-rose-50 text-rose-800 border-rose-200",
    Icon: XCircle,
  },
};

export function StatusBadge({ status, className = "" }: StatusBadgeProps) {
  const { label, classes, Icon } = STATUS_CONFIG[status] ?? STATUS_CONFIG.pending;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${classes} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
