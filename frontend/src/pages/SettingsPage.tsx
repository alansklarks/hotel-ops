import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DatabaseBackup, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { api, type AppUser, type Employee } from '@/lib/api';
import { STARTUP_PAGES, resolveStartupPage } from '@/lib/routes';
import { useAuthStore } from '@/store/auth';
import { useUiStore } from '@/store/ui';
import { toast } from '@/store/toast';
import { useFloors, useHotel, useRoomTypes } from '@/hooks/useHotelData';
import { formatDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { ConfirmDialog, EmptyState, ErrorState, Field, LoadingState } from '@/components/Modal';

const TABS = ['My Preferences', 'Hotel', 'Inventory', 'Users & Employees', 'System & Backup', 'Audit Log'] as const;
type Tab = (typeof TABS)[number];
const ROLES = ['ADMIN', 'MANAGER', 'RECEPTIONIST', 'HOUSEKEEPING', 'MAINTENANCE', 'ACCOUNTANT'];

export default function SettingsPage() {
  const role = useAuthStore((s) => s.role);
  // Hoisted to the top level: calling this hook inside the conditional JSX
  // below changed the hook count when switching tabs and crashed the page
  // to a blank screen ("Rendered more hooks than during the previous render").
  const currentUsername = useAuthStore((s) => s.username);
  const canAdmin = role === 'ADMIN' || role === 'MANAGER';
  const [tab, setTab] = useState<Tab>('My Preferences');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-slate-500">Hotel configuration, users and system tools. Desktop preferences (port, minimize-to-tray, startup) live in the native tray <em>Settings</em> window.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`rounded-md px-3 py-2 text-sm font-medium ${tab === t ? 'bg-blue-600 text-white' : 'border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'My Preferences' && <MyPreferencesTab />}
      {tab === 'Hotel' && <HotelTab canEdit={canAdmin} />}
      {tab === 'Inventory' && <InventoryTab canEdit={canAdmin} />}
      {tab === 'Users & Employees' && <UsersTab isAdmin={role === 'ADMIN'} canManageEmployees={canAdmin} currentUsername={currentUsername} />}
      {tab === 'System & Backup' && <SystemTab isAdmin={role === 'ADMIN'} />}
      {tab === 'Audit Log' && (canAdmin ? <AuditTab /> : <ErrorState message="Audit log is available to Administrators and Managers." />)}
    </div>
  );
}

