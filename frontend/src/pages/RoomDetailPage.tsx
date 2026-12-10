import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { useFloors, useRoomTypes } from '@/hooks/useHotelData';
import { formatDate, money, todayISO } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { ConfirmDialog, ErrorState, Field, LoadingState } from '@/components/Modal';

interface Availability { available: boolean; effectiveStatus: string; blocked: boolean; occupied: boolean; conflicts: unknown[] }
interface History { room: import('@/lib/api').Room; reservations: Array<Record<string, unknown>>; housekeepingTasks: Array<Record<string, unknown>>; maintenanceTasks: Array<Record<string, unknown>> }

export default function RoomDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.role);
  const canManage = role === 'ADMIN' || role === 'MANAGER';
  const floors = useFloors();
  const roomTypes = useRoomTypes();
  const history = useQuery({ queryKey: ['room-history', id], queryFn: () => api.get<History>(`/rooms/${id}/history`) });
  const room = history.data?.room;

  const [form, setForm] = useState<Record<string, string>>({});
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO(7));
  const [confirmArchive, setConfirmArchive] = useState(false);
  const availability = useQuery({
    queryKey: ['room-availability', id, from, to],
    queryFn: () => api.get<Availability>(`/rooms/${id}/availability?from=${from}&to=${to}`),
    enabled: !!id && !!from && !!to,
  });

  const save = useMutation({
    mutationFn: () => api.put(`/rooms/${id}`, {
      roomNumber: form.roomNumber ?? room?.roomNumber,
      name: form.name ?? room?.name ?? null,
      floorId: form.floorId !== undefined ? (form.floorId ? Number(form.floorId) : null) : room?.floorId ?? null,
      roomTypeId: form.roomTypeId !== undefined ? (form.roomTypeId ? Number(form.roomTypeId) : null) : room?.roomTypeId ?? null,
      maxOccupancy: Number(form.maxOccupancy ?? room?.maxOccupancy ?? 2),
      bedConfig: form.bedConfig ?? room?.bedConfig ?? null,
      description: form.description ?? room?.description ?? null,
      amenities: form.amenities ?? room?.amenities ?? null,
      baseRate: Number(form.baseRate ?? room?.baseRate ?? 0),
    }),
    onSuccess: () => { toast.success('Room saved'); qc.invalidateQueries({ queryKey: ['room-history', id] }); qc.invalidateQueries({ queryKey: ['rooms'] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  const toggleOutOfService = useMutation({
    mutationFn: () => api.post(`/rooms/${id}/out-of-service?value=${!room?.outOfService}`),
    onSuccess: () => { toast.success(room?.outOfService ? 'Room back in service' : 'Room marked out of service'); qc.invalidateQueries({ queryKey: ['room-history', id] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  const archive = useMutation({
    mutationFn: () => room?.archived ? api.post(`/rooms/${id}/restore`) : api.delete(`/rooms/${id}`),
    onSuccess: () => { toast.success(room?.archived ? 'Room restored' : 'Room archived'); navigate('/rooms'); },
    onError: (e) => toast.error((e as Error).message),
  });

  if (history.isLoading) return <LoadingState />;
  if (history.isError || !room) return <ErrorState message={(history.error as Error)?.message ?? 'Room not found'} />;

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button onClick={() => navigate('/rooms')} className="text-sm text-blue-600 hover:underline">← Rooms</button>
          <h1 className="flex items-center gap-3 text-2xl font-bold">Room {room.roomNumber} <StatusBadge status={room.status} /></h1>
          <p className="text-sm text-slate-500">{room.roomTypeName} · {room.floorName} · Housekeeping: {room.housekeepingStatus.replace(/_/g, ' ')}</p>
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => toggleOutOfService.mutate()}>
              {room.outOfService ? 'Return to service' : 'Mark out of service'}
            </Button>
            {room.archived
              ? <Button onClick={() => archive.mutate()}>Restore room</Button>
              : <Button variant="destructive" onClick={() => setConfirmArchive(true)}>Archive room</Button>}
          </div>
        )}
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Room details {canManage ? '' : '(read-only)'}</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Room number"><Input defaultValue={room.roomNumber} disabled={!canManage} onChange={(e) => set('roomNumber', e.target.value)} /></Field>
            <Field label="Name"><Input defaultValue={room.name ?? ''} disabled={!canManage} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="Floor">
              <Select defaultValue={room.floorId ?? ''} disabled={!canManage} onChange={(e) => set('floorId', e.target.value)}>
                <option value="">—</option>
                {floors.data?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </Select>
            </Field>
            <Field label="Room type">
              <Select defaultValue={room.roomTypeId ?? ''} disabled={!canManage} onChange={(e) => set('roomTypeId', e.target.value)}>
                <option value="">—</option>
                {roomTypes.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
            <Field label="Max occupancy"><Input type="number" min={1} defaultValue={room.maxOccupancy} disabled={!canManage} onChange={(e) => set('maxOccupancy', e.target.value)} /></Field>
            <Field label="Base rate / night"><Input type="number" min={0} step="0.01" defaultValue={room.baseRate} disabled={!canManage} onChange={(e) => set('baseRate', e.target.value)} /></Field>
            <Field label="Bed configuration"><Input defaultValue={room.bedConfig ?? ''} disabled={!canManage} onChange={(e) => set('bedConfig', e.target.value)} /></Field>
            <Field label="Amenities"><Input defaultValue={room.amenities ?? ''} disabled={!canManage} onChange={(e) => set('amenities', e.target.value)} /></Field>
            <div className="sm:col-span-2"><Field label="Description"><Input defaultValue={room.description ?? ''} disabled={!canManage} onChange={(e) => set('description', e.target.value)} /></Field></div>
            {canManage && <div className="sm:col-span-2"><Button onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</Button></div>}
          </CardContent>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader><CardTitle>Availability check</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
                <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
              </div>
              {availability.data && (
                <p className="text-sm">
                  {availability.data.available
                    ? <span className="font-medium text-emerald-700 dark:text-emerald-400">Available for {formatDate(from)} → {formatDate(to)}</span>
                    : <span className="font-medium text-red-600">Not available ({availability.data.effectiveStatus.replace(/_/g, ' ')})</span>}
                  {availability.data.conflicts.length > 0 && ` · ${availability.data.conflicts.length} conflicting reservation(s)`}
                </p>
              )}
              <p className="text-xs text-slate-400">Rate: {money(room.baseRate)}/night. Final availability is always validated by the backend when booking.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>History</CardTitle></CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <h4 className="mb-1 font-medium">Reservations ({history.data!.reservations.length})</h4>
                {history.data!.reservations.slice(0, 5).map((r, i) => (
                  <p key={i} className="text-slate-500">#{String(r.id)} · {formatDate(String(r.checkInDate))} → {formatDate(String(r.checkOutDate))} · {String(r.status)}</p>
                ))}
              </div>
              <div>
                <h4 className="mb-1 font-medium">Housekeeping ({history.data!.housekeepingTasks.length})</h4>
                {history.data!.housekeepingTasks.slice(0, 5).map((t, i) => (
                  <p key={i} className="text-slate-500">{String(t.taskType).replace(/_/g, ' ')} · {String(t.status)} · {formatDate(String(t.createdAt))}</p>
                ))}
              </div>
              <div>
                <h4 className="mb-1 font-medium">Maintenance ({history.data!.maintenanceTasks.length})</h4>
                {history.data!.maintenanceTasks.slice(0, 5).map((t, i) => (
                  <p key={i} className="text-slate-500">{String(t.title)} · {String(t.status)}</p>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog open={confirmArchive} title="Archive room" confirmLabel="Archive"
        message={`Archive room ${room.roomNumber}? It will no longer be bookable, but its history is preserved.`}
        onCancel={() => setConfirmArchive(false)}
        onConfirm={() => { setConfirmArchive(false); archive.mutate(); }} />
    </div>
  );
}
