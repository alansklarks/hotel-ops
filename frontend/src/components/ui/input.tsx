import * as React from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900',
        className,
      )}
      {...props}
    />
  ),
);
Select.displayName = 'Select';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-[70px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

interface NumberStepperProps {
  value: number | string;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  /** e.g. "adults" — used for aria-labels on the +/- buttons. */
  label?: string;
  className?: string;
  id?: string;
}

/** Numeric input with decrement/increment buttons (adults, children, …). */
export function NumberStepper({ value, onChange, min = 0, max = 99, label, className, id }: NumberStepperProps) {
  const num = typeof value === 'string' ? Number(value) : value;
  const current = Number.isFinite(num) ? num : min;
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const btn =
    'flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800';
  return (
    <div className={cn('flex items-stretch gap-1.5', className)}>
      <button
        type="button"
        className={btn}
        disabled={current <= min}
        aria-label={label ? `Decrease ${label}` : 'Decrease'}
        onClick={() => onChange(clamp(current - 1))}
      >
        <Minus className="h-4 w-4" />
      </button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={Number.isFinite(num) ? num : ''}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (e.target.value === '') onChange(min);
          else if (Number.isFinite(n)) onChange(clamp(n));
        }}
        className="flex h-9 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1 text-center text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900"
        aria-label={label}
      />
      <button
        type="button"
        className={btn}
        disabled={current >= max}
        aria-label={label ? `Increase ${label}` : 'Increase'}
        onClick={() => onChange(clamp(current + 1))}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('text-sm font-medium text-slate-700 dark:text-slate-300', className)} {...props} />;
}
