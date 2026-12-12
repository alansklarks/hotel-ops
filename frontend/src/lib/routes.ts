/**
 * Top-level pages a user can pick as their startup (landing) page after
 * login. Mirrors the sidebar navigation in `layouts/AppLayout.tsx` and
 * the backend allow-list in `StartupPages.java` — keep them in sync.
 * Detail routes (/rooms/:id, /guests/:id) are excluded on purpose: a
 * startup page must be a stable page that exists without an id.
 */
export const DEFAULT_STARTUP_PAGE = '/dashboard';

export const STARTUP_PAGES: Array<{ path: string; label: string }> = [
  { path: '/dashboard', label: 'Dashboard' },
  { path: '/reservations', label: 'Reservations' },
  { path: '/front-desk', label: 'Check-in / Check-out' },
  { path: '/calendar', label: 'Calendar' },
  { path: '/rooms', label: 'Rooms' },
  { path: '/guests', label: 'Guests' },
  { path: '/housekeeping', label: 'Housekeeping' },
  { path: '/maintenance', label: 'Maintenance' },
  { path: '/payments', label: 'Payments & Invoices' },
  { path: '/reports', label: 'Reports' },
  { path: '/settings', label: 'Settings' },
];

const ALLOWED = new Set(STARTUP_PAGES.map((p) => p.path));

export function isStartupPage(value: unknown): value is string {
  return typeof value === 'string' && ALLOWED.has(value.trim());
}

/**
 * Lenient resolution for values coming from storage/the server: anything
 * missing or unknown (e.g. a legacy local value) falls back to the
 * dashboard instead of redirecting to a route that does not exist.
 */
export function resolveStartupPage(value?: string | null): string {
  return isStartupPage(value) ? value.trim() : DEFAULT_STARTUP_PAGE;
}

export function startupPageLabel(path?: string | null): string {
  return STARTUP_PAGES.find((p) => p.path === resolveStartupPage(path))?.label ?? 'Dashboard';
}
