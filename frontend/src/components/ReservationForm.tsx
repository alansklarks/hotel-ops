import { useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api, type Reservation } from '@/lib/api';
import { toast } from '@/store/toast';
import { useGuests, useHotel, useRooms } from '@/hooks/useHotelData';
import { money, nightsBetween } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Field } from '@/components/Modal';

const schema = z.object({
  guestId: z.string().min(1, 'Select a guest'),
  roomIds: z.array(z.coerce.number()).optional(),
  checkInDate: z.string().min(1, 'Check-in required'),
  checkOutDate: z.string().min(1, 'Check-out required'),
  adults: z.coerce.number().min(1).max(20),
  children: z.coerce.number().min(0).max(20),
  ratePerNight: z.string().optional(),
  discount: z.coerce.number().min(0).optional(),
  depositAmount: z.coerce.number().min(0).optional(),
  bookingSource: z.string().optional(),
  specialRequests: z.string().optional(),
  internalNotes: z.string().optional(),
  status: z.string().optional(),
}).refine((v) => v.checkOutDate > v.checkInDate, {
  message: 'Check-out must be after check-in',
  path: ['checkOutDate'],
});
type FormValues = z.infer<typeof schema>;

interface Props {
  reservation?: Reservation;
  initial?: { roomId?: number; checkInDate?: string; checkOutDate?: string; guestId?: number };
  onClose: () => void;
  onSaved?: (r: Reservation) => void;
}

