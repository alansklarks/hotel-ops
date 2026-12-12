import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import FullCalendar from '@fullcalendar/react';
import resourceTimelinePlugin from '@fullcalendar/resource-timeline';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import { api } from '@/lib/api';
import { toast } from '@/store/toast';
import { useRoomTypes } from '@/hooks/useHotelData';
import { formatDate, money, todayISO } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { ConfirmDialog, ErrorState, LoadingState, Modal } from '@/components/Modal';
import ReservationForm, { reservationDraftKey } from '@/components/ReservationForm';

interface CalResource { id: string; title: string; roomId?: number | null }
interface CalEvent {
  id: string; title: string; start: string; end: string; resourceId: string;
  type: string; reservationId?: number; roomId?: number; status: string; guestName?: string;
}

const EVENT_COLORS: Record<string, string> = {
  RESERVATION: '#2563eb',
  STAY: '#059669',
  BLOCK: '#6b7280',
  MAINTENANCE: '#dc2626',
};

function colorFor(ev: CalEvent): string {
  if (ev.type === 'RESERVATION') {
    if (ev.status === 'CANCELLED') return '#9ca3af';
    if (ev.status === 'CHECKED_IN') return '#059669';
    if (ev.status === 'PENDING') return '#d97706';
  }
  return EVENT_COLORS[ev.type] ?? '#2563eb';
}

