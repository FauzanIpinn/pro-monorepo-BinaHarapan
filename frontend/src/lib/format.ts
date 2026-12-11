import type { UserRole } from "./types";

const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatBillingPeriod(period: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return period;

  const year = match[1];
  const monthIndex = Number.parseInt(match[2], 10) - 1;
  const monthName = MONTHS_ID[monthIndex];

  return monthName ? `${monthName} ${year}` : period;
}

export function getCurrentBillingPeriod(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function getBillingPeriodOptions(
  monthsBack = 6,
  monthsForward = 3,
): Array<{ value: string; label: string }> {
  const now = new Date();
  const options: Array<{ value: string; label: string }> = [];

  for (let offset = monthsForward; offset >= -monthsBack; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    options.push({
      value,
      label: formatBillingPeriod(value),
    });
  }

  return options;
}

export function formatPaymentMethod(method: string | null | undefined): string {
  switch (method) {
    case "bank_transfer":
      return "Transfer Bank";
    case "e_wallet":
      return "E-Wallet";
    case "cash":
      return "Tunai";
    default:
      return method || "—";
  }
}

export function roleHomePath(role: UserRole): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "treasurer":
      return "/treasurer";
    case "parent":
    default:
      return "/parent";
  }
}
