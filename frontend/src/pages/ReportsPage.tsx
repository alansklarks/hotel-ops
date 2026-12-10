import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { api, downloadAuthFile } from '@/lib/api';
import { toast } from '@/store/toast';
import { formatDate, money, todayISO } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, Field, LoadingState } from '@/components/Modal';

interface OccupancyRow { date: string; totalRooms: number; occupiedRooms: number; occupancyPercent: number }
interface RevenueResponse {
  from: string; to: string; totalRevenue: number;
  daily: Array<{ date: string; revenue: number }>;
  occupiedRoomNights: number; availableRoomNights: number; adr: number; revpar: number; currency: string;
}

export default function ReportsPage() {
  const [from, setFrom] = useState(todayISO(-29));
  const [to, setTo] = useState(todayISO());
  const qs = `?from=${from}&to=${to}`;

  const occupancy = useQuery({ queryKey: ['report-occupancy', from, to], queryFn: () => api.get<OccupancyRow[]>(`/reports/occupancy${qs}`) });
  const revenue = useQuery({ queryKey: ['report-revenue', from, to], queryFn: () => api.get<RevenueResponse>(`/reports/revenue${qs}`) });
  const cancellations = useQuery({ queryKey: ['report-cancellations'], queryFn: () => api.get<Record<string, number>>('/reports/cancellations') });
  const utilization = useQuery({ queryKey: ['report-utilization', from, to], queryFn: () => api.get<Array<Record<string, unknown>>>(`/reports/room-utilization${qs}`) });
  const outstanding = useQuery({ queryKey: ['report-outstanding'], queryFn: () => api.get<Array<Record<string, unknown>>>('/reports/outstanding') });
  const maintExpenses = useQuery({ queryKey: ['report-maintenance'], queryFn: () => api.get<Record<string, unknown>>('/reports/maintenance-expenses') });

  async function exportCsv() {
    try {
      await downloadAuthFile(`/reports/export.csv${qs}`, 'hotel-report.csv');
      toast.success('Report exported (CSV)');
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function exportPdf() {
    try {
      await downloadAuthFile(`/reports/export.pdf${qs}`, 'hotel-report.pdf');
      toast.success('Report exported (PDF)');
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const rev = revenue.data;
  const merged = (occupancy.data ?? []).map((row) => ({
    ...row,
    revenue: rev?.daily.find((d) => d.date === row.date)?.revenue ?? 0,
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Reports</h1>
          <p className="text-sm text-slate-500">Occupancy, revenue (ADR / RevPAR), utilization and outstanding balances.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Button variant="outline" onClick={exportPdf}><Download /> Export PDF</Button>
          <Button onClick={exportCsv}><Download /> Export CSV</Button>
        </div>
      </div>

      {revenue.isLoading && <LoadingState />}
      {revenue.isError && <ErrorState message={(revenue.error as Error).message} />}
      {rev && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Total revenue', money(rev.totalRevenue, rev.currency)],
            ['ADR (avg daily rate)', money(rev.adr, rev.currency)],
            ['RevPAR', money(rev.revpar, rev.currency)],
            ['Occupied room-nights', `${rev.occupiedRoomNights} / ${rev.availableRoomNights}`],
          ].map(([label, value]) => (
            <Card key={label}><CardContent className="pt-5">
              <p className="text-2xl font-bold">{value}</p><p className="text-xs text-slate-500">{label}</p>
            </CardContent></Card>
          ))}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Daily occupancy %</CardTitle></CardHeader>
          <CardContent className="h-64">
            {occupancy.data ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={merged}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} fontSize={10} />
                  <YAxis domain={[0, 100]} unit="%" fontSize={11} />
                  <Tooltip formatter={(value: number) => [`${value}%`, 'Occupancy']} labelFormatter={(l: string) => formatDate(l)} />
                  <Bar dataKey="occupancyPercent" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <LoadingState />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Daily revenue</CardTitle></CardHeader>
          <CardContent className="h-64">
            {rev ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={merged}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} fontSize={10} />
                  <YAxis fontSize={11} />
                  <Tooltip formatter={(value: number) => [money(value, rev.currency), 'Revenue']} labelFormatter={(l: string) => formatDate(l)} />
                  <Area type="monotone" dataKey="revenue" stroke="#059669" fill="#6ee7b7" fillOpacity={0.45} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <LoadingState />}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Room utilization</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {utilization.isLoading && <LoadingState />}
            {utilization.data?.map((r, i) => (
              <div key={i} className="flex justify-between">
                <span>Room {String(r.roomNumber)}</span>
                <span>{String(r.bookedNights)} / {String(r.periodNights)} nights ({String(r.utilizationPercent)}%)</span>
              </div>
            ))}
            {!utilization.data?.length && !utilization.isLoading && <p className="text-slate-500">No data.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Cancellations &amp; maintenance</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>Total reservations: <strong>{cancellations.data?.totalReservations ?? '—'}</strong></p>
            <p>Cancelled: <strong>{cancellations.data?.cancelled ?? '—'}</strong> ({cancellations.data?.cancellationRatePercent ?? '—'}%)</p>
            <p>No-shows: <strong>{cancellations.data?.noShow ?? '—'}</strong></p>
            <p>Maintenance tasks: <strong>{maintExpenses.data ? String(maintExpenses.data.taskCount) : '—'}</strong></p>
            <p>Maintenance cost: <strong>{maintExpenses.data ? money(Number(maintExpenses.data.totalCost)) : '—'}</strong></p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Outstanding balances</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {outstanding.isLoading && <LoadingState />}
            {outstanding.data?.slice(0, 10).map((r, i) => (
              <div key={i} className="flex justify-between">
                <span>Reservation #{String(r.reservationId)}</span>
                <span className="font-medium">{money(Number(r.outstandingAmount))}</span>
              </div>
            ))}
            {!outstanding.data?.length && !outstanding.isLoading && <p className="text-slate-500">Nothing outstanding.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
