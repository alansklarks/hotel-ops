import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api, type Room } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { useFloors, useRoomTypes, useRooms } from '@/hooks/useHotelData';
import { useFormDraft } from '@/hooks/useFormDraft';
import { money } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { EmptyState, ErrorState, Field, LoadingState, Modal } from '@/components/Modal';

const STATUSES = ['AVAILABLE', 'RESERVED', 'OCCUPIED', 'DIRTY', 'CLEANING', 'CLEAN', 'INSPECTED', 'MAINTENANCE', 'OUT_OF_SERVICE'];

const schema = z.object({
  roomNumber: z.string().min(1, 'Room number is required'),
  name: z.string().optional(),
  floorId: z.string().optional(),
  roomTypeId: z.string().optional(),
  maxOccupancy: z.coerce.number().min(1),
  bedConfig: z.string().optional(),
  description: z.string().optional(),
  amenities: z.string().optional(),
  baseRate: z.coerce.number().min(0),
});
type FormValues = z.infer<typeof schema>;

export default function RoomsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.role);
  const canManage = role === 'ADMIN' || role === 'MANAGER';
  const [floorId, setFloorId] = useState('');
  const [roomTypeId, setRoomTypeId] = useState('');
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState(false);
  const floors = useFloors();
  const roomTypes = useRoomTypes();
  const params = new URLSearchParams();
  if (floorId) params.set('floorId', floorId);
  if (roomTypeId) params.set('roomTypeId', roomTypeId);
  if (status) params.set('status', status);
  const query = useRooms(params.toString() ? `?${params}` : '');

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { maxOccupancy: 2, baseRate: 0 } });
  const { clear: clearRoomDraft } = useFormDraft(form, 'room-new', 'new');
  const create = useMutation({
    mutationFn: (values: FormValues) => api.post<Room>('/rooms', {
      ...values,
      floorId: values.floorId ? Number(values.floorId) : null,
      roomTypeId: values.roomTypeId ? Number(values.roomTypeId) : null,
    }),
    onSuccess: () => { toast.success('Room created'); clearRoomDraft(); setOpen(false); form.reset({ maxOccupancy: 2, baseRate: 0 }); qc.invalidateQueries({ queryKey: ['rooms'] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Rooms</h1>
          <p className="text-sm text-slate-500">Status is derived from stays, housekeeping, maintenance and reservations.</p>
        </div>
        {canManage && (
          <Button onClick={() => setOpen(true)}><Plus /> New room</Button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <Select className="w-44" value={floorId} onChange={(e) => setFloorId(e.target.value)}>
          <option value="">All floors</option>
          {floors.data?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </Select>
        <Select className="w-44" value={roomTypeId} onChange={(e) => setRoomTypeId(e.target.value)}>
          <option value="">All room types</option>
          {roomTypes.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
        <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
        </Select>
      </div>

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState message={(query.error as Error).message} />}
      {query.data && query.data.length === 0 && <EmptyState message="No rooms match the filters." />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {query.data?.map((room) => (
          <button key={room.id} onClick={() => navigate(`/rooms/${room.id}`)} className="text-left">
            <Card className="h-full transition hover:shadow-md">
              <CardContent className="space-y-2 pt-5">
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold">Room {room.roomNumber}</span>
                  <StatusBadge status={room.status} />
                </div>
                <p className="text-sm text-slate-500">
                  {room.roomTypeName ?? 'No type'} · {room.floorName ?? 'No floor'} · sleeps {room.maxOccupancy}
                </p>
                <p className="text-sm font-medium">{money(room.baseRate)} <span className="font-normal text-slate-400">/ night</span></p>
                <p className="text-xs text-slate-400">Housekeeping: {room.housekeepingStatus.replace(/_/g, ' ')}</p>
              </CardContent>
            </Card>
          </button>
        ))}
      </div>

      <Modal open={open} title="Create room" onClose={() => setOpen(false)} wide draftKey="room-new" onReset={() => form.reset({ maxOccupancy: 2, baseRate: 0 })}>
        <form onSubmit={form.handleSubmit((v) => create.mutate(v))} className="grid gap-4 sm:grid-cols-2">
          <Field label="Room number *" error={form.formState.errors.roomNumber?.message}>
            <Input {...form.register('roomNumber')} placeholder="101" />
          </Field>
          <Field label="Name (optional)"><Input {...form.register('name')} /></Field>
          <Field label="Floor">
            <Select {...form.register('floorId')}>
              <option value="">—</option>
              {floors.data?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </Select>
          </Field>
          <Field label="Room type">
            <Select {...form.register('roomTypeId')}>
              <option value="">—</option>
              {roomTypes.data?.map((t) => <option key={t.id} value={t.id}>{t.name} ({money(t.baseRate)})</option>)}
            </Select>
          </Field>
          <Field label="Max occupancy"><Input type="number" min={1} {...form.register('maxOccupancy')} /></Field>
          <Field label="Base nightly rate"><Input type="number" min={0} step="0.01" {...form.register('baseRate')} /></Field>
          <Field label="Bed configuration"><Input {...form.register('bedConfig')} placeholder="1 king bed" /></Field>
          <Field label="Amenities"><Input {...form.register('amenities')} placeholder="Wi-Fi, TV, minibar" /></Field>
          <div className="sm:col-span-2"><Field label="Description"><Input {...form.register('description')} /></Field></div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Saving…' : 'Create room'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
