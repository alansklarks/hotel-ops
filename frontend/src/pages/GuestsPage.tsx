import { useId, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { api, type Guest } from '@/lib/api';
import { toast } from '@/store/toast';
import { useGuests } from '@/hooks/useHotelData';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Textarea } from '@/components/ui/input';
import { useFormDraft } from '@/hooks/useFormDraft';
import { dateFormatHint, todayISO } from '@/lib/utils';
import DatePicker from '@/components/DatePicker';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState, Field, LoadingState, Modal } from '@/components/Modal';

const schema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phone: z.string().optional(),
  country: z.string().optional(),
  address: z.string().optional(),
  idDocumentType: z.string().optional(),
  idDocumentNumber: z.string().optional(),
  dateOfBirth: z.string().optional(),
  notes: z.string().optional(),
  preferences: z.string().optional(),
});
export type GuestFormValues = z.infer<typeof schema>;

export const COMMON_ID_DOCUMENT_TYPES = ['Passport', 'National ID', 'Driving Licence', 'Residence Permit', 'Birth Certificate', 'Other'];

/** Document types entered for previous guests (plus common defaults) — used
 *  to populate the ID document type dropdown/datalist. */
export function previousIdDocumentTypes(guests?: Guest[] | null): string[] {
  const seen = new Set<string>();
  const types: string[] = [];
  for (const g of guests ?? []) {
    const t = g.idDocumentType?.trim();
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      types.push(t);
    }
  }
  for (const t of COMMON_ID_DOCUMENT_TYPES) {
    if (!seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      types.push(t);
    }
  }
  return types;
}

export function GuestFormFields({ form, idDocumentTypes }: {
  form: ReturnType<typeof useForm<GuestFormValues>>;
  idDocumentTypes?: string[];
}) {
  const { register } = form;
  const datalistId = useId();
  const dateOfBirth = form.watch('dateOfBirth');
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="First name *"><Input {...register('firstName')} /></Field>
      <Field label="Last name *"><Input {...register('lastName')} /></Field>
      <Field label="Email"><Input type="email" {...register('email')} /></Field>
      <Field label="Phone"><Input {...register('phone')} /></Field>
      <Field label="Country"><Input {...register('country')} /></Field>
      <Field label="Date of birth" hint={dateFormatHint(dateOfBirth)}>
        <Controller
          control={form.control}
          name="dateOfBirth"
          render={({ field }) => (
            <DatePicker value={field.value ?? ''} onChange={field.onChange} max={todayISO()} />
          )}
        />
      </Field>
      <div className="sm:col-span-2"><Field label="Address"><Input {...register('address')} /></Field></div>
      <Field label="ID document type" hint="Pick a previous type or type a new one">
        <Input list={datalistId} {...register('idDocumentType')} placeholder="Passport" />
        <datalist id={datalistId}>
          {(idDocumentTypes ?? COMMON_ID_DOCUMENT_TYPES).map((t) => <option key={t} value={t} />)}
        </datalist>
      </Field>
      <Field label="ID document number"><Input {...register('idDocumentNumber')} /></Field>
      <div className="sm:col-span-2">
        <Field label="Preferences">
          <Textarea rows={4} {...register('preferences')} placeholder="High floor, quiet room, dietary requests…" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Internal notes">
          <Textarea rows={4} {...register('notes')} placeholder="Staff-only notes…" />
        </Field>
      </div>
    </div>
  );
}

export default function GuestsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const guests = useGuests(q.trim());
  const allGuests = useGuests();
  const idDocumentTypes = useMemo(() => previousIdDocumentTypes(allGuests.data), [allGuests.data]);
  const form = useForm<GuestFormValues>({ resolver: zodResolver(schema) });
  const { clear: clearGuestDraft } = useFormDraft(form, 'guest-new', 'new');

  const create = useMutation({
    mutationFn: (values: GuestFormValues) => api.post<Guest>('/guests', {
      ...values,
      email: values.email || null,
      dateOfBirth: values.dateOfBirth || null,
    }),
    onSuccess: () => { toast.success('Guest registered'); clearGuestDraft(); setOpen(false); form.reset(); qc.invalidateQueries({ queryKey: ['guests'] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Guests</h1>
          <p className="text-sm text-slate-500">Search by name or email. Returning guests are flagged.</p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus /> New guest</Button>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <Input className="pl-9" placeholder="Search guests…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {guests.isLoading && <LoadingState />}
      {guests.isError && <ErrorState message={(guests.error as Error).message} />}
      {guests.data && guests.data.length === 0 && <EmptyState message="No guests found." />}
      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500 dark:border-slate-800">
                <th className="px-4 py-3">Guest</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Country</th><th className="px-4 py-3">Stays</th><th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {guests.data?.map((g) => (
                <tr key={g.id} onClick={() => navigate(`/guests/${g.id}`)} className="cursor-pointer border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60">
                  <td className="px-4 py-3 font-medium">{g.firstName} {g.lastName} {g.returningGuest && <Badge className="ml-1 bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">Returning</Badge>}</td>
                  <td className="px-4 py-3 text-slate-500">{g.email ?? '—'}<br />{g.phone ?? ''}</td>
                  <td className="px-4 py-3">{g.country ?? '—'}</td>
                  <td className="px-4 py-3">{g.reservationCount}</td>
                  <td className="px-4 py-3 text-right text-blue-600">View →</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal open={open} title="Register guest" onClose={() => setOpen(false)} wide draftKey="guest-new" onReset={() => form.reset()}>
        <form onSubmit={form.handleSubmit((v) => create.mutate(v))} className="space-y-4">
          <GuestFormFields form={form} idDocumentTypes={idDocumentTypes} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Saving…' : 'Register guest'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
