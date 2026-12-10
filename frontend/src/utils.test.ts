import { describe, expect, it } from 'vitest';
import { money, nightsBetween } from '@/lib/utils';

describe('utils', () => {
  it('formats money with two decimals', () => {
    expect(money(264)).toContain('264.00');
    expect(money(null)).toContain('0.00');
  });

  it('counts nights excluding checkout day', () => {
    expect(nightsBetween('2026-01-01', '2026-01-03')).toBe(2);
  });
});
