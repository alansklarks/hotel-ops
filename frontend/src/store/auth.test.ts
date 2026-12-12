import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type AuthModule = typeof import('@/store/auth');

/**
 * Regression test: in the JavaFX WebView, `window.localStorage` can be
 * `null` (e.g. after the app crashed and its WebKit storage backend failed
 * to initialise). zustand's default persist storage captured that null and
 * then threw `null is not an object (evaluating 'r.setItem')` inside
 * `setSession`, making login impossible. The store must stay usable with
 * null, throwing, or missing storage.
 */
describe('auth store persistence', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function loadStore(): Promise<AuthModule['useAuthStore']> {
    const mod = await import('@/store/auth');
    return mod.useAuthStore;
  }

  it('login (setSession) does not throw when window.localStorage is null', async () => {
    vi.stubGlobal('window', { localStorage: null });
    const useAuthStore = await loadStore();

    expect(() => useAuthStore.getState().setSession({ token: 'tok-1', username: 'admin', role: 'ADMIN' })).not.toThrow();
    expect(useAuthStore.getState().token).toBe('tok-1');

    expect(() => useAuthStore.getState().setTheme('dark')).not.toThrow();
    expect(useAuthStore.getState().theme).toBe('dark');

    expect(() => useAuthStore.getState().clear()).not.toThrow();
    expect(useAuthStore.getState().token).toBeNull();
  });

  it('login does not throw when accessing localStorage throws', async () => {
    const throwingWindow: Record<string, unknown> = {};
    Object.defineProperty(throwingWindow, 'localStorage', {
      get() { throw new Error('storage blocked'); },
    });
    vi.stubGlobal('window', throwingWindow);
    const useAuthStore = await loadStore();

    expect(() => useAuthStore.getState().setSession({ token: 'tok-2', username: 'admin', role: 'ADMIN' })).not.toThrow();
    expect(useAuthStore.getState().token).toBe('tok-2');
  });

  it('login does not throw when setItem itself throws (quota/corrupt storage)', async () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => null,
        setItem: () => { throw new Error('QuotaExceeded'); },
        removeItem: () => {},
      },
    });
    const useAuthStore = await loadStore();

    expect(() => useAuthStore.getState().setSession({ token: 'tok-3', username: 'admin', role: 'ADMIN' })).not.toThrow();
    expect(useAuthStore.getState().token).toBe('tok-3');
  });

  it('stores the per-user startup page from login, sanitized', async () => {
    vi.stubGlobal('window', { localStorage: null });
    const useAuthStore = await loadStore();

    // No startup page in the login payload -> dashboard default.
    expect(useAuthStore.getState().startupPage).toBe('/dashboard');

    useAuthStore.getState().setSession({ token: 'tok-p1', username: 'housekeeper', role: 'HOUSEKEEPING', startupPage: '/housekeeping' });
    expect(useAuthStore.getState().startupPage).toBe('/housekeeping');

    // A stale/foreign value must not strand the next user on a bad route.
    useAuthStore.getState().setSession({ token: 'tok-p2', username: 'admin', role: 'ADMIN', startupPage: '/rooms/12' });
    expect(useAuthStore.getState().startupPage).toBe('/dashboard');

    useAuthStore.getState().setStartupPage('/reports');
    expect(useAuthStore.getState().startupPage).toBe('/reports');
    useAuthStore.getState().setStartupPage('/nope');
    expect(useAuthStore.getState().startupPage).toBe('/dashboard');
  });

  it('clear() resets the startup page but keeps device prefs (theme)', async () => {
    vi.stubGlobal('window', { localStorage: null });
    const useAuthStore = await loadStore();

    useAuthStore.getState().setSession({ token: 'tok-p3', username: 'receptionist', role: 'RECEPTIONIST', startupPage: '/front-desk' });
    useAuthStore.getState().setTheme('dark');
    useAuthStore.getState().clear();

    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().startupPage).toBe('/dashboard');
    expect(useAuthStore.getState().theme).toBe('dark');
  });

  it('persists to localStorage when it is available', async () => {
    const backing = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => backing.get(k) ?? null,
        setItem: (k: string, v: string) => { backing.set(k, v); },
        removeItem: (k: string) => { backing.delete(k); },
      },
    });
    const useAuthStore = await loadStore();

    useAuthStore.getState().setSession({ token: 'tok-4', username: 'admin', role: 'ADMIN' });

    const raw = backing.get('hotel-auth');
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw as string).state.token).toBe('tok-4');
  });
});
