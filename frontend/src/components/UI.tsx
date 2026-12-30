import React from 'react';
import { Inbox, ChevronLeft, ChevronRight } from 'lucide-react';

export function SkeletonCard() {
  return (
    <div className="erp-card p-5 animate-pulse space-y-3">
      <div className="h-3 w-24 rounded bg-slate-500/20" />
      <div className="h-7 w-36 rounded bg-slate-500/20" />
      <div className="h-3 w-44 rounded bg-slate-500/15" />
    </div>
  );
}

export function EmptyState({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="py-12 px-4 text-center flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
      <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
        <Inbox className="w-6 h-6" />
      </div>
      <div className="font-semibold text-[var(--text-primary)] text-sm">{title}</div>
      {subtitle && <div className="text-xs max-w-xs">{subtitle}</div>}
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="erp-card max-w-md w-full p-6 space-y-4">
        <h3 className="text-lg font-bold">{title}</h3>
        <p className="text-sm text-[var(--text-secondary)]">{message}</p>
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onCancel} className="erp-btn-ghost">Cancel</button>
          <button onClick={onConfirm} className="erp-btn-primary">{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 pt-3 text-xs text-[var(--text-muted)]">
      <button
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        className="erp-btn-ghost py-1 px-2 disabled:opacity-40"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>
      <span>Page <strong className="text-[var(--text-primary)]">{page}</strong> of {totalPages}</span>
      <button
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        className="erp-btn-ghost py-1 px-2 disabled:opacity-40"
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
