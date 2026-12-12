import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, type MaintenanceTask } from '@/lib/api';
import { toast } from '@/store/toast';
import { useRooms } from '@/hooks/useHotelData';
import { formatDate, money, todayISO } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { EmptyState, ErrorState, Field, LoadingState, Modal } from '@/components/Modal';

function initialForm() {
  return {
    roomId: '', title: '', description: '', priority: 'NORMAL', assignedTo: '', cost: '',
    blockRoom: true, outOfService: false, blockFrom: todayISO(), blockTo: todayISO(3),
  };
}

const NEXT_STATUS: Record<string, string> = {
  OPEN: 'ASSIGNED', ASSIGNED: 'IN_PROGRESS', IN_PROGRESS: 'WAITING_FOR_PARTS', WAITING_FOR_PARTS: 'COMPLETED',
};

export default function MaintenancePage() {
  const qc = useQueryClient();
  const rooms = useRooms();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [costDraft, setCostDraft] = useState<Record<number, string>>({});

  const tasks = useQuery({ queryKey: ['maintenance'], queryFn: () => api.get<MaintenanceTask[]>('/maintenance/tasks') });
  const blocks = useQuery({ queryKey: ['room-blocks'], queryFn: () => api.get<Array<Record<string, unknown>>>('/maintenance/tasks/blocks') });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['maintenance'] });
    qc.invalidateQueries({ queryKey: ['room-blocks'] });
    qc.invalidateQueries({ queryKey: ['rooms'] });
    qc.invalidateQueries({ queryKey: ['calendar-events'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const create = useMutation({
    mutationFn: () => api.post<MaintenanceTask>('/maintenance/tasks', {
      roomId: form.roomId ? Number(form.roomId) : null,
      title: form.title,
      description: form.description || null,
      priority: form.priority,
      assignedTo: form.assignedTo || null,
      cost: form.cost ? Number(form.cost) : 0,
      blockRoom: form.blockRoom && !!form.roomId,
      outOfService: form.outOfService && !!form.roomId,
      blockFrom: form.blockFrom,
      blockTo: form.blockTo,
    }),
    onSuccess: () => { toast.success('Maintenance task created' + (form.blockRoom ? ' — room blocked from reservations' : '')); setForm(initialForm()); setOpen(false); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  const update = useMutation({
    mutationFn: (args: { id: number; status?: string; cost?: number }) =>
      api.put<MaintenanceTask>(`/maintenance/tasks/${args.id}`, args),
    onSuccess: (t) => { toast.success(`Task "${t.title}" → ${t.status.replace(/_/g, ' ')}`); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Maintenance</h1>
          <p className="text-sm text-slate-500">Blocked rooms cannot be reserved. Completing a task restores the room.</p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus /> New request</Button>
      </div>

      {tasks.isLoading && <LoadingState />}
      {tasks.isError && <ErrorState message={(tasks.error as Error).message} />}
      {tasks.data && tasks.data.length === 0 && <EmptyState message="No maintenance tasks." />}
      <Card>
        <CardHeader><CardTitle>Tasks</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {tasks.data?.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
              <span>
                <span className="font-medium">{t.title}</span>
                {t.roomNumber && <span className="text-slate-500"> · Room {t.roomNumber}</span>}
                <span className="block text-xs text-slate-500">
                  {t.priority} priority{t.assignedTo ? ` · ${t.assignedTo}` : ''} · Created {formatDate(t.createdAt)}
                  {t.description ? ` · ${t.description}` : ''}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1 text-xs text-slate-500">
                  <Input className="h-8 w-24" type="number" min={0} step="0.01" placeholder={String(t.cost)}
                    value={costDraft[t.id] ?? ''} onChange={(e) => setCostDraft({ ...costDraft, [t.id]: e.target.value })} />
                  <Button size="sm" variant="outline" disabled={update.isPending || !costDraft[t.id]}
                    onClick={() => update.mutate({ id: t.id, cost: Number(costDraft[t.id]) })}>Cost</Button>
                </span>
                <StatusBadge status={t.status} />
                {NEXT_STATUS[t.status] && (
                  <>
                    <Button size="sm" variant="secondary" disabled={update.isPending}
                      onClick={() => update.mutate({ id: t.id, status: NEXT_STATUS[t.status] })}>
                      → {NEXT_STATUS[t.status].replace(/_/g, ' ')}
                    </Button>
                    {t.status !== 'OPEN' && (
                      <Button size="sm" disabled={update.isPending}
                        onClick={() => update.mutate({ id: t.id, status: 'COMPLETED' })}>Complete</Button>
                    )}
                  </>
                )}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {!!blocks.data?.length && (
        <Card>
          <CardHeader><CardTitle>Active room blocks</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {blocks.data.filter((b) => b.active).map((b, i) => (
              <p key={i}>Room {String(b.roomNumber)} · {formatDate(String(b.startDate))} → {formatDate(String(b.endDate))} · {String(b.reason ?? '')}</p>
            ))}
          </CardContent>
        </Card>
      )}

      <Modal open={open} title="New maintenance request" onClose={() => setOpen(false)} wide onReset={() => setForm(initialForm())}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title *"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Leaking faucet" /></Field>
          <Field label="Room (optional)">
            <Select value={form.roomId} onChange={(e) => setForm({ ...form, roomId: e.target.value })}>
              <option value="">Whole hotel / none</option>
              {rooms.data?.map((r) => <option key={r.id} value={r.id}>Room {r.roomNumber}</option>)}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </Field>
          <Field label="Assigned to"><Input value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })} /></Field>
          <Field label="Estimated cost"><Input type="number" min={0} step="0.01" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} /></Field>
          <Field label="Description"><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="h-4 w-4" checked={form.blockRoom} onChange={(e) => setForm({ ...form, blockRoom: e.target.checked })} />
            Block room from reservations during maintenance
          </label>
          <Field label="Block from"><Input type="date" value={form.blockFrom} onChange={(e) => setForm({ ...form, blockFrom: e.target.value })} /></Field>
          <Field label="Block to"><Input type="date" value={form.blockTo} onChange={(e) => setForm({ ...form, blockTo: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="h-4 w-4" checked={form.outOfService} onChange={(e) => setForm({ ...form, outOfService: e.target.checked })} />
            Mark room out of service until completed
          </label>
        </div>
        <p className="mt-2 text-xs text-slate-400">Cost shown: {form.cost ? money(Number(form.cost)) : money(0)}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button disabled={create.isPending || !form.title.trim()} onClick={() => create.mutate()}>
            {create.isPending ? 'Creating…' : 'Create request'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