export default function ReservationForm({ reservation, initial, onClose, onSaved }: Props) {
  const qc = useQueryClient();
  const guests = useGuests();
  const rooms = useRooms();
  const hotel = useHotel();
  const editing = !!reservation;

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      guestId: reservation ? String(reservation.guestId) : initial?.guestId ? String(initial.guestId) : '',
      roomIds: reservation?.roomIds ?? (initial?.roomId ? [initial.roomId] : []),
      checkInDate: reservation?.checkInDate ?? initial?.checkInDate ?? '',
      checkOutDate: reservation?.checkOutDate ?? initial?.checkOutDate ?? '',
      adults: reservation?.adults ?? 1,
      children: reservation?.children ?? 0,
      ratePerNight: reservation ? String(reservation.ratePerNight) : '',
      discount: reservation?.discount ?? 0,
      depositAmount: reservation?.depositAmount ?? 0,
      bookingSource: reservation?.bookingSource ?? 'DIRECT',
      specialRequests: reservation?.specialRequests ?? '',
      internalNotes: reservation?.internalNotes ?? '',
      status: reservation?.status ?? 'CONFIRMED',
    },
  });

  const watched = form.watch();
  const selectedRooms = useMemo(
    () => (rooms.data ?? []).filter((r) => (watched.roomIds ?? []).includes(r.id)),
    [rooms.data, watched.roomIds],
  );
  const nights = watched.checkInDate && watched.checkOutDate ? nightsBetween(watched.checkInDate, watched.checkOutDate) : 0;
  const nightlyFromRooms = selectedRooms.reduce((sum, r) => sum + Number(r.baseRate), 0);
  const nightly = watched.ratePerNight ? Number(watched.ratePerNight) : nightlyFromRooms;
  const discount = Number(watched.discount ?? 0) || 0;
  const taxRate = hotel.data?.taxRate ?? 0;
  const subtotal = nightly * nights;
  const tax = Math.max(0, subtotal - discount) * (taxRate / 100);
  const total = subtotal + tax - discount;
  const capacity = selectedRooms.reduce((sum, r) => sum + r.maxOccupancy, 0);

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload = {
        guestId: Number(values.guestId),
        roomIds: values.roomIds ?? [],
        checkInDate: values.checkInDate,
        checkOutDate: values.checkOutDate,
        adults: values.adults,
        children: values.children,
        ratePerNight: values.ratePerNight ? Number(values.ratePerNight) : null,
        discount: values.discount ?? 0,
        depositAmount: values.depositAmount ?? 0,
        bookingSource: values.bookingSource || null,
        specialRequests: values.specialRequests || null,
        internalNotes: values.internalNotes || null,
        status: values.status || null,
      };
      return editing
        ? api.put<Reservation>(`/reservations/${reservation.id}`, payload)
        : api.post<Reservation>('/reservations', payload);
    },
    onSuccess: (r) => {
      toast.success(editing ? 'Reservation updated' : 'Reservation created');
      qc.invalidateQueries({ queryKey: ['reservations'] });
      qc.invalidateQueries({ queryKey: ['calendar-events'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      onSaved?.(r);
      onClose();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const { register, formState: { errors } } = form;

  return (
    <form onSubmit={form.handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Guest *" error={errors.guestId?.message}>
          <Select {...register('guestId')}>
            <option value="">Select guest…</option>
            {guests.data?.map((g) => <option key={g.id} value={g.id}>{g.firstName} {g.lastName}{g.returningGuest ? ' ★' : ''}</option>)}
          </Select>
        </Field>
        <Field label="Booking source">
          <Select {...register('bookingSource')}>
            <option value="DIRECT">Direct</option>
            <option value="PHONE">Phone</option>
            <option value="BOOKING_COM">Booking.com</option>
            <option value="EXPEDIA">Expedia</option>
            <option value="WALK_IN">Walk-in</option>
            <option value="OTHER">Other</option>
          </Select>
        </Field>
        <Field label="Check-in *" error={errors.checkInDate?.message}>
          <Input type="date" {...register('checkInDate')} />
        </Field>
        <Field label="Check-out *" error={errors.checkOutDate?.message}>
          <Input type="date" {...register('checkOutDate')} />
        </Field>
        <Field label="Adults"><Input type="number" min={1} {...register('adults')} /></Field>
        <Field label="Children"><Input type="number" min={0} {...register('children')} /></Field>
        <Field label="Rate / night (blank = room rates)">
          <Input type="number" min={0} step="0.01" placeholder={nightlyFromRooms ? String(nightlyFromRooms) : '0'} {...register('ratePerNight')} />
        </Field>
        <Field label="Discount"><Input type="number" min={0} step="0.01" {...register('discount')} /></Field>
        <Field label="Deposit"><Input type="number" min={0} step="0.01" {...register('depositAmount')} /></Field>
        {editing && (
          <Field label="Status">
            <Select {...register('status')}>
              {['PENDING', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW'].map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
            </Select>
          </Field>
        )}
      </div>

      <Field label={`Rooms ${capacity ? `(capacity ${capacity})` : '(optional — assign later)'}`}>
        <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-slate-200 p-3 dark:border-slate-800">
          {rooms.data?.map((room) => (
            <label key={room.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" value={room.id} {...register('roomIds')} className="h-4 w-4 rounded" />
              <span className="font-medium">Room {room.roomNumber}</span>
              <span className="text-slate-500">{room.roomTypeName} · sleeps {room.maxOccupancy} · {money(room.baseRate)}/night · {room.status.replace(/_/g, ' ')}</span>
            </label>
          ))}
          {rooms.isLoading && <p className="text-sm text-slate-500">Loading rooms…</p>}
        </div>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Special requests"><Input {...register('specialRequests')} /></Field>
        <Field label="Internal notes"><Input {...register('internalNotes')} /></Field>
      </div>

      <div className="rounded-md bg-slate-50 p-3 text-sm dark:bg-slate-800">
        <span>
          {nights} night(s) × {money(nightly)} = {money(subtotal)}
          {' · '}Tax ({taxRate}%): {money(tax)}
          {' · '}Discount: {money(discount)}
        </span>
        <span className="block font-semibold">Estimated total: {money(total)}{hotel.data?.currency ? ` ${hotel.data.currency}` : ''}</span>
        <span className="text-xs text-slate-400">Final price is calculated and validated by the backend.</span>
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : editing ? 'Save reservation' : 'Create reservation'}
        </Button>
      </div>
    </form>
  );
}
