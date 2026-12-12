import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDraft, draftSignature, loadDraft, saveDraft } from '@/lib/drafts';
import { dateFormatHint } from '@/lib/utils';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

describe('drafts', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('round-trips values with their signature', () => {
    saveDraft('reservation-1', { adults: 2, notes: 'late arrival' }, 'edit|1');
    expect(loadDraft('reservation-1')).toEqual({ values: { adults: 2, notes: 'late arrival' }, signature: 'edit|1' });
  });

  it('returns null for missing or cleared drafts', () => {
    expect(loadDraft('nope')).toBeNull();
    saveDraft('k', { a: 1 }, 's');
    clearDraft('k');
    expect(loadDraft('k')).toBeNull();
  });

  it('builds signatures that distinguish contexts', () => {
    expect(draftSignature('edit', 1)).not.toBe(draftSignature('edit', 2));
    expect(draftSignature('new', 5, '2026-01-01', '2026-01-03')).toBe('new|5|2026-01-01|2026-01-03');
    expect(draftSignature('new', undefined)).toBe('new|');
  });

  it('degrades to no draft when storage throws', () => {
    vi.stubGlobal('sessionStorage', {
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('blocked'); },
      removeItem() { throw new Error('blocked'); },
    });
    expect(() => saveDraft('k', { a: 1 }, 's')).not.toThrow();
    expect(loadDraft('k')).toBeNull();
    expect(() => clearDraft('k')).not.toThrow();
  });
});

describe('dateFormatHint', () => {
  it('shows the format placeholder when empty', () => {
    expect(dateFormatHint('')).toContain('DD/MM/YYYY');
    expect(dateFormatHint(null)).toContain('DD/MM/YYYY');
  });

  it('shows the formatted selected date when set', () => {
    const hint = dateFormatHint('2026-12-25');
    expect(hint).toContain('DD/MM/YYYY');
    expect(hint).toContain('25 Dec 2026');
  });
});
