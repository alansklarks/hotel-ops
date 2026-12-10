import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'system' | 'light' | 'dark';

interface AuthState {
  token: string | null;
  username: string | null;
  role: string | null;
  displayName: string | null;
  theme: Theme;
  setSession: (s: { token: string; username: string; role: string; displayName?: string }) => void;
  clear: () => void;
  setTheme: (t: Theme) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      username: null,
      role: null,
      displayName: null,
      theme: 'system',
      setSession: (s) => set({ token: s.token, username: s.username, role: s.role, displayName: s.displayName ?? s.username }),
      clear: () => set({ token: null, username: null, role: null, displayName: null }),
      setTheme: (theme) => set({ theme }),
    }),
    { name: 'hotel-auth' },
  ),
);

export function applyTheme(theme: Theme) {
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const dark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', dark);
}
