import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn, formatDate, parseISODate, toISODate } from '@/lib/utils';

interface DatePickerProps {
  /** Selected date as YYYY-MM-DD ('' when none). */
  value: string;
  onChange: (isoDate: string) => void;
  /** Inclusive bounds as YYYY-MM-DD; days outside are disabled. */
  min?: string;
  max?: string;
  placeholder?: string;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/**
 * Input-styled field with a built-in calendar datepicker popup.
 *
 * A custom picker is used instead of `<input type="date">` because the
 * desktop app renders inside a JavaFX WebView, where native date inputs
 * have no calendar popup. Clicking the field opens a month calendar with
 * previous/next navigation; selecting a day sets the value as YYYY-MM-DD.
 */
export default function DatePicker({ value, onChange, min, max, placeholder = 'DD/MM/YYYY' }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const d = parseISODate(value) ?? new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1, 12);
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Close on outside click / Escape while open.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Stop the enclosing Modal's Escape-to-close handler: Escape here
        // should close only the calendar, not the whole dialog.
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const cells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const first = new Date(year, month, 1, 12);
    const offset = (first.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const total = Math.ceil((offset + daysInMonth) / 7) * 7;
    const today = toISODate(new Date());
    return Array.from({ length: total }, (_, i) => {
      const day = i - offset + 1;
      if (day < 1 || day > daysInMonth) return null;
      const iso = toISODate(new Date(year, month, day, 12));
      return {
        iso,
        day,
        selected: iso === value,
        isToday: iso === today,
        disabled: Boolean((min && iso < min) || (max && iso > max)),
      };
    });
  }, [viewMonth, value, min, max]);

  const shiftMonth = (delta: number) =>
    setViewMonth((v) => new Date(v.getFullYear(), v.getMonth() + delta, 1, 12));

  const openPicker = () => {
    const d = parseISODate(value) ?? new Date();
    setViewMonth(new Date(d.getFullYear(), d.getMonth(), 1, 12));
    setOpen(true);
  };

  const pick = (iso: string) => {
    onChange(iso);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const clear = () => {
    onChange('');
    setOpen(false);
    buttonRef.current?.focus();
  };

  const navBtn =
    'flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100';

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Open calendar"
        onClick={() => (open ? setOpen(false) : openPicker())}
        className={cn(
          'flex h-9 w-full items-center justify-between rounded-md border border-slate-300 bg-white px-3 py-1 text-left text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900',
          value ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400',
        )}
      >
        <span>{value ? formatDate(value) : placeholder}</span>
        <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choose date"
          className="absolute left-0 top-full z-40 mt-1 w-[284px] rounded-lg border border-slate-300 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <button type="button" className={navBtn} aria-label="Previous month" onClick={() => shiftMonth(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-medium">
              {viewMonth.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
            </span>
            <button type="button" className={navBtn} aria-label="Next month" onClick={() => shiftMonth(1)}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400">
            {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((c, i) =>
              c === null ? (
                <span key={`empty-${i}`} />
              ) : (
                <button
                  key={c.iso}
                  type="button"
                  disabled={c.disabled}
                  aria-label={formatDate(c.iso)}
                  aria-selected={c.selected}
                  onClick={() => pick(c.iso)}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-md text-sm transition-colors',
                    c.selected
                      ? 'bg-blue-600 font-semibold text-white hover:bg-blue-600'
                      : 'text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent dark:text-slate-200 dark:hover:bg-slate-800 dark:disabled:hover:bg-transparent',
                    c.isToday && !c.selected && 'font-semibold ring-1 ring-blue-500',
                  )}
                >
                  {c.day}
                </button>
              ),
            )}
          </div>

          {value && (
            <div className="mt-2 flex justify-end border-t border-slate-200 pt-2 dark:border-slate-800">
              <button type="button" onClick={clear} className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100">
                Clear date
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
