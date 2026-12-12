import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, type HousekeepingTask } from '@/lib/api';
import { toast } from '@/store/toast';
import { useRooms } from '@/hooks/useHotelData';
import { formatDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { EmptyState, ErrorState, Field, LoadingState, Modal } from '@/components/Modal';

const TASK_TYPES = ['STANDARD_CLEANING', 'DEEP_CLEANING', 'ROOM_INSPECTION', 'LINEN_REPLACEMENT', 'BATHROOM_CLEANING', 'RESTOCKING', 'SPECIAL_GUEST_REQUEST'];
const STATUSES = ['', 'PENDING', 'CLEANING', 'CLEAN', 'INSPECTED', 'REQUIRES_ATTENTION'];
const INITIAL_FORM = { roomId: '', taskType: 'STANDARD_CLEANING', priority: 'NORMAL', assignedTo: '', notes: '' };

export default function HousekeepingPage() {
  const qc = useQueryClient();
  const rooms = useRooms();
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);

  const tasks = useQuery({
    queryKey: ['housekeeping', status],
    queryFn: () => api.get<HousekeepingTask[]>(`/housekeeping/tasks${status ? `?status=${status}` : ''}`),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['housekeeping'] });
    qc.invalidateQueries({ queryKey: ['rooms'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const action = useMutation({
    mutationFn: async ({ id, kind }: { id: number; kind: 'start' | 'complete' | 'inspect' }) =>
      kind === 'inspect'
        ? api.post<HousekeepingTask>(`/housekeeping/tasks/${id}/inspect`, { result: 'Passed' })
        : api.post<HousekeepingTask>(`/housekeeping/tasks/${id}/${kind}`),
    onSuccess: (t) => { toast.success(`Task for Room ${t.roomNumber}: ${t.status.replace(/_/g, ' ')}`); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  const create = useMutation({
    mutationFn: () => api.post<HousekeepingTask>('/housekeeping/tasks', {
      roomId: Number(form.roomId),
      taskType: form.taskType,
      priority: form.priority,
      assignedTo: form.assignedTo || null,
      notes: form.notes || null,
    }),
    onSuccess: () => { toast.success('Housekeeping task created'); setForm(INITIAL_FORM); setOpen(false); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  const list = tasks.data ?? [];
  const overdueCount = list.filter((t) => t.status === 'PENDING').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Housekeeping</h1>
          <p className="text-sm text-slate-500">{overdueCount} task(s) waiting · Rooms need inspection before check-in.</p>
        </div>
        <div className="flex gap-2">
          <Select className="w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.filter(Boolean).map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
          </Select>
          <Button onClick={() => setOpen(true)}><Plus /> New task</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(['PENDING', 'CLEANING', 'CLEAN', 'INSPECTED'] as const).map((s) => (
          <Card key={s}>
            <CardContent className="pt-5">
              <p className="text-2xl font-bold">{list.filter((t) => t.status === s).length}</p>
              <p className="text-xs text-slate-500">{s.replace(/_/g, ' ')}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {tasks.isLoading && <LoadingState />}
      {tasks.isError && <ErrorState message={(tasks.error as Error).message} />}
      {list.length === 0 && !tasks.isLoading && <EmptyState message="No housekeeping tasks." />}
      <Card>
        <CardHeader><CardTitle>Tasks</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {list.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
              <span>
                <span className="font-medium">Room {t.roomNumber}</span> · {t.taskType.replace(/_/g, ' ')}
                <span className="block text-xs text-slate-500">
                  Priority {t.priority} · {t.assignedTo ? `Assigned: ${t.assignedTo} · ` : ''}Created {formatDateTime(t.createdAt)}
                  {t.notes ? ` · ${t.notes}` : ''}
                  {t.inspectionResult ? ` · Inspection: ${t.inspectionResult}` : ''}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <StatusBadge status={t.status} />
                {t.status === 'PENDING' && <Button size="sm" variant="secondary" disabled={action.isPending} onClick={() => action.mutate({ id: t.id, kind: 'start' })}>Start</Button>}
                {t.status === 'CLEANING' && <Button size="sm" variant="secondary" disabled={action.isPending} onClick={() => action.mutate({ id: t.id, kind: 'complete' })}>Mark clean</Button>}
                {t.status === 'CLEAN' && <Button size="sm" disabled={action.isPending} onClick={() => action.mutate({ id: t.id, kind: 'inspect' })}>Inspect & pass</Button>}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Modal open={open} title="New housekeeping task" onClose={() => setOpen(false)} onReset={() => setForm(INITIAL_FORM)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Room">
            <Select value={form.roomId} onChange={(e) => setForm({ ...form, roomId: e.target.value })}>
              <option value="">Select room…</option>
              {rooms.data?.map((r) => <option key={r.id} value={r.id}>Room {r.roomNumber} — {r.status.replace(/_/g, ' ')}</option>)}
            </Select>
          </Field>
          <Field label="Task type">
            <Select value={form.taskType} onChange={(e) => setForm({ ...form, taskType: e.target.value })}>
              {TASK_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </Field>
          <Field label="Assigned to (name)"><Input value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Field label="Notes"><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field></div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button disabled={create.isPending || !form.roomId} onClick={() => create.mutate()}>
            {create.isPending ? 'Creating…' : 'Create task'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
