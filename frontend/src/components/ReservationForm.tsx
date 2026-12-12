import { useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api, type Reservation } from '@/lib/api';
import { toast } from '@/store/toast';
import { useGuests, useHotel, useRooms } from '@/hooks/useHotelData';
import { useFormDraft } from '@/hooks/useFormDraft';
import { draftSignature } from '@/lib/drafts';
import { addDaysISO, dateFormatHint, money, nightsBetween } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, NumberStepper, Select, Textarea } from '@/components/ui/input';
import { Field } from '@/components/Modal';
import GuestPicker from '@/components/GuestPicker';
import DatePicker from '@/components/DatePicker';

/** Draft key for a reservation dialog — parents pass the same key to the
 *  surrounding Modal so its reset button clears this form's draft. */
export function reservationDraftKey(reservationId?: number): string {
  return reservationId ? `reservation-edit-${reservationId}` : 'reservation-new';
}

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
  /** Draft storage key (defaults to new/edit reservation key). */
  draftKey?: string;
  onClose: () => void;
  onSaved?: (r: Reservation) => void;
}

export default function ReservationForm({ reservation, initial, draftKey, onClose, onSaved }: Props) {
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

  // Work in progress survives an accidental close: values are drafted under
  // a key scoped to this reservation (edit) or to the slot/context the new
  // reservation was started from, and restored on re-open.
  const effectiveDraftKey = draftKey ?? reservationDraftKey(reservation?.id);
  const draftSig = reservation
    ? draftSignature('edit', reservation.id)
    : draftSignature('new', initial?.roomId, initial?.checkInDate, initial?.checkOutDate, initial?.guestId);
  const { clear: clearDraftValues } = useFormDraft(form, effectiveDraftKey, draftSig);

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
      clearDraftValues();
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
          <Controller
            control={form.control}
            name="guestId"
            render={({ field }) => (
              <GuestPicker guests={guests.data} loading={guests.isLoading} value={field.value ?? ''} onChange={field.onChange} />
            )}
          />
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
        <Field label="Check-in *" error={errors.checkInDate?.message} hint={dateFormatHint(watched.checkInDate)}>
          <Controller
            control={form.control}
            name="checkInDate"
            render={({ field }) => (
              <DatePicker value={field.value ?? ''} onChange={field.onChange} />
            )}
          />
        </Field>
        <Field label="Check-out *" error={errors.checkOutDate?.message} hint={dateFormatHint(watched.checkOutDate)}>
          <Controller
            control={form.control}
            name="checkOutDate"
            render={({ field }) => (
              <DatePicker
                value={field.value ?? ''}
                onChange={field.onChange}
                min={watched.checkInDate ? addDaysISO(watched.checkInDate, 1) : undefined}
              />
            )}
          />
        </Field>
        <Field label="Adults" error={errors.adults?.message}>
          <Controller
            control={form.control}
            name="adults"
            render={({ field }) => (
              <NumberStepper label="adults" min={1} max={20} value={field.value} onChange={field.onChange} />
            )}
          />
        </Field>
        <Field label="Children" error={errors.children?.message}>
          <Controller
            control={form.control}
            name="children"
            render={({ field }) => (
              <NumberStepper label="children" min={0} max={20} value={field.value} onChange={field.onChange} />
            )}
          />
        </Field>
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

      <Field label="Special requests">
        <Textarea rows={4} placeholder="Arrival time, bedding, cot, occasion…" {...register('specialRequests')} />
      </Field>
      <Field label="Internal notes">
        <Textarea rows={4} placeholder="Staff-only notes…" {...register('internalNotes')} />
      </Field>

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
