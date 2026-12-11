import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationMeta } from "@/lib/types";

interface PaginationProps {
  meta: PaginationMeta;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

function getVisiblePages(current: number, last: number): Array<number | "ellipsis"> {
  if (last <= 7) {
    return Array.from({ length: last }, (_, i) => i + 1);
  }

  const pages: Array<number | "ellipsis"> = [1];

  if (current > 3) {
    pages.push("ellipsis");
  }

  const start = Math.max(2, current - 1);
  const end = Math.min(last - 1, current + 1);

  for (let p = start; p <= end; p++) {
    pages.push(p);
  }

  if (current < last - 2) {
    pages.push("ellipsis");
  }

  pages.push(last);
  return pages;
}

export function Pagination({ meta, onPageChange, disabled = false }: PaginationProps) {
  if (meta.total === 0) return null;

  const pages = getVisiblePages(meta.current_page, meta.last_page);

  return (
    <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-foreground-muted tabular-nums">
        Menampilkan <span className="font-medium text-foreground">{meta.from ?? 0}</span>–
        <span className="font-medium text-foreground">{meta.to ?? 0}</span> dari{" "}
        <span className="font-medium text-foreground">{meta.total}</span> data
      </p>

      {meta.last_page > 1 && (
        <nav aria-label="Navigasi halaman" className="flex items-center gap-1">
          <button
            type="button"
            disabled={disabled || meta.current_page <= 1}
            onClick={() => onPageChange(meta.current_page - 1)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Sebelumnya</span>
          </button>

          <div className="hidden items-center gap-1 sm:flex">
            {pages.map((item, idx) =>
              item === "ellipsis" ? (
                <span
                  key={`ellipsis-${idx}`}
                  className="px-2 text-xs text-foreground-muted"
                >
                  ...
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  disabled={disabled || item === meta.current_page}
                  onClick={() => onPageChange(item)}
                  aria-current={item === meta.current_page ? "page" : undefined}
                  className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-medium tabular-nums transition-colors ${
                    item === meta.current_page
                      ? "bg-brand text-white cursor-default"
                      : "border border-border bg-surface text-foreground hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-45"
                  }`}
                >
                  {item}
                </button>
              ),
            )}
          </div>

          <button
            type="button"
            disabled={disabled || meta.current_page >= meta.last_page}
            onClick={() => onPageChange(meta.current_page + 1)}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Berikutnya</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </nav>
      )}
    </div>
  );
}
