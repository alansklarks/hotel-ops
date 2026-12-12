import { describe, expect, it } from 'vitest';
import { DEFAULT_STARTUP_PAGE, isStartupPage, resolveStartupPage, startupPageLabel } from '@/lib/routes';

describe('startup page resolution', () => {
  it('accepts every top-level page', () => {
    for (const path of ['/dashboard', '/reservations', '/front-desk', '/calendar', '/rooms', '/guests', '/housekeeping', '/maintenance', '/payments', '/reports', '/settings']) {
      expect(isStartupPage(path)).toBe(true);
      expect(resolveStartupPage(path)).toBe(path);
    }
  });

  it('falls back to the dashboard for missing/invalid values', () => {
    expect(resolveStartupPage(null)).toBe(DEFAULT_STARTUP_PAGE);
    expect(resolveStartupPage(undefined)).toBe(DEFAULT_STARTUP_PAGE);
    expect(resolveStartupPage('')).toBe(DEFAULT_STARTUP_PAGE);
    expect(resolveStartupPage('/login')).toBe(DEFAULT_STARTUP_PAGE);
    expect(resolveStartupPage('/rooms/12')).toBe(DEFAULT_STARTUP_PAGE);
    expect(resolveStartupPage('https://evil.example/phish')).toBe(DEFAULT_STARTUP_PAGE);
    expect(isStartupPage(42)).toBe(false);
  });

  it('trims surrounding whitespace', () => {
    expect(resolveStartupPage('  /calendar  ')).toBe('/calendar');
  });

  it('labels known pages and defaults the rest to Dashboard', () => {
    expect(startupPageLabel('/front-desk')).toBe('Check-in / Check-out');
    expect(startupPageLabel('/unknown')).toBe('Dashboard');
    expect(startupPageLabel()).toBe('Dashboard');
  });
});
