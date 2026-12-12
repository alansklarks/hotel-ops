import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { DEFAULT_STARTUP_PAGE, resolveStartupPage } from '@/lib/routes';

/**
 * Storage for the persisted auth store that can never break login.
 *
 * zustand's default storage is `createJSONStorage(() => window.localStorage)`,
 * which captures whatever `window.localStorage` is at startup. In the
 * JavaFX WebView `window.localStorage` can be `null` (e.g. after the app
 * crashed and its WebKit storage backend failed to initialise) — that does
 * not throw, so the capture succeeds with a null storage and every later
 * `setItem` throws `null is not an object (evaluating 'r.setItem')` from
 * inside `setSession`, making login impossible. Resolve the real
 * localStorage lazily on each call, swallow access errors, and fall back
 * to an in-memory map so the session/theme still work for this run.
 */
const memoryFallback = new Map<string, string>();

function browserLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Exported so other persisted stores (e.g. UI prefs) get the same
 *  null/throwing-localStorage protection in the JavaFX WebView. */
export const safeStorage: StateStorage = {
  getItem(name) {
    try {
      const value = browserLocalStorage()?.getItem(name);
      if (value != null) return value;
    } catch {
      /* fall through to the in-memory copy */
    }
    return memoryFallback.get(name) ?? null;
  },
  setItem(name, value) {
    memoryFallback.set(name, value);
    try {
      browserLocalStorage()?.setItem(name, value);
    } catch {
      /* storage unavailable/quota/corrupt — the in-memory copy still applies */
    }
  },
  removeItem(name) {
    memoryFallback.delete(name);
    try {
      browserLocalStorage()?.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};

export type Theme = 'system' | 'light' | 'dark';

interface AuthState {
  token: string | null;
  username: string | null;
  role: string | null;
  displayName: string | null;
  theme: Theme;
  /** Per-user landing page after login (server-side account setting). */
  startupPage: string;
  setSession: (s: { token: string; username: string; role: string; displayName?: string; startupPage?: string }) => void;
  clear: () => void;
  setTheme: (t: Theme) => void;
  setStartupPage: (page: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      username: null,
      role: null,
      displayName: null,
      theme: 'system',
      startupPage: DEFAULT_STARTUP_PAGE,
      setSession: (s) => set({
        token: s.token, username: s.username, role: s.role,
        displayName: s.displayName ?? s.username,
        startupPage: resolveStartupPage(s.startupPage),
      }),
      // Theme/sidebar prefs intentionally survive sign-out (device-level);
      // the startup page is account-specific, so never carry it over to
      // the next user of this device before their login response arrives.
      clear: () => set({ token: null, username: null, role: null, displayName: null, startupPage: DEFAULT_STARTUP_PAGE }),
      setTheme: (theme) => set({ theme }),
      setStartupPage: (startupPage) => set({ startupPage: resolveStartupPage(startupPage) }),
    }),
    { name: 'hotel-auth', storage: createJSONStorage(() => safeStorage) },
  ),
);

export function applyTheme(theme: Theme) {
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const dark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', dark);
}