export default function CalendarPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const calRef = useRef<FullCalendar>(null);
  const roomTypes = useRoomTypes();
  const [roomTypeId, setRoomTypeId] = useState('');
  const [status, setStatus] = useState('');
  const [range, setRange] = useState<{ from: string; to: string }>({ from: todayISO(-7), to: todayISO(30) });
  const [view, setView] = useState('resourceTimeline');
  const [createInitial, setCreateInitial] = useState<{ roomId?: number; checkInDate?: string; checkOutDate?: string } | null>(null);
  const [selectedReservationId, setSelectedReservationId] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const resources = useQuery({ queryKey: ['calendar-rooms'], queryFn: () => api.get<CalResource[]>('/calendar/rooms') });
  const params = new URLSearchParams({ from: range.from, to: range.to });
  if (roomTypeId) params.set('roomTypeId', roomTypeId);
  if (status) params.set('status', status);
  const eventsQuery = useQuery({
    queryKey: ['calendar-events', range.from, range.to, roomTypeId, status],
    queryFn: () => api.get<CalEvent[]>(`/calendar/events?${params}`),
  });
  const reservationDetail = useQuery({
    queryKey: ['reservation', selectedReservationId],
    queryFn: () => api.get<import('@/lib/api').Reservation>(`/reservations/${selectedReservationId}`),
    enabled: selectedReservationId != null,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['calendar-events'] });
    qc.invalidateQueries({ queryKey: ['reservations'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['rooms'] });
  };

  const move = useMutation({
    mutationFn: (args: { id: number; checkInDate: string; checkOutDate: string; roomId?: number }) =>
      api.put(`/reservations/${args.id}/move`, args),
    onSuccess: () => { toast.success('Reservation updated (validated by backend)'); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  const cancel = useMutation({
    mutationFn: (id: number) => api.post(`/reservations/${id}/cancel`),
    onSuccess: () => { toast.success('Reservation cancelled'); setConfirmCancel(false); setSelectedReservationId(null); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  const events = (eventsQuery.data ?? []).map((ev) => ({
    id: ev.id,
    title: ev.title,
    start: ev.start,
    end: ev.end,
    resourceId: ev.resourceId,
    backgroundColor: colorFor(ev),
    borderColor: colorFor(ev),
    extendedProps: { type: ev.type, reservationId: ev.reservationId, status: ev.status },
  }));

  function changeView(v: string) {
    setView(v);
    calRef.current?.getApi().changeView(v);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function handleDropOrResize(info: any) {
    const ev = info.event;
    const type = ev.extendedProps?.type as string | undefined;
    const reservationId = ev.extendedProps?.reservationId as number | undefined;
    if (type !== 'RESERVATION' || !reservationId) {
      info.revert();
      toast.error('Only reservations can be moved/resized.');
      return;
    }
    const start = ev.startStr.slice(0, 10);
    const end = ev.endStr ? ev.endStr.slice(0, 10) : start;
    const resourceId = ev.getResources?.()[0]?.id as string | undefined;
    if (resourceId === 'unassigned') {
      info.revert();
      toast.error('Assign a room first, then drag the reservation onto it here (or use Edit).');
      return;
    }
    const roomId = resourceId && resourceId !== 'unassigned' ? Number(resourceId) : undefined;
    move.mutate(
      { id: reservationId, checkInDate: start, checkOutDate: end, roomId },
      { onError: () => info.revert() },
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Calendar</h1>
          <p className="text-sm text-slate-500">Room timeline — drag to move between rooms/dates, resize to change stay length. Backend validates every change.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select className="w-40" value={roomTypeId} onChange={(e) => setRoomTypeId(e.target.value)}>
            <option value="">All room types</option>
            {roomTypes.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
          <Select className="w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {['PENDING', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED'].map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
          </Select>
          <Button variant={view === 'resourceTimeline' ? 'default' : 'outline'} size="sm" onClick={() => changeView('resourceTimeline')}>Room timeline</Button>
          <Button variant={view === 'dayGridMonth' ? 'default' : 'outline'} size="sm" onClick={() => changeView('dayGridMonth')}>Month</Button>
          <Button onClick={() => setCreateInitial({ checkInDate: todayISO(), checkOutDate: todayISO(1) })}>New reservation</Button>
        </div>
      </div>

      {(resources.isLoading || eventsQuery.isLoading) && <LoadingState message="Loading calendar…" />}
      {(eventsQuery.isError || resources.isError) && (
        <ErrorState message={((eventsQuery.error ?? resources.error) as Error)?.message ?? 'Could not load calendar'} />
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <FullCalendar
          ref={calRef}
          plugins={[resourceTimelinePlugin, dayGridPlugin, interactionPlugin]}
          initialView="resourceTimeline"
          headerToolbar={{ left: 'prev,next today', center: 'title', right: '' }}
          schedulerLicenseKey="GPL-My-Project-Is-Open-Source"
          resources={(resources.data ?? []).map((r) => ({ id: r.id, title: r.title }))}
          events={events}
          editable
          eventDrop={handleDropOrResize}
          eventResize={handleDropOrResize}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          datesSet={(arg: any) => {
            const from = String(arg.startStr).slice(0, 10);
            const to = String(arg.endStr).slice(0, 10);
            if (from !== range.from || to !== range.to) setRange({ from, to });
          }}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          dateClick={(info: any) => {
            const date = String(info.dateStr).slice(0, 10);
            const resourceId = info.resource?.id as string | undefined;
            const next = new Date(date);
            next.setDate(next.getDate() + 1);
            setCreateInitial({
              roomId: resourceId && resourceId !== 'unassigned' ? Number(resourceId) : undefined,
              checkInDate: date,
              checkOutDate: next.toISOString().slice(0, 10),
            });
          }}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          eventClick={(info: any) => {
            const rid = info.event.extendedProps?.reservationId as number | undefined;
            if (rid) setSelectedReservationId(rid);
            else toast.success(info.event.title);
          }}
          views={{
            resourceTimeline: { type: 'resource-timeline', duration: { weeks: 2 }, slotLabelFormat: [{ weekday: 'short', day: 'numeric' }] },
          }}
          height="auto"
        />
      </div>
      <p className="text-xs text-slate-400">Click an empty slot to create a reservation · Blue = reservation · Green = in-house stay · Grey = room block · Red = maintenance. Drag/resize is re-validated by the backend and reverted on conflict.</p>

      <Modal open={!!createInitial} title="New reservation" onClose={() => setCreateInitial(null)} wide draftKey={reservationDraftKey()}>
        {createInitial && (
          <ReservationForm
            key={`${createInitial.roomId ?? ''}|${createInitial.checkInDate ?? ''}|${createInitial.checkOutDate ?? ''}`}
            draftKey={reservationDraftKey()}
            initial={createInitial}
            onClose={() => setCreateInitial(null)}
            onSaved={() => invalidate()} />
        )}
      </Modal>

      <Modal open={selectedReservationId != null && !editing} title={`Reservation #${selectedReservationId ?? ''}`} onClose={() => setSelectedReservationId(null)} wide hideReset>
        {reservationDetail.data ? (
          <div className="space-y-4 text-sm">
            <dl className="grid gap-2 sm:grid-cols-2">
              <div>Guest: <strong>{reservationDetail.data.guestName}</strong></div>
              <div>Rooms: <strong>{reservationDetail.data.roomNumbers.join(', ') || 'Unassigned'}</strong></div>
              <div>Dates: <strong>{formatDate(reservationDetail.data.checkInDate)} → {formatDate(reservationDetail.data.checkOutDate)}</strong></div>
              <div>Total: <strong>{money(reservationDetail.data.totalAmount, reservationDetail.data.currency)}</strong> · Outstanding {money(reservationDetail.data.outstandingAmount, reservationDetail.data.currency)}</div>
              <div>Status: <StatusBadge status={reservationDetail.data.status} /></div>
              <div>Payment: <StatusBadge status={reservationDetail.data.paymentStatus} /></div>
            </dl>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditing(true)}>Edit</Button>
              {(reservationDetail.data.status === 'CONFIRMED' || reservationDetail.data.status === 'PENDING') && (
                <Button onClick={() => { setSelectedReservationId(null); navigate('/front-desk?tab=check-in'); }}>Check in</Button>
              )}
              {reservationDetail.data.status !== 'CANCELLED' && reservationDetail.data.status !== 'CHECKED_OUT' && (
                <Button variant="destructive" onClick={() => setConfirmCancel(true)}>Cancel reservation</Button>
              )}
            </div>
          </div>
        ) : <LoadingState />}
      </Modal>

      <Modal open={editing && !!reservationDetail.data} title="Edit reservation" onClose={() => setEditing(false)} wide draftKey={reservationDraftKey(selectedReservationId ?? undefined)}>
        {reservationDetail.data && (
          <ReservationForm key={reservationDetail.data.id} reservation={reservationDetail.data} draftKey={reservationDraftKey(reservationDetail.data.id)} onClose={() => setEditing(false)} onSaved={() => invalidate()} />
        )}
      </Modal>

      <ConfirmDialog open={confirmCancel} title="Cancel reservation"
        message="Cancel this reservation? The room will become available again."
        confirmLabel="Cancel reservation"
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => selectedReservationId && cancel.mutate(selectedReservationId)} />
    </div>
  );
}
