import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { resolveStartupPage } from '@/lib/routes';
import { applyTheme, useAuthStore } from '@/store/auth';
import { useToastStore } from '@/store/toast';
import AppLayout from '@/layouts/AppLayout';
import LoginPage from '@/pages/LoginPage';
import DashboardPage from '@/pages/DashboardPage';
import RoomsPage from '@/pages/RoomsPage';
import RoomDetailPage from '@/pages/RoomDetailPage';
import GuestsPage from '@/pages/GuestsPage';
import GuestDetailPage from '@/pages/GuestDetailPage';
import ReservationsPage from '@/pages/ReservationsPage';
import CalendarPage from '@/pages/CalendarPage';
import FrontDeskPage from '@/pages/FrontDeskPage';
import HousekeepingPage from '@/pages/HousekeepingPage';
import MaintenancePage from '@/pages/MaintenancePage';
import PaymentsPage from '@/pages/PaymentsPage';
import ReportsPage from '@/pages/ReportsPage';
import SettingsPage from '@/pages/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000 } },
});

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.token);
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/** `/` and unknown paths land on the signed-in user's startup page. */
function HomeRedirect() {
  const startupPage = useAuthStore((s) => s.startupPage);
  return <Navigate to={resolveStartupPage(startupPage)} replace />;
}

function Toasts() {
  const toasts = useToastStore((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] space-y-2">
      {toasts.map((t) => (
        <div key={t.id} className={`pointer-events-auto flex max-w-sm items-start gap-2 rounded-lg px-4 py-3 text-sm shadow-lg ${t.kind === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>
          {t.kind === 'success' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const theme = useAuthStore((s) => s.theme);

  useEffect(() => {
    applyTheme(theme);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme(theme);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [theme]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/reservations" element={<ReservationsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/rooms" element={<RoomsPage />} />
            <Route path="/rooms/:id" element={<RoomDetailPage />} />
            <Route path="/guests" element={<GuestsPage />} />
            <Route path="/guests/:id" element={<GuestDetailPage />} />
            <Route path="/front-desk" element={<FrontDeskPage />} />
            <Route path="/housekeeping" element={<HousekeepingPage />} />
            <Route path="/maintenance" element={<MaintenancePage />} />
            <Route path="/payments" element={<PaymentsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<HomeRedirect />} />
          </Route>
        </Routes>
        <Toasts />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
