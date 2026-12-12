import { describe, expect, it } from 'vitest';
import { addDaysISO, money, nightsBetween, parseISODate, toISODate } from '@/lib/utils';

describe('utils', () => {
  it('formats money with two decimals', () => {
    expect(money(264)).toContain('264.00');
    expect(money(null)).toContain('0.00');
  });

  it('counts nights excluding checkout day', () => {
    expect(nightsBetween('2026-01-01', '2026-01-03')).toBe(2);
  });

  it('parses ISO dates as local calendar dates and rejects invalid ones', () => {
    const d = parseISODate('2026-12-25');
    expect(d && toISODate(d)).toBe('2026-12-25');
    expect(parseISODate('2026-02-31')).toBeNull();
    expect(parseISODate('')).toBeNull();
    expect(parseISODate('25/12/2026')).toBeNull();
  });

  it('adds days across month and year boundaries', () => {
    expect(addDaysISO('2026-12-25', 1)).toBe('2026-12-26');
    expect(addDaysISO('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysISO('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysISO('', 1)).toBe('');
  });
});
