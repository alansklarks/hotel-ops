import * as React from 'react';
import { cn } from '@/lib/utils';

const STATUS_STYLES: Record<string, string> = {
  AVAILABLE: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  INSPECTED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  CLEAN: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300',
  OCCUPIED: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  CHECKED_IN: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  ACTIVE: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  RESERVED: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  CONFIRMED: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  PENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  DIRTY: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  CLEANING: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  MAINTENANCE: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  OUT_OF_SERVICE: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  CANCELLED: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  CHECKED_OUT: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  COMPLETED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  PAID: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  UNPAID: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  PARTIALLY_PAID: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
};

export function StatusBadge({ status, className }: { status?: string | null; className?: string }) {
  const s = status ?? '—';
  return (
    <span className={cn(
      'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
      STATUS_STYLES[s] ?? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      className,
    )}>
      {s.replace(/_/g, ' ')}
    </span>
  );
}

export function Badge({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium dark:bg-slate-800', className)} {...props} />;
}