function MyPreferencesTab() {
  const { username, displayName, role, theme, setTheme, startupPage, setStartupPage } = useAuthStore();
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const [selected, setSelected] = useState(startupPage);

  const save = useMutation({
    mutationFn: (page: string) => api.put<{ startupPage: string }>('/auth/me/preferences', { startupPage: page }),
    onSuccess: (r) => { setStartupPage(r.startupPage); toast.success('Startup page saved to your account'); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-500">
        Signed in as <strong>{displayName ?? username}</strong> ({username}) · {role}
      </p>
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Startup page</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-slate-500">
              The page shown first after you sign in. Saved to your account, so it
              follows you on any device — it takes effect at your next sign-in.
            </p>
            <form onSubmit={(e) => { e.preventDefault(); save.mutate(selected); }} className="flex flex-wrap items-end gap-2">
              <div className="min-w-52 flex-1 space-y-1.5">
                <Field label="First page on startup / login">
                  <Select value={selected} onChange={(e) => setSelected(e.target.value)}>
                    {STARTUP_PAGES.map((p) => <option key={p.path} value={p.path}>{p.label} ({p.path})</option>)}
                  </Select>
                </Field>
              </div>
              <Button type="submit" disabled={save.isPending || selected === startupPage}>
                {save.isPending ? 'Saving…' : 'Save startup page'}
              </Button>
            </form>
            <p className="text-xs text-slate-400">
              Currently: {STARTUP_PAGES.find((p) => p.path === startupPage)?.label ?? startupPage} ({startupPage})
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>On this device</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-slate-500">These preferences apply to this installation only.</p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-44 space-y-1.5">
                <Field label="Theme">
                  <Select value={theme} onChange={(e) => setTheme(e.target.value as typeof theme)}>
                    <option value="system">System default</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </Select>
                </Field>
              </div>
              <div className="space-y-1.5">
                <Field label="Sidebar">
                  <Button type="button" variant="outline" onClick={toggleSidebar}>
                    {sidebarCollapsed ? 'Collapsed — expand' : 'Expanded — collapse'}
                  </Button>
                </Field>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function HotelTab({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const hotel = useHotel();
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Record<string, string>>('/settings') });
  const [extra, setExtra] = useState({ key: '', value: '' });

  const saveHotel = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.put('/hotel', body),
    onSuccess: () => { toast.success('Hotel saved'); qc.invalidateQueries({ queryKey: ['hotel'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const saveSettings = useMutation({
    mutationFn: (body: Record<string, string>) => api.put<Record<string, string>>('/settings', body),
    onSuccess: () => { toast.success('Settings saved'); qc.invalidateQueries({ queryKey: ['settings'] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  if (hotel.isLoading) return <LoadingState />;
  const h = hotel.data;
  const currencies = ['USD', 'EUR', 'GBP', 'GEL', 'TRY', 'AED'];
  const timezones = ['UTC', 'Asia/Tbilisi', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'Asia/Dubai'];

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Hotel profile {canEdit ? '' : '(read-only for your role)'}</CardTitle></CardHeader>
        <CardContent>
          {h ? (
            <form onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              saveHotel.mutate({
                name: fd.get('name'), address: fd.get('address'), phone: fd.get('phone'), email: fd.get('email'),
                timezone: fd.get('timezone'), currency: fd.get('currency'), taxRate: Number(fd.get('taxRate')),
              });
            }} className="grid gap-4 sm:grid-cols-2">
              <Field label="Hotel name"><Input name="name" defaultValue={h.name} disabled={!canEdit} /></Field>
              <Field label="Currency">
                <Select name="currency" defaultValue={h.currency} disabled={!canEdit}>
                  {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </Field>
              <div className="sm:col-span-2"><Field label="Address"><Input name="address" defaultValue={h.address ?? ''} disabled={!canEdit} /></Field></div>
              <Field label="Phone"><Input name="phone" defaultValue={h.phone ?? ''} disabled={!canEdit} /></Field>
              <Field label="Email"><Input name="email" defaultValue={h.email ?? ''} disabled={!canEdit} /></Field>
              <Field label="Timezone">
                <Select name="timezone" defaultValue={h.timezone} disabled={!canEdit}>
                  {timezones.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                </Select>
              </Field>
              <Field label="Tax rate (%)"><Input name="taxRate" type="number" step="0.01" min={0} defaultValue={h.taxRate} disabled={!canEdit} /></Field>
              {canEdit && <div className="sm:col-span-2"><Button type="submit" disabled={saveHotel.isPending}>{saveHotel.isPending ? 'Saving…' : 'Save hotel'}</Button></div>}
            </form>
          ) : <ErrorState message="Could not load hotel" />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Hotel settings (key/value)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {settings.isLoading && <LoadingState />}
          {settings.data && Object.entries(settings.data).length === 0 && <p className="text-sm text-slate-500">No custom settings yet.</p>}
          {settings.data && (
            <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const body: Record<string, string> = {}; fd.forEach((v, k) => { body[k] = String(v); }); saveSettings.mutate(body); }} className="space-y-2">
              {Object.entries(settings.data).map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 text-sm">
                  <span className="w-44 shrink-0 font-medium">{k}</span>
                  <Input name={k} defaultValue={v} disabled={!canEdit} />
                </div>
              ))}
              {canEdit && <Button size="sm" type="submit" disabled={saveSettings.isPending}>Save settings</Button>}
            </form>
          )}
          {canEdit && (
            <div className="flex gap-2 pt-2">
              <Input placeholder="key (e.g. checkin_time)" value={extra.key} onChange={(e) => setExtra({ ...extra, key: e.target.value })} />
              <Input placeholder="value" value={extra.value} onChange={(e) => setExtra({ ...extra, value: e.target.value })} />
              <Button variant="outline" disabled={!extra.key.trim()} onClick={() => { saveSettings.mutate({ [extra.key.trim()]: extra.value }); setExtra({ key: '', value: '' }); }}>Add</Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function InventoryTab({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const floors = useFloors();
  const roomTypes = useRoomTypes();
  const [floorName, setFloorName] = useState('');
  const [typeForm, setTypeForm] = useState({ name: '', code: '', maxOccupancy: '2', baseRate: '0', amenities: '' });
  const [deletingFloor, setDeletingFloor] = useState<number | null>(null);

  const invalidate = () => { qc.invalidateQueries({ queryKey: ['floors'] }); qc.invalidateQueries({ queryKey: ['room-types'] }); };
  const createFloor = useMutation({
    mutationFn: () => api.post('/floors', { name: floorName, sortOrder: (floors.data?.length ?? 0) + 1 }),
    onSuccess: () => { toast.success('Floor added'); setFloorName(''); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const deleteFloor = useMutation({
    mutationFn: (id: number) => api.delete(`/floors/${id}`),
    onSuccess: () => { toast.success('Floor deleted'); setDeletingFloor(null); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const createType = useMutation({
    mutationFn: () => api.post('/room-types', {
      name: typeForm.name, code: typeForm.code || null, maxOccupancy: Number(typeForm.maxOccupancy),
      baseRate: Number(typeForm.baseRate), amenities: typeForm.amenities || null,
    }),
    onSuccess: () => { toast.success('Room type added'); setTypeForm({ name: '', code: '', maxOccupancy: '2', baseRate: '0', amenities: '' }); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const deleteType = useMutation({
    mutationFn: (id: number) => api.delete(`/room-types/${id}`),
    onSuccess: () => { toast.success('Room type deleted'); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Floors</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {floors.data?.map((f) => (
            <div key={f.id} className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
              <span>{f.name}</span>
              {canEdit && <Button size="sm" variant="ghost" onClick={() => setDeletingFloor(f.id)}><Trash2 className="h-4 w-4" /></Button>}
            </div>
          ))}
          {canEdit && (
            <div className="flex gap-2 pt-2">
              <Input placeholder="Floor name (e.g. Second Floor)" value={floorName} onChange={(e) => setFloorName(e.target.value)} />
              <Button disabled={createFloor.isPending || !floorName.trim()} onClick={() => createFloor.mutate()}><Plus /> Add</Button>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Room types</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {roomTypes.data?.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
              <span>{t.name} <span className="text-slate-400">· sleeps {t.maxOccupancy} · default {t.baseRate}</span></span>
              {canEdit && <Button size="sm" variant="ghost" onClick={() => deleteType.mutate(t.id)}><Trash2 className="h-4 w-4" /></Button>}
            </div>
          ))}
          {canEdit && (
            <form onSubmit={(e) => { e.preventDefault(); createType.mutate(); }} className="space-y-2 pt-2">
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="Name (e.g. Family)" value={typeForm.name} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} required />
                <Input placeholder="Code" value={typeForm.code} onChange={(e) => setTypeForm({ ...typeForm, code: e.target.value })} />
                <Input type="number" min={1} placeholder="Max occupancy" value={typeForm.maxOccupancy} onChange={(e) => setTypeForm({ ...typeForm, maxOccupancy: e.target.value })} />
                <Input type="number" min={0} step="0.01" placeholder="Default rate" value={typeForm.baseRate} onChange={(e) => setTypeForm({ ...typeForm, baseRate: e.target.value })} />
              </div>
              <Input placeholder="Amenities" value={typeForm.amenities} onChange={(e) => setTypeForm({ ...typeForm, amenities: e.target.value })} />
              <Button type="submit" disabled={createType.isPending || !typeForm.name.trim()}><Plus /> Add room type</Button>
            </form>
          )}
        </CardContent>
      </Card>
      <ConfirmDialog open={deletingFloor != null} title="Delete floor"
        message="Delete this floor? Rooms keep their history; only the floor label is removed."
        confirmLabel="Delete floor"
        onCancel={() => setDeletingFloor(null)}
        onConfirm={() => deletingFloor && deleteFloor.mutate(deletingFloor)} />
    </div>
  );
}

function UsersTab({ isAdmin, canManageEmployees, currentUsername }: { isAdmin: boolean; canManageEmployees: boolean; currentUsername: string | null }) {
  const qc = useQueryClient();
  const [userForm, setUserForm] = useState({ username: '', password: '', displayName: '', email: '', role: 'RECEPTIONIST', startupPage: '/dashboard' });
  const [deletingUser, setDeletingUser] = useState<AppUser | null>(null);
  const [empForm, setEmpForm] = useState({ firstName: '', lastName: '', role: '', email: '', phone: '' });

  const users = useQuery({ queryKey: ['users'], queryFn: () => api.get<AppUser[]>('/users'), enabled: isAdmin });
  const employees = useQuery({ queryKey: ['employees'], queryFn: () => api.get<Employee[]>('/employees'), enabled: canManageEmployees });

  const invalidateUsers = () => qc.invalidateQueries({ queryKey: ['users'] });
  const createUser = useMutation({
    mutationFn: () => api.post<AppUser>('/users', userForm),
    onSuccess: () => { toast.success('User created'); setUserForm({ username: '', password: '', displayName: '', email: '', role: 'RECEPTIONIST', startupPage: '/dashboard' }); invalidateUsers(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const updateUser = useMutation({
    mutationFn: (args: { id: number; role?: string; enabled?: boolean; startupPage?: string }) => api.put<AppUser>(`/users/${args.id}`, args),
    onSuccess: () => { toast.success('User updated'); invalidateUsers(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const deleteUser = useMutation({
    mutationFn: (id: number) => api.delete(`/users/${id}`),
    onSuccess: () => { toast.success('User deleted'); setDeletingUser(null); invalidateUsers(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const createEmployee = useMutation({
    mutationFn: () => api.post<Employee>('/employees', empForm),
    onSuccess: () => { toast.success('Employee added'); setEmpForm({ firstName: '', lastName: '', role: '', email: '', phone: '' }); qc.invalidateQueries({ queryKey: ['employees'] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  if (!isAdmin) {
    return (
      <div className="space-y-5">
        <ErrorState message="User management is restricted to Administrators. Your role can run all front-desk operations." />
        {canManageEmployees && <EmployeesList employees={employees.data} loading={employees.isLoading} form={empForm} setForm={setEmpForm} onCreate={() => createEmployee.mutate()} creating={createEmployee.isPending} />}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader><CardTitle>Application users (Admin only)</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {users.isLoading && <LoadingState />}
          <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-slate-500 dark:border-slate-800">
                <th className="py-2">Username</th><th>Display name</th><th>Role</th><th>Startup page</th><th>Enabled</th><th></th>
              </tr>
            </thead>
            <tbody>
              {users.data?.map((u) => (
                <tr key={u.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-2 font-medium">{u.username}{u.username === currentUsername ? ' (you)' : ''}</td>
                  <td>{u.displayName ?? '—'}</td>
                  <td>
                    <Select className="h-8 w-40" value={u.role} onChange={(e) => updateUser.mutate({ id: u.id, role: e.target.value })}>
                      {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </Select>
                  </td>
                  <td>
                    <Select className="h-8 w-44" value={resolveStartupPage(u.startupPage)} onChange={(e) => updateUser.mutate({ id: u.id, startupPage: e.target.value })}>
                      {STARTUP_PAGES.map((p) => <option key={p.path} value={p.path}>{p.label}</option>)}
                    </Select>
                  </td>
                  <td>
                    <input type="checkbox" className="h-4 w-4" checked={u.enabled}
                      onChange={(e) => updateUser.mutate({ id: u.id, enabled: e.target.checked })} />
                  </td>
                  <td className="text-right">
                    <Button size="sm" variant="ghost" disabled={u.username === currentUsername} onClick={() => setDeletingUser(u)}><Trash2 className="h-4 w-4" /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); createUser.mutate(); }} className="grid gap-2 border-t pt-4 dark:border-slate-800 sm:grid-cols-3">
            <Input placeholder="Username *" value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} required />
            <Input type="password" placeholder="Password *" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} required />
            <Input placeholder="Display name" value={userForm.displayName} onChange={(e) => setUserForm({ ...userForm, displayName: e.target.value })} />
            <Input placeholder="Email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} />
            <Select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}>
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </Select>
            <Select value={userForm.startupPage} onChange={(e) => setUserForm({ ...userForm, startupPage: e.target.value })} title="Startup page (first page after login)">
              {STARTUP_PAGES.map((p) => <option key={p.path} value={p.path}>{p.label}</option>)}
            </Select>
            <Button type="submit" disabled={createUser.isPending}>Create user</Button>
          </form>
        </CardContent>
      </Card>

      {canManageEmployees && (
        <EmployeesList employees={employees.data} loading={employees.isLoading} form={empForm} setForm={setEmpForm} onCreate={() => createEmployee.mutate()} creating={createEmployee.isPending} />
      )}

      <ConfirmDialog open={!!deletingUser} title="Delete user"
        message={`Delete user "${deletingUser?.username}"? This cannot be undone.`}
        confirmLabel="Delete user"
        onCancel={() => setDeletingUser(null)}
        onConfirm={() => deletingUser && deleteUser.mutate(deletingUser.id)} />
    </div>
  );
}

function EmployeesList({ employees, loading, form, setForm, onCreate, creating }: {
  employees?: Employee[]; loading: boolean;
  form: { firstName: string; lastName: string; role: string; email: string; phone: string };
  setForm: (f: { firstName: string; lastName: string; role: string; email: string; phone: string }) => void;
  onCreate: () => void; creating: boolean;
}) {
  return (
    <Card>
      <CardHeader><CardTitle>Employees</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {loading && <LoadingState />}
        {!loading && employees?.length === 0 && <EmptyState message="No employees yet." />}
        {employees?.map((e) => (
          <div key={e.id} className="flex items-center justify-between text-sm">
            <span>{e.firstName} {e.lastName} <span className="text-slate-400">· {e.role ?? '—'} · {e.email ?? ''}</span></span>
            <StatusBadge status={e.active ? 'ACTIVE' : 'CANCELLED'} />
          </div>
        ))}
        <form onSubmit={(ev) => { ev.preventDefault(); onCreate(); }} className="grid gap-2 border-t pt-3 dark:border-slate-800 sm:grid-cols-3">
          <Input placeholder="First name *" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required />
          <Input placeholder="Last name *" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} required />
          <Input placeholder="Role (Housekeeping…)" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} />
          <Input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Button type="submit" disabled={creating}>Add employee</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function SystemTab({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const [restoreFile, setRestoreFile] = useState('');
  const [confirmRestore, setConfirmRestore] = useState(false);
  const status = useQuery({ queryKey: ['system-status'], queryFn: () => api.get<Record<string, unknown>>('/system/status') });
  const backups = useQuery({ queryKey: ['backups'], queryFn: () => api.get<Array<Record<string, string>>>('/system/backups'), enabled: isAdmin });

  const backup = useMutation({
    mutationFn: () => api.post<Record<string, string>>('/system/backup'),
    onSuccess: (r) => { toast.success(`Backup created: ${r.fileName}`); qc.invalidateQueries({ queryKey: ['backups'] }); qc.invalidateQueries({ queryKey: ['system-status'] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const restore = useMutation({
    mutationFn: () => api.post<Record<string, string>>('/system/restore', { fileName: restoreFile }),
    onSuccess: (r) => { toast.success(`${r.message}`); setConfirmRestore(false); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Server status</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {status.isLoading && <LoadingState />}
          {status.data && (
            <>
              <p>Status: <StatusBadge status={String(status.data.status)} /></p>
              <p>Version: <strong>{String(status.data.version)}</strong> · Java {String(status.data.javaVersion)}</p>
              <p>Database: <span className="break-all">{String(status.data.databaseFile)}</span></p>
              <p>Size: {(Number(status.data.databaseSizeBytes) / 1024).toFixed(1)} KB</p>
              <p className="text-xs text-slate-400">Server binds to localhost only. Port and tray behaviour are configured in the native desktop Settings window.</p>
            </>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Backup &amp; restore</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!isAdmin ? (
            <p>Backups are restricted to Administrators. Your data directory is still backed up automatically by the desktop app when configured.</p>
          ) : (
            <>
              <p>Backups use SQLite <code>VACUUM INTO</code> (consistent copy, safe while running).</p>
              <Button onClick={() => backup.mutate()} disabled={backup.isPending}><DatabaseBackup /> {backup.isPending ? 'Backing up…' : 'Create backup now'}</Button>
              {backups.data && backups.data.length > 0 && (
                <div className="space-y-2">
                  <div className="space-y-1">
                    {backups.data.map((b) => (
                      <button key={b.fileName} onClick={() => setRestoreFile(b.fileName)}
                        className={`block w-full rounded-md border px-3 py-2 text-left ${restoreFile === b.fileName ? 'border-blue-500 bg-blue-50 dark:bg-blue-950' : 'border-slate-200 dark:border-slate-800'}`}>
                        {b.fileName}
                      </button>
                    ))}
                  </div>
                  <Button variant="destructive" disabled={!restoreFile || restore.isPending} onClick={() => setConfirmRestore(true)}>
                    <RotateCcw /> Stage restore (restart required)
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
      <ConfirmDialog open={confirmRestore} title="Restore database?"
        message={`Stage "${restoreFile}" for restore? The current database is untouched until you restart the application, at which point it will be replaced with this backup.`}
        confirmLabel="Stage restore"
        onCancel={() => setConfirmRestore(false)}
        onConfirm={() => restore.mutate()} />
    </div>
  );
}

function AuditTab() {
  const logs = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => api.get<Array<Record<string, unknown>>>('/audit-logs?limit=100'),
  });
  return (
    <Card>
      <CardHeader><CardTitle>Audit log</CardTitle></CardHeader>
      <CardContent className="overflow-x-auto p-0 pt-0">
        {logs.isLoading && <LoadingState />}
        {logs.isError && <ErrorState message={(logs.error as Error).message} />}
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b text-left text-xs uppercase text-slate-500 dark:border-slate-800">
              <th className="px-4 py-3">Time</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.data?.map((l, i) => (
              <tr key={i} className="border-b border-slate-100 dark:border-slate-800">
                <td className="px-4 py-2 whitespace-nowrap">{formatDateTime(String(l.createdAt))}</td>
                <td>{String(l.username ?? '—')}</td>
                <td className="font-medium">{String(l.action)}</td>
                <td>{String(l.entityType ?? '—')} #{String(l.entityId ?? '—')}</td>
                <td className="text-slate-500">{String(l.details ?? '')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {logs.data?.length === 0 && <EmptyState message="No audit entries yet." />}
      </CardContent>
    </Card>
  );
}
