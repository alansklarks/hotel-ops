import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  BedDouble, CalendarCheck2, DoorOpen, LogIn, LogOut, Sparkles, Wallet, Wrench,
} from 'lucide-react';
import { api, type DashboardSummary } from '@/lib/api';
import { formatDate, money } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { ErrorState, LoadingState } from '@/components/Modal';

interface OccupancyResponse { days: number; series: Array<{ date: string; occupiedRooms: number; totalRooms: number; occupancyPercent: number }> }

function StatCard({ title, value, icon: Icon, accent }: { title: string; value: string; icon: React.ElementType; accent: string }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 pt-5">
        <div className={`rounded-lg p-3 text-white ${accent}`}><Icon className="h-5 w-5" /></div>
        <div>
          <p className="text-2xl font-bold leading-tight">{value}</p>
          <p className="text-xs text-slate-500">{title}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const summary = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<DashboardSummary>('/dashboard/summary') });
  const occupancy = useQuery({ queryKey: ['dashboard-occupancy'], queryFn: () => api.get<OccupancyResponse>('/dashboard/occupancy?days=14') });

  if (summary.isLoading) return <LoadingState message="Loading dashboard…" />;
  if (summary.isError || !summary.data) return <ErrorState message={(summary.error as Error)?.message ?? 'Could not load dashboard'} />;
  const d = summary.data;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-slate-500">Today at a glance · {formatDate(new Date().toISOString())}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Occupancy" value={`${d.occupancyPercent}%`} icon={BedDouble} accent="bg-blue-600" />
        <StatCard title={`Rooms (${d.availableRooms} available)`} value={String(d.occupiedRooms)} icon={DoorOpen} accent="bg-emerald-600" />
        <StatCard title="Arrivals today" value={String(d.arrivalsToday)} icon={LogIn} accent="bg-amber-500" />
        <StatCard title="Departures today" value={String(d.departuresToday)} icon={LogOut} accent="bg-violet-600" />
        <StatCard title="Need cleaning" value={String(d.roomsRequiringCleaning)} icon={Sparkles} accent="bg-orange-500" />
        <StatCard title="Maintenance / out of service" value={String(d.maintenanceRooms + d.outOfServiceRooms)} icon={Wrench} accent="bg-red-500" />
        <StatCard title="Outstanding payments" value={money(d.outstandingPayments, d.currency)} icon={Wallet} accent="bg-slate-700" />
        <StatCard title="Housekeeping pending" value={String(d.housekeepingWorkload)} icon={CalendarCheck2} accent="bg-teal-600" />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>Occupancy — last 14 days</CardTitle></CardHeader>
          <CardContent className="h-64">
            {occupancy.data ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={occupancy.data.series}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} fontSize={11} />
                  <YAxis domain={[0, 100]} unit="%" fontSize={11} />
                  <Tooltip formatter={(value: number) => [`${value}%`, 'Occupancy']} labelFormatter={(l: string) => formatDate(l)} />
                  <Area type="monotone" dataKey="occupancyPercent" stroke="#2563eb" fill="#93c5fd" fillOpacity={0.45} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <LoadingState />}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Upcoming reservations</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {d.upcomingReservations.length === 0 && <p className="text-sm text-slate-500">No upcoming reservations.</p>}
            {d.upcomingReservations.map((r) => (
              <button key={r.reservationId} onClick={() => navigate(`/reservations?highlight=${r.reservationId}`)}
                className="flex w-full items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-left text-sm hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800">
                <span>
                  <span className="block font-medium">{r.guestName}</span>
                  <span className="text-xs text-slate-500">Room {r.roomNumber ?? '—'} · {formatDate(r.checkIn)} → {formatDate(r.checkOut)}</span>
                </span>
                <StatusBadge status={r.status} />
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Today's arrivals</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {d.upcomingReservations.filter((r) => r.checkIn === new Date().toISOString().slice(0, 10)).length === 0 &&
              <p className="text-sm text-slate-500">No arrivals recorded for today.</p>}
            {d.upcomingReservations.map((r) => (
              <div key={r.reservationId} className="flex items-center justify-between text-sm">
                <span>{r.guestName} <span className="text-slate-400">· Room {r.roomNumber ?? 'unassigned'}</span></span>
                <StatusBadge status={r.status} />
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Room status overview</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>Total rooms: <strong>{d.totalRooms}</strong></div>
              <div>Available: <strong>{d.availableRooms}</strong></div>
              <div>Occupied: <strong>{d.occupiedRooms}</strong></div>
              <div>Reserved: <strong>{d.reservedRooms}</strong></div>
              <div>Dirty: <strong>{d.dirtyRooms}</strong></div>
              <div>Cleaning: <strong>{d.cleaningRooms}</strong></div>
              <div>Maintenance: <strong>{d.maintenanceRooms}</strong></div>
              <div>Revenue today: <strong>{money(d.revenueToday, d.currency)}</strong></div>
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
