'use client';

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

/** Previous / next control with an "x-y of total" summary. Renders nothing for a single page. */
export default function Pagination({ page, totalPages, total, pageSize, onPageChange, disabled }: PaginationProps) {
  if (totalPages <= 1) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const buttonClass = 'btn btn-secondary btn-sm';

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-app-border bg-app-surface px-4 py-3">
      <p className="text-xs text-gray-500 tabular-nums">
        Showing <span className="font-medium text-gray-800">{from}–{to}</span> of {total}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={buttonClass}
          onClick={() => onPageChange(page - 1)}
          disabled={disabled || page <= 1}
        >
          Previous
        </button>
        <span className="px-1 text-xs text-gray-500 tabular-nums" aria-current="page">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          className={buttonClass}
          onClick={() => onPageChange(page + 1)}
          disabled={disabled || page >= totalPages}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
