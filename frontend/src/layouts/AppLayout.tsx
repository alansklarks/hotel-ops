import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BedDouble, Bell, Building2, CalendarDays, CreditCard, HelpCircle, LayoutDashboard,
  LogOut, Moon, Search, Settings as SettingsIcon, Sparkles, Sun, Users, Wrench, ClipboardList,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/Modal';

const NAV: Array<{ section?: string; to: string; label: string; icon: React.ElementType }> = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { section: 'FRONT DESK', to: '/reservations', label: 'Reservations', icon: ClipboardList },
  { to: '/guests', label: 'Guests', icon: Users },
  { to: '/front-desk', label: 'Check-in / Check-out', icon: BedDouble },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { section: 'HOTEL OPERATIONS', to: '/rooms', label: 'Rooms', icon: Building2 },
  { to: '/housekeeping', label: 'Housekeeping', icon: Sparkles },
  { to: '/maintenance', label: 'Maintenance', icon: Wrench },
  { section: 'FINANCIAL', to: '/payments', label: 'Payments & Invoices', icon: CreditCard },
  { section: 'ADMINISTRATION', to: '/reports', label: 'Reports', icon: LayoutDashboard },
];

interface NotificationItem { id: number; type?: string; title: string; message?: string; read: boolean; createdAt: string }

function GlobalSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const results = useQuery({
    queryKey: ['global-search', q],
    queryFn: async () => {
      const [guests, rooms, reservations] = await Promise.all([
        api.get<Array<{ id: number; firstName: string; lastName: string }>>(`/guests?q=${encodeURIComponent(q)}`),
        api.get<Array<{ id: number; roomNumber: string }>>('/rooms'),
        api.get<Array<{ id: number; guestName: string }>>('/reservations'),
      ]);
      return { guests: guests.slice(0, 5), rooms: rooms.filter((r) => r.roomNumber.includes(q)).slice(0, 5), reservations: reservations.filter((r) => r.guestName.toLowerCase().includes(q.toLowerCase())).slice(0, 5) };
    },
    enabled: open && q.trim().length >= 2,
  });

  const go = (path: string) => { setOpen(false); setQ(''); navigate(path); };

  return (
    <div className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
      <Input ref={inputRef} className="pl-9" placeholder="Search guests, rooms, reservations… (Ctrl+K)"
        value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 200)} />
      {open && q.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-11 z-40 max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {results.isLoading && <p className="px-4 py-3 text-sm text-slate-500">Searching…</p>}
          {results.data?.guests.map((g) => (
            <button key={`g${g.id}`} onMouseDown={() => go(`/guests/${g.id}`)} className="block w-full px-4 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800">
              👤 {g.firstName} {g.lastName} <span className="text-slate-400">(guest)</span>
            </button>
          ))}
          {results.data?.rooms.map((r) => (
            <button key={`r${r.id}`} onMouseDown={() => go(`/rooms/${r.id}`)} className="block w-full px-4 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800">
              🚪 Room {r.roomNumber}
            </button>
          ))}
          {results.data?.reservations.map((r) => (
            <button key={`res${r.id}`} onMouseDown={() => go(`/reservations?highlight=${r.id}`)} className="block w-full px-4 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800">
              📋 Reservation #{r.id} — {r.guestName}
            </button>
          ))}
          {results.data && results.data.guests.length + results.data.rooms.length + results.data.reservations.length === 0 && (
            <p className="px-4 py-3 text-sm text-slate-500">No matches for “{q}”.</p>
          )}
        </div>
      )}
    </div>
  );
}

