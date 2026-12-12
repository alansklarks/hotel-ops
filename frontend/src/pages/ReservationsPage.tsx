import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api, type Reservation } from '@/lib/api';
import { toast } from '@/store/toast';
import { formatDate, money } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { ConfirmDialog, EmptyState, ErrorState, LoadingState, Modal } from '@/components/Modal';
import ReservationForm, { reservationDraftKey } from '@/components/ReservationForm';

const STATUSES = ['', 'PENDING', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW'];

export default function ReservationsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [detail, setDetail] = useState<Reservation | null>(null);
  const [cancelling, setCancelling] = useState<Reservation | null>(null);

  const reservations = useQuery({
    queryKey: ['reservations', status],
    queryFn: () => api.get<Reservation[]>(`/reservations${status ? `?status=${status}` : ''}`),
  });

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setCreateOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
    const highlight = searchParams.get('highlight');
    if (highlight && reservations.data) {
      const found = reservations.data.find((r) => String(r.id) === highlight);
      if (found) setDetail(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, reservations.data]);

  const cancel = useMutation({
    mutationFn: (id: number) => api.post<Reservation>(`/reservations/${id}/cancel`),
    onSuccess: () => {
      toast.success('Reservation cancelled — the room is free again');
      setCancelling(null); setDetail(null);
      qc.invalidateQueries({ queryKey: ['reservations'] });
      qc.invalidateQueries({ queryKey: ['calendar-events'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Reservations</h1>
          <p className="text-sm text-slate-500">Overlapping bookings for the same room are rejected by the backend.</p>
        </div>
        <div className="flex gap-2">
          <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.filter(Boolean).map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
          </Select>
          <Button onClick={() => setCreateOpen(true)}><Plus /> New reservation</Button>
        </div>
      </div>

      {reservations.isLoading && <LoadingState />}
      {reservations.isError && <ErrorState message={(reservations.error as Error).message} />}
      {reservations.data && reservations.data.length === 0 && <EmptyState message="No reservations found." />}
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500 dark:border-slate-800">
                <th className="px-4 py-3">#</th><th className="px-4 py-3">Guest</th><th className="px-4 py-3">Rooms</th>
                <th className="px-4 py-3">Dates</th><th className="px-4 py-3">Nights</th><th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Paid</th><th className="px-4 py-3">Outstanding</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Payment</th>
              </tr>
            </thead>
            <tbody>
              {reservations.data?.map((r) => (
                <tr key={r.id} onClick={() => setDetail(r)} className="cursor-pointer border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60">
                  <td className="px-4 py-3">{r.id}</td>
                  <td className="px-4 py-3 font-medium">{r.guestName}</td>
                  <td className="px-4 py-3">{r.roomNumbers.length ? r.roomNumbers.join(', ') : 'Unassigned'}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(r.checkInDate)} → {formatDate(r.checkOutDate)}</td>
                  <td className="px-4 py-3">{r.nights}</td>
                  <td className="px-4 py-3">{money(r.totalAmount, r.currency)}</td>
                  <td className="px-4 py-3">{money(r.paidAmount, r.currency)}</td>
                  <td className="px-4 py-3 font-medium">{money(r.outstandingAmount, r.currency)}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-4 py-3"><StatusBadge status={r.paymentStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal open={createOpen} title="New reservation" onClose={() => setCreateOpen(false)} wide draftKey={reservationDraftKey()}>
        <ReservationForm
          key={`new|${searchParams.get('roomId') ?? ''}|${searchParams.get('checkIn') ?? ''}|${searchParams.get('checkOut') ?? ''}`}
          draftKey={reservationDraftKey()}
          initial={{
            roomId: searchParams.get('roomId') ? Number(searchParams.get('roomId')) : undefined,
            checkInDate: searchParams.get('checkIn') ?? undefined,
            checkOutDate: searchParams.get('checkOut') ?? undefined,
          }}
          onClose={() => setCreateOpen(false)} />
      </Modal>

      <Modal open={!!editing} title={`Edit reservation #${editing?.id ?? ''}`} onClose={() => setEditing(null)} wide draftKey={reservationDraftKey(editing?.id)}>
        {editing && <ReservationForm key={editing.id} reservation={editing} draftKey={reservationDraftKey(editing.id)} onClose={() => setEditing(null)} />}
      </Modal>

      <Modal open={!!detail} title={`Reservation #${detail?.id ?? ''}`} onClose={() => setDetail(null)} wide hideReset>
        {detail && (
          <div className="space-y-4 text-sm">
            <dl className="grid gap-2 sm:grid-cols-2">
              <div>Guest: <strong>{detail.guestName}</strong></div>
              <div>Rooms: <strong>{detail.roomNumbers.join(', ') || 'Unassigned'}</strong></div>
              <div>Check-in: <strong>{formatDate(detail.checkInDate)}</strong></div>
              <div>Check-out: <strong>{formatDate(detail.checkOutDate)}</strong> ({detail.nights} night(s))</div>
              <div>Guests: <strong>{detail.adults} adult(s), {detail.children} child(ren)</strong></div>
              <div>Source: <strong>{detail.bookingSource ?? '—'}</strong></div>
              <div>Total: <strong>{money(detail.totalAmount, detail.currency)}</strong> (deposit {money(detail.depositAmount, detail.currency)})</div>
              <div>Paid / outstanding: <strong>{money(detail.paidAmount, detail.currency)} / {money(detail.outstandingAmount, detail.currency)}</strong></div>
              <div>Status: <StatusBadge status={detail.status} /></div>
              <div>Payment: <StatusBadge status={detail.paymentStatus} /></div>
            </dl>
            {detail.specialRequests && <p><span className="font-medium">Special requests:</span> {detail.specialRequests}</p>}
            {detail.internalNotes && <p><span className="font-medium">Internal notes:</span> {detail.internalNotes}</p>}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => { setDetail(null); navigate(`/guests/${detail.guestId}`); }}>Guest profile</Button>
              <Button variant="secondary" onClick={() => { setEditing(detail); }}>Edit</Button>
              {(detail.status === 'CONFIRMED' || detail.status === 'PENDING') && (
                <Button onClick={() => { setDetail(null); navigate('/front-desk?tab=check-in'); }}>Check in</Button>
              )}
              {detail.status !== 'CANCELLED' && detail.status !== 'CHECKED_OUT' && (
                <Button variant="destructive" onClick={() => setCancelling(detail)}>Cancel reservation</Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!cancelling} title="Cancel reservation"
        message={`Cancel reservation #${cancelling?.id} for ${cancelling?.guestName}? The room will become available again.`}
        confirmLabel="Cancel reservation"
        onCancel={() => setCancelling(null)}
        onConfirm={() => cancelling && cancel.mutate(cancelling.id)} />
    </div>
  );
}
