import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { api, type Reservation, type Stay } from '@/lib/api';
import { toast } from '@/store/toast';
import { useGuests, useRooms } from '@/hooks/useHotelData';
import { addDaysISO, dateFormatHint, formatDate, formatDateTime, money, todayISO } from '@/lib/utils';
import DatePicker from '@/components/DatePicker';
import { Button } from '@/components/ui/button';
import { Input, NumberStepper, Select } from '@/components/ui/input';
import GuestPicker from '@/components/GuestPicker';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { EmptyState, ErrorState, Field, LoadingState, Modal } from '@/components/Modal';

export default function FrontDeskPage() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'check-out' ? 'check-out' : 'check-in';
  const setTab = (t: string) => {
    const next = new URLSearchParams(params);
    next.set('tab', t);
    setParams(next);
  };

  const [selectedReservation, setSelectedReservation] = useState<string>('');
  const [checkoutStayId, setCheckoutStayId] = useState<number | null>(null);
  const [extraCharges, setExtraCharges] = useState('');
  const [extraDescription, setExtraDescription] = useState('');
  const [finalPayment, setFinalPayment] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [walkInOpen, setWalkInOpen] = useState(false);
  const defaultWalkIn = () => ({ guestId: '', roomId: '', checkInDate: todayISO(), checkOutDate: todayISO(1), adults: '1', children: '0' });
  const [walkIn, setWalkIn] = useState(defaultWalkIn);

  const guests = useGuests();
  const rooms = useRooms();
  const reservations = useQuery({
    queryKey: ['reservations-frontdesk'],
    queryFn: () => api.get<Reservation[]>('/reservations'),
    enabled: tab === 'check-in',
  });
  const activeStays = useQuery({
    queryKey: ['stays-active'],
    queryFn: () => api.get<Stay[]>('/stays?status=ACTIVE'),
    enabled: tab === 'check-out',
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['reservations'] });
    qc.invalidateQueries({ queryKey: ['reservations-frontdesk'] });
    qc.invalidateQueries({ queryKey: ['stays-active'] });
    qc.invalidateQueries({ queryKey: ['stays'] });
    qc.invalidateQueries({ queryKey: ['rooms'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['housekeeping'] });
    qc.invalidateQueries({ queryKey: ['calendar-events'] });
  };

  const checkIn = useMutation({
    mutationFn: (reservationId: number) => api.post<Stay>('/stays/check-in', { reservationId }),
    onSuccess: (stay) => { toast.success(`Checked in — Room ${stay.roomNumber} is now occupied`); setSelectedReservation(''); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  const checkOut = useMutation({
    mutationFn: (stayId: number) => api.post(`/stays/${stayId}/check-out`, {
      extraCharges: extraCharges ? Number(extraCharges) : null,
      extraDescription: extraDescription || null,
      finalPaymentAmount: finalPayment ? Number(finalPayment) : null,
      finalPaymentMethod: finalPayment ? paymentMethod : null,
    }),
    onSuccess: (res: unknown) => {
      const r = res as { finalAmount: number; outstandingBalance: number; invoiceNumber?: string };
      toast.success(`Checked out · Final ${money(r.finalAmount)}${r.invoiceNumber ? ` · Invoice ${r.invoiceNumber}` : ''}${r.outstandingBalance > 0 ? ` · Outstanding ${money(r.outstandingBalance)}` : ''} · Housekeeping task created`);
      setCheckoutStayId(null); setExtraCharges(''); setExtraDescription(''); setFinalPayment('');
      invalidate();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const doWalkIn = useMutation({
    mutationFn: () => api.post<Stay>('/stays/walk-in', {
      guestId: Number(walkIn.guestId),
      roomId: Number(walkIn.roomId),
      checkInDate: walkIn.checkInDate,
      checkOutDate: walkIn.checkOutDate,
      adults: Number(walkIn.adults),
      children: Number(walkIn.children),
    }),
    onSuccess: (stay) => { toast.success(`Walk-in checked in — Room ${stay.roomNumber}`); setWalkIn(defaultWalkIn()); setWalkInOpen(false); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  const eligible = (reservations.data ?? []).filter((r) => r.status === 'CONFIRMED' || r.status === 'PENDING');
  const selected = eligible.find((r) => String(r.id) === selectedReservation);
  const checkoutStay = activeStays.data?.find((s) => s.id === checkoutStayId);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Front Desk</h1>
        <p className="text-sm text-slate-500">Check-in requires an assigned, inspected room. Check-out creates the housekeeping task automatically.</p>
      </div>

      <div className="flex gap-2">
        <button onClick={() => setTab('check-in')} className={`rounded-md px-4 py-2 text-sm font-medium ${tab === 'check-in' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-300 dark:bg-slate-900 dark:border-slate-700'}`}>Check-in</button>
        <button onClick={() => setTab('check-out')} className={`rounded-md px-4 py-2 text-sm font-medium ${tab === 'check-out' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-300 dark:bg-slate-900 dark:border-slate-700'}`}>Check-out</button>
        <Button variant="secondary" onClick={() => setWalkInOpen(true)}>Walk-in guest</Button>
      </div>

      {tab === 'check-in' && (
        <Card>
          <CardHeader><CardTitle>Check in a reservation</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {reservations.isLoading && <LoadingState />}
            {reservations.isError && <ErrorState message={(reservations.error as Error).message} />}
            {eligible.length === 0 && !reservations.isLoading && <EmptyState message="No CONFIRMED/PENDING reservations waiting for check-in." />}
            <div className="space-y-2">
              {eligible.map((r) => (
                <button key={r.id} onClick={() => setSelectedReservation(String(r.id))}
                  className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm ${selectedReservation === String(r.id) ? 'border-blue-500 bg-blue-50 dark:bg-blue-950' : 'border-slate-200 dark:border-slate-800'}`}>
                  <span>
                    <span className="font-medium">#{r.id} {r.guestName}</span>
                    <span className="block text-xs text-slate-500">
                      {r.roomNumbers.length ? `Room ${r.roomNumbers.join(', ')}` : 'No room assigned'} · {formatDate(r.checkInDate)} → {formatDate(r.checkOutDate)} · {money(r.totalAmount, r.currency)} total, {money(r.outstandingAmount, r.currency)} outstanding
                    </span>
                  </span>
                  <StatusBadge status={r.status} />
                </button>
              ))}
            </div>
            {selected && (
              <div className="rounded-md bg-slate-50 p-3 text-sm dark:bg-slate-800">
                <p>Guest: <strong>{selected.guestName}</strong> · Room: <strong>{selected.roomNumbers.join(', ') || '—'}</strong></p>
                <p className="text-xs text-slate-500 mt-1">The backend verifies the room is inspected/ready and not blocked by maintenance before activating the stay.</p>
                <Button className="mt-3" disabled={checkIn.isPending || selected.roomNumbers.length === 0}
                  onClick={() => checkIn.mutate(selected.id)}>
                  {checkIn.isPending ? 'Checking in…' : selected.roomNumbers.length === 0 ? 'Assign a room first (Reservations → Edit)' : 'Confirm check-in'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'check-out' && (
        <Card>
          <CardHeader><CardTitle>Active stays — check out</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {activeStays.isLoading && <LoadingState />}
            {activeStays.isError && <ErrorState message={(activeStays.error as Error).message} />}
            {activeStays.data && activeStays.data.length === 0 && <EmptyState message="No active stays." />}
            {activeStays.data?.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
                <span>
                  <span className="font-medium">{s.guestName}</span> · Room {s.roomNumber}
                  <span className="block text-xs text-slate-500">Checked in {formatDateTime(s.actualCheckIn)} · Expected out {formatDate(s.expectedCheckOut)} · Occupants {s.occupants}</span>
                </span>
                <Button size="sm" onClick={() => setCheckoutStayId(s.id)}>Check out</Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Modal open={!!checkoutStay} title={`Check out ${checkoutStay?.guestName ?? ''} — Room ${checkoutStay?.roomNumber ?? ''}`} onClose={() => setCheckoutStayId(null)}
        onReset={() => { setExtraCharges(''); setExtraDescription(''); setFinalPayment(''); setPaymentMethod('CASH'); }}>
        <div className="space-y-4">
          <p className="text-sm text-slate-500">Additional charges and a final payment can be recorded. An invoice is generated and a housekeeping task is created automatically.</p>
          <Field label="Additional charges (minibar, damage…)"><Input type="number" min={0} step="0.01" value={extraCharges} onChange={(e) => setExtraCharges(e.target.value)} /></Field>
          <Field label="Charge description"><Input value={extraDescription} onChange={(e) => setExtraDescription(e.target.value)} placeholder="Minibar" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Final payment amount"><Input type="number" min={0} step="0.01" value={finalPayment} onChange={(e) => setFinalPayment(e.target.value)} /></Field>
            <Field label="Method">
              <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                <option value="CASH">Cash</option><option value="CARD">Card</option><option value="BANK_TRANSFER">Bank transfer</option><option value="OTHER">Other</option>
              </Select>
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCheckoutStayId(null)}>Cancel</Button>
            <Button disabled={checkOut.isPending} onClick={() => checkoutStay && checkOut.mutate(checkoutStay.id)}>
              {checkOut.isPending ? 'Checking out…' : 'Complete check-out'}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={walkInOpen} title="Walk-in guest" onClose={() => setWalkInOpen(false)} onReset={() => setWalkIn(defaultWalkIn())}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Guest *">
            <GuestPicker guests={guests.data} loading={guests.isLoading} value={walkIn.guestId}
              onChange={(guestId) => setWalkIn((w) => ({ ...w, guestId }))} />
          </Field>
          <Field label="Room *">
            <Select value={walkIn.roomId} onChange={(e) => setWalkIn({ ...walkIn, roomId: e.target.value })}>
              <option value="">Select room…</option>
              {rooms.data?.map((r) => <option key={r.id} value={r.id}>Room {r.roomNumber} — {r.status.replace(/_/g, ' ')}</option>)}
            </Select>
          </Field>
          <Field label="Check-in" hint={dateFormatHint(walkIn.checkInDate)}>
            <DatePicker value={walkIn.checkInDate} onChange={(checkInDate) => setWalkIn((w) => ({ ...w, checkInDate }))} />
          </Field>
          <Field label="Check-out" hint={dateFormatHint(walkIn.checkOutDate)}>
            <DatePicker value={walkIn.checkOutDate} onChange={(checkOutDate) => setWalkIn((w) => ({ ...w, checkOutDate }))} min={walkIn.checkInDate ? addDaysISO(walkIn.checkInDate, 1) : undefined} />
          </Field>
          <Field label="Adults">
            <NumberStepper label="adults" min={1} max={20} value={Number(walkIn.adults)}
              onChange={(n) => setWalkIn((w) => ({ ...w, adults: String(n) }))} />
          </Field>
          <Field label="Children">
            <NumberStepper label="children" min={0} max={20} value={Number(walkIn.children)}
              onChange={(n) => setWalkIn((w) => ({ ...w, children: String(n) }))} />
          </Field>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setWalkInOpen(false)}>Cancel</Button>
          <Button disabled={doWalkIn.isPending || !walkIn.guestId || !walkIn.roomId}
            onClick={() => doWalkIn.mutate()}>
            {doWalkIn.isPending ? 'Checking in…' : 'Create & check in'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
