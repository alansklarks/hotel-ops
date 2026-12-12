import { useId, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api, type Guest } from '@/lib/api';
import { toast } from '@/store/toast';
import { dateFormatHint, formatDate, money, todayISO } from '@/lib/utils';
import DatePicker from '@/components/DatePicker';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { useGuests } from '@/hooks/useHotelData';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { ErrorState, Field, LoadingState } from '@/components/Modal';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { previousIdDocumentTypes, type GuestFormValues } from './GuestsPage';

const schema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional(),
  country: z.string().optional(),
  address: z.string().optional(),
  idDocumentType: z.string().optional(),
  idDocumentNumber: z.string().optional(),
  dateOfBirth: z.string().optional(),
  notes: z.string().optional(),
  preferences: z.string().optional(),
});

interface GuestHistory {
  guest: Guest;
  reservations: Array<Record<string, unknown>>;
  stays: Array<Record<string, unknown>>;
  payments: Array<Record<string, unknown>>;
}

export default function GuestDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'reservations' | 'stays' | 'payments'>('reservations');
  const history = useQuery({ queryKey: ['guest-history', id], queryFn: () => api.get<GuestHistory>(`/guests/${id}/history`) });

  const form = useForm<GuestFormValues>({ resolver: zodResolver(schema) });
  const allGuests = useGuests();
  const idDocumentTypes = useMemo(() => previousIdDocumentTypes(allGuests.data), [allGuests.data]);
  const datalistId = useId();
  const dateOfBirth = form.watch('dateOfBirth');

  const save = useMutation({
    mutationFn: (values: GuestFormValues) => api.put<Guest>(`/guests/${id}`, {
      ...values,
      email: values.email || null,
      dateOfBirth: values.dateOfBirth || null,
    }),
    onSuccess: () => { toast.success('Guest updated'); qc.invalidateQueries({ queryKey: ['guest-history', id] }); qc.invalidateQueries({ queryKey: ['guests'] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  if (history.isLoading) return <LoadingState />;
  if (history.isError || !history.data) return <ErrorState message={(history.error as Error)?.message ?? 'Guest not found'} />;
  const g = history.data.guest;

  // Prefill once data arrives (controlled via defaultValue on first render is
  // simpler: fields below use defaultValue from g).
  return (
    <div className="space-y-5">
      <button onClick={() => navigate('/guests')} className="text-sm text-blue-600 hover:underline">← Guests</button>
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">{g.firstName} {g.lastName}</h1>
        {g.returningGuest && <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">Returning guest</Badge>}
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Profile</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="First name"><Input defaultValue={g.firstName} {...form.register('firstName')} /></Field>
                <Field label="Last name"><Input defaultValue={g.lastName} {...form.register('lastName')} /></Field>
                <Field label="Email"><Input type="email" defaultValue={g.email ?? ''} {...form.register('email')} /></Field>
                <Field label="Phone"><Input defaultValue={g.phone ?? ''} {...form.register('phone')} /></Field>
                <Field label="Country"><Input defaultValue={g.country ?? ''} {...form.register('country')} /></Field>
                <Field label="Date of birth" hint={dateFormatHint(dateOfBirth ?? g.dateOfBirth)}>
                  <Controller
                    control={form.control}
                    name="dateOfBirth"
                    defaultValue={g.dateOfBirth ?? ''}
                    render={({ field }) => (
                      <DatePicker value={field.value ?? ''} onChange={field.onChange} max={todayISO()} />
                    )}
                  />
                </Field>
                <div className="sm:col-span-2"><Field label="Address"><Input defaultValue={g.address ?? ''} {...form.register('address')} /></Field></div>
                <Field label="ID document type" hint="Pick a previous type or type a new one">
                  <Input list={datalistId} defaultValue={g.idDocumentType ?? ''} {...form.register('idDocumentType')} />
                  <datalist id={datalistId}>
                    {idDocumentTypes.map((t) => <option key={t} value={t} />)}
                  </datalist>
                </Field>
                <Field label="ID document number"><Input defaultValue={g.idDocumentNumber ?? ''} {...form.register('idDocumentNumber')} /></Field>
                <div className="sm:col-span-2"><Field label="Preferences"><Textarea rows={4} defaultValue={g.preferences ?? ''} {...form.register('preferences')} /></Field></div>
                <div className="sm:col-span-2"><Field label="Internal notes"><Textarea rows={4} defaultValue={g.notes ?? ''} {...form.register('notes')} /></Field></div>
              </div>
              <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save changes'}</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>History</CardTitle>
            <div className="flex gap-2 pt-2">
              {(['reservations', 'stays', 'payments'] as const).map((t) => (
                <button key={t} onClick={() => setTab(t)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium capitalize ${tab === t ? 'bg-blue-600 text-white' : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700'}`}>
                  {t} ({history.data[t].length})
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {tab === 'reservations' && history.data.reservations.map((r, i) => (
              <div key={i} className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 dark:border-slate-800">
                <span>#{String(r.id)} · {formatDate(String(r.checkInDate))} → {formatDate(String(r.checkOutDate))}<br />
                  <span className="text-xs text-slate-400">Total {money(Number(r.totalAmount))} · Deposit {money(Number(r.depositAmount))}</span></span>
                <StatusBadge status={String(r.status)} />
              </div>
            ))}
            {tab === 'stays' && history.data.stays.map((s, i) => (
              <div key={i} className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 dark:border-slate-800">
                <span>Stay #{String(s.id)} · Room #{String(s.roomId)}<br />
                  <span className="text-xs text-slate-400">In {formatDate(String(s.actualCheckIn))} · Out {s.actualCheckOut ? formatDate(String(s.actualCheckOut)) : 'in-house'}</span></span>
                <StatusBadge status={String(s.status)} />
              </div>
            ))}
            {tab === 'payments' && history.data.payments.map((p, i) => (
              <div key={i} className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 dark:border-slate-800">
                <span>{money(Number(p.amount))} · {String(p.method)} · {formatDate(String(p.receivedAt))}</span>
                <StatusBadge status={String(p.type)} />
              </div>
            ))}
            {history.data[tab].length === 0 && <p className="text-slate-500">No {tab} yet.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
