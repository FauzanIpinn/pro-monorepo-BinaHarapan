import { AlertCircle, CheckCircle2, Info, X, XCircle } from "lucide-react";

type AlertVariant = "info" | "success" | "warning" | "error";

interface AlertBannerProps {
  variant: AlertVariant;
  title?: string;
  message: string;
  onDismiss?: () => void;
  className?: string;
}

const VARIANT_STYLES: Record<
  AlertVariant,
  { container: string; iconColor: string; Icon: typeof Info }
> = {
  info: {
    container: "bg-slate-50 border-slate-200 text-slate-800",
    iconColor: "text-slate-600",
    Icon: Info,
  },
  success: {
    container: "bg-emerald-50 border-emerald-200 text-emerald-900",
    iconColor: "text-emerald-700",
    Icon: CheckCircle2,
  },
  warning: {
    container: "bg-amber-50 border-amber-200 text-amber-950",
    iconColor: "text-amber-700",
    Icon: AlertCircle,
  },
  error: {
    container: "bg-rose-50 border-rose-200 text-rose-950",
    iconColor: "text-rose-700",
    Icon: XCircle,
  },
};

export function AlertBanner({
  variant,
  title,
  message,
  onDismiss,
  className = "",
}: AlertBannerProps) {
  const { container, iconColor, Icon } = VARIANT_STYLES[variant];

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${container} ${className}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold leading-5">{title}</p>}
        <p className={title ? "mt-0.5 leading-5 opacity-90" : "leading-5"}>
          {message}
        </p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pesan"
          className="rounded-md p-1 opacity-70 transition-opacity hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
