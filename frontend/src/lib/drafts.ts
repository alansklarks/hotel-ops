/**
 * Work-in-progress form drafts.
 *
 * Dialogs that are closed by accident (backdrop click, Esc, Cancel, the X
 * button) must re-open with the same values the user had typed. Some forms
 * live in the page component (so they survive a close automatically), but
 * forms rendered inside a conditionally-mounted dialog are unmounted on
 * close. Persisting their values in sessionStorage bridges that gap:
 * the draft is restored when the same dialog (same signature) re-opens,
 * and cleared on a successful save or on an explicit Reset.
 */

const PREFIX = 'hotel-draft:';

interface StoredDraft<T> {
  values: T;
  signature: string;
}

export function loadDraft<T>(key: string): StoredDraft<T> | null {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDraft<T>;
    if (!parsed || typeof parsed !== 'object' || !('values' in parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDraft<T>(key: string, values: T, signature: string): void {
  try {
    const payload: StoredDraft<T> = { values, signature };
    sessionStorage.setItem(PREFIX + key, JSON.stringify(payload));
  } catch {
    /* storage unavailable (private mode / quota) — drafts are best-effort */
  }
}

export function clearDraft(key: string): void {
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

/** Stable signature for the context a draft belongs to, e.g. which
 *  reservation is being edited or which calendar slot was clicked. */
export function draftSignature(...parts: Array<string | number | undefined | null>): string {
  return parts.map((p) => (p === undefined || p === null ? '' : String(p))).join('|');
}
