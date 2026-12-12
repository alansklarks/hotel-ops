import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Guest } from '@/lib/api';
import { cn } from '@/lib/utils';

export function guestDisplayName(g: Pick<Guest, 'firstName' | 'lastName'>): string {
  return `${g.firstName} ${g.lastName}`;
}

interface GuestPickerProps {
  guests?: Guest[];
  loading?: boolean;
  /** Selected guest id as a string ('' when none). */
  value: string;
  onChange: (guestId: string) => void;
  placeholder?: string;
  id?: string;
}

/**
 * Text input with autocomplete: typing filters guests by name, email or
 * phone and shows them in a dropdown; picking one sets the guest id.
 * Typing anything that is not the selected guest clears the selection, so
 * the underlying id field stays consistent with the visible text.
 */
export default function GuestPicker({ guests, loading, value, onChange, placeholder = 'Search guest by name, email or phone…', id }: GuestPickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => (guests ?? []).find((g) => String(g.id) === value), [guests, value]);

  // Displayed text: while unfocused it is derived from the selected guest,
  // so external changes (edit pre-fill, restored draft, guests finishing
  // loading) show up automatically. While focused the user's typed text wins.
  const displayValue = focused || !selected ? query : guestDisplayName(selected);

  // If the selection is cleared from outside (form reset) while a previously
  // picked guest's full name is still in the text box, clear it — unless the
  // user is actively typing in this input.
  useEffect(() => {
    if (value || document.activeElement === inputRef.current) return;
    setQuery((prev) => ((guests ?? []).some((g) => guestDisplayName(g) === prev) ? '' : prev));
  }, [value, guests]);

  const filtered = useMemo(() => {
    const all = guests ?? [];
    const q = query.trim().toLowerCase();
    if (!q || (selected && q === guestDisplayName(selected).toLowerCase())) return all;
    return all.filter(
      (g) =>
        guestDisplayName(g).toLowerCase().includes(q) ||
        (g.email ?? '').toLowerCase().includes(q) ||
        (g.phone ?? '').toLowerCase().includes(q),
    );
  }, [guests, query, selected]);

  const pick = (g: Guest) => {
    setQuery(guestDisplayName(g));
    setOpen(false);
    onChange(String(g.id));
    inputRef.current?.blur();
  };

  const onType = (text: string) => {
    setQuery(text);
    setOpen(true);
    if (selected && text !== guestDisplayName(selected)) onChange('');
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder={placeholder}
        value={displayValue}
        onChange={(e) => onType(e.target.value)}
        onFocus={() => {
          setFocused(true);
          setOpen(true);
          if (selected) setQuery(guestDisplayName(selected));
        }}
        onBlur={() => {
          setFocused(false);
          window.setTimeout(() => setOpen(false), 150);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
          if (e.key === 'Enter' && open && filtered.length === 1) {
            e.preventDefault();
            pick(filtered[0]);
          }
        }}
        className={cn(
          'flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-1 pr-8 text-sm shadow-sm transition-colors placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900',
          open && 'rounded-b-none',
        )}
      />
      <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-slate-400" />
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 max-h-56 overflow-y-auto rounded-b-md border border-t-0 border-slate-300 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {loading && <p className="px-3 py-2 text-sm text-slate-500">Loading guests…</p>}
          {!loading && filtered.length === 0 && (
            <p className="px-3 py-2 text-sm text-slate-500">
              {query.trim() ? `No guests match “${query.trim()}”.` : 'No guests yet — register a guest first.'}
            </p>
          )}
          {filtered.map((g) => (
            <button
              key={g.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                pick(g);
              }}
              className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <span className="font-medium">
                {guestDisplayName(g)}
                {g.returningGuest && <span className="ml-1 text-amber-500" title="Returning guest">★</span>}
              </span>
              {(g.email || g.phone) && (
                <span className="block text-xs text-slate-500">{[g.email, g.phone].filter(Boolean).join(' · ')}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