function NotificationsBell() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<NotificationItem[]>('/notifications'),
    refetchInterval: 60_000,
  });
  const unread = notifications.data?.filter((n) => !n.read) ?? [];

  const markRead = useMutation({
    mutationFn: (id: number) => api.post(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const markAll = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  return (
    <div className="relative">
      <Button variant="ghost" size="icon" onClick={() => setOpen((o) => !o)} aria-label="Notifications">
        <Bell />
        {unread.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread.length}
          </span>
        )}
      </Button>
      {open && (
        <div className="absolute right-0 top-11 z-40 w-80 rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b px-4 py-2 dark:border-slate-800">
            <span className="text-sm font-semibold">Notifications</span>
            {unread.length > 0 && <Button size="sm" variant="ghost" onClick={() => markAll.mutate()}>Mark all read</Button>}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {notifications.data?.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">No notifications.</p>}
            {notifications.data?.map((n) => (
              <button key={n.id} onClick={() => markRead.mutate(n.id)} className="block w-full px-4 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800">
                <span className={n.read ? 'text-slate-500' : 'font-medium'}>{n.title}</span>
                {n.message && <span className="block text-xs text-slate-400">{n.message}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AppLayout() {
  const navigate = useNavigate();
  const { username, role, displayName, theme, setTheme, clear } = useAuthStore();
  const [helpOpen, setHelpOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === 'c') { e.preventDefault(); navigate('/front-desk?tab=check-in'); }
      else if (mod && e.shiftKey && e.key.toLowerCase() === 'o') { e.preventDefault(); navigate('/front-desk?tab=check-out'); }
      else if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); navigate('/reservations?new=1'); }
      else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); navigate('/dashboard'); }
      else if (mod && e.key.toLowerCase() === 'r') { e.preventDefault(); navigate('/reservations'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  async function logout() {
    try { await api.post('/auth/logout'); } catch { /* token discard is enough */ }
    clear();
    navigate('/login', { replace: true });
    toast.success('Signed out');
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-4 dark:border-slate-800">
        <Building2 className="h-6 w-6 text-blue-600" />
        <div>
          <p className="text-sm font-bold leading-tight">HOTEL MANAGEMENT</p>
          <p className="text-[11px] text-slate-400">Front desk · v1.0.0</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {NAV.map((item) => (
          <div key={item.to}>
            {item.section && <p className="mb-1 mt-4 px-2 text-[10px] font-bold tracking-widest text-slate-400">{item.section}</p>}
            <NavLink to={item.to} onClick={() => setMobileOpen(false)}
              className={({ isActive }) => cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium',
                isActive ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
              )}>
              <item.icon className="h-4 w-4" /> {item.label}
            </NavLink>
          </div>
        ))}
      </nav>
      <div className="border-t border-slate-200 px-2 py-3 dark:border-slate-800">
        <NavLink to="/settings" onClick={() => setMobileOpen(false)}
          className={({ isActive }) => cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium', isActive ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800')}>
          <SettingsIcon className="h-4 w-4" /> Settings
        </NavLink>
        <button onClick={() => setHelpOpen(true)} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
          <HelpCircle className="h-4 w-4" /> Help &amp; shortcuts
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-64 bg-white dark:bg-slate-900">{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Menu">☰</Button>
          <GlobalSearch />
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Toggle theme"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? <Sun /> : <Moon />}
            </Button>
            <NotificationsBell />
            <div className="ml-2 hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight">{displayName ?? username}</p>
              <p className="text-[11px] leading-tight text-slate-400">{role}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={logout} aria-label="Sign out"><LogOut /></Button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      <Modal open={helpOpen} title="Help & keyboard shortcuts" onClose={() => setHelpOpen(false)} hideReset>
        <dl className="space-y-2 text-sm">
          {[
            ['Ctrl+K', 'Global search (guests, rooms, reservations)'],
            ['Ctrl+N', 'New reservation'],
            ['Ctrl+D', 'Dashboard'],
            ['Ctrl+R', 'Reservations'],
            ['Ctrl+Shift+C', 'Check-in'],
            ['Ctrl+Shift+O', 'Check-out'],
            ['Esc', 'Close dialog'],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt><kbd className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800">{k}</kbd></dt>
              <dd className="text-slate-600 dark:text-slate-300">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm text-slate-500">
          Core workflow: Room setup → Guest registration → Reservation → Calendar assignment → Check-in → Active stay → Payment/check-out → Housekeeping → Inspection → Room available.
          The desktop window minimizes to the tray on close (configurable in the native tray Settings window); use Exit from the tray to quit fully.
        </p>
      </Modal>
    </div>
  );
}
