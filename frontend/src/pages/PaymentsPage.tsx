import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Plus } from 'lucide-react';
import { api, downloadAuthFile, type Invoice, type Payment, type Reservation } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { formatDate, money } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { EmptyState, ErrorState, Field, LoadingState, Modal } from '@/components/Modal';

const INITIAL_PAYMENT_FORM = { reservationId: '', amount: '', method: 'CASH', type: 'PAYMENT', reference: '' };

export default function PaymentsPage() {
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.role);
  const canRecord = ['ADMIN', 'MANAGER', 'RECEPTIONIST', 'ACCOUNTANT'].includes(role ?? '');
  const canRefund = ['ADMIN', 'MANAGER', 'ACCOUNTANT'].includes(role ?? '');
  const [tab, setTab] = useState<'payments' | 'invoices'>('payments');
  const [recordOpen, setRecordOpen] = useState(false);
  const [invoiceDetail, setInvoiceDetail] = useState<Invoice | null>(null);
  const [form, setForm] = useState(INITIAL_PAYMENT_FORM);

  const payments = useQuery({ queryKey: ['payments'], queryFn: () => api.get<Payment[]>('/payments') });
  const invoices = useQuery({ queryKey: ['invoices'], queryFn: () => api.get<Invoice[]>('/invoices'), enabled: tab === 'invoices' });
  const reservationsForPayment = useQuery({
    queryKey: ['reservations-for-payment'],
    queryFn: () => api.get<Reservation[]>('/reservations'),
    enabled: recordOpen,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['payments'] });
    qc.invalidateQueries({ queryKey: ['invoices'] });
    qc.invalidateQueries({ queryKey: ['reservations'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const record = useMutation({
    mutationFn: () => api.post<Payment>('/payments', {
      reservationId: form.reservationId ? Number(form.reservationId) : null,
      amount: Number(form.amount),
      method: form.method,
      type: form.type,
      reference: form.reference || null,
    }),
    onSuccess: () => { toast.success('Payment recorded'); setRecordOpen(false); setForm(INITIAL_PAYMENT_FORM); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  const refund = useMutation({
    mutationFn: (id: number) => api.post<Payment>(`/payments/${id}/refund`),
    onSuccess: () => { toast.success('Refund recorded'); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  const generateInvoice = useMutation({
    mutationFn: (reservationId: number) => api.post<Invoice>(`/reservations/${reservationId}/invoice`),
    onSuccess: (inv) => { toast.success(`Invoice ${inv.invoiceNumber} generated`); invalidate(); },
    onError: (e) => toast.error((e as Error).message),
  });

  async function downloadInvoicePdf(id: number) {
    try {
      await downloadAuthFile(`/invoices/${id}/pdf`, `invoice-${id}.pdf`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Payments &amp; Invoices</h1>
          <p className="text-sm text-slate-500">Deposits, payments and refunds are recorded against reservations. All amounts are handled in decimal currency by the backend.</p>
        </div>
        {canRecord && <Button onClick={() => setRecordOpen(true)}><Plus /> Record payment</Button>}
      </div>

      <div className="flex gap-2">
        {(['payments', 'invoices'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`rounded-md px-4 py-2 text-sm font-medium capitalize ${tab === t ? 'bg-blue-600 text-white' : 'border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'payments' && (
        <Card>
          <CardContent className="overflow-x-auto p-0 pt-0">
            {payments.isLoading && <LoadingState />}
            {payments.isError && <ErrorState message={(payments.error as Error).message} />}
            {payments.data && payments.data.length === 0 && <EmptyState message="No payments recorded yet." />}
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500 dark:border-slate-800">
                  <th className="px-4 py-3">Date</th><th className="px-4 py-3">Reservation</th><th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Method</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Reference</th><th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {payments.data?.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="px-4 py-3">{formatDate(p.receivedAt)}</td>
                    <td className="px-4 py-3">{p.reservationId ? `#${p.reservationId}` : '—'}</td>
                    <td className={`px-4 py-3 font-medium ${Number(p.amount) < 0 ? 'text-red-600' : ''}`}>{money(p.amount, p.currency)}</td>
                    <td className="px-4 py-3">{p.method.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3"><StatusBadge status={p.type} /></td>
                    <td className="px-4 py-3 text-slate-500">{p.reference ?? '—'}</td>
                    <td className="px-4 py-3 text-right">
                      {canRefund && p.type !== 'REFUND' && p.status !== 'REFUNDED' && (
                        <Button size="sm" variant="outline" disabled={refund.isPending} onClick={() => refund.mutate(p.id)}>Refund</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'invoices' && (
        <Card>
          <CardHeader><CardTitle>Invoices</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {invoices.isLoading && <LoadingState />}
            {invoices.isError && <ErrorState message={(invoices.error as Error).message} />}
            {invoices.data && invoices.data.length === 0 && <EmptyState message="No invoices yet — invoices are generated at check-out or from a reservation." />}
            {invoices.data?.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
                <span>
                  <span className="font-medium">{inv.invoiceNumber}</span> · {inv.guestName ?? '—'}
                  <span className="block text-xs text-slate-500">{formatDate(inv.issuedAt)} · Total {money(inv.totalAmount, inv.currency)}</span>
                </span>
                <span className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setInvoiceDetail(inv)}>Details</Button>
                  <Button size="sm" variant="secondary" onClick={() => downloadInvoicePdf(inv.id)}><FileText /> PDF</Button>
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Modal open={recordOpen} title="Record payment" onClose={() => setRecordOpen(false)} onReset={() => setForm(INITIAL_PAYMENT_FORM)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Reservation">
              <Select value={form.reservationId} onChange={(e) => setForm({ ...form, reservationId: e.target.value })}>
                <option value="">General payment (no reservation)</option>
                {reservationsForPayment.data?.map((r) => (
                  <option key={r.id} value={r.id}>#{r.id} {r.guestName} — outstanding {money(r.outstandingAmount, r.currency)}</option>
                ))}
              </Select>
            </Field>
            {form.reservationId && (
              <div className="mt-2">
                <Button size="sm" variant="ghost" disabled={generateInvoice.isPending} onClick={() => generateInvoice.mutate(Number(form.reservationId))}>
                  Generate invoice for this reservation instead
                </Button>
              </div>
            )}
          </div>
          <Field label="Amount *"><Input type="number" min={0} step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Method">
            <Select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
              <option value="CASH">Cash</option><option value="CARD">Card</option><option value="BANK_TRANSFER">Bank transfer</option><option value="OTHER">Other</option>
            </Select>
          </Field>
          <Field label="Type">
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="PAYMENT">Payment</option><option value="DEPOSIT">Deposit</option>
            </Select>
          </Field>
          <Field label="Reference"><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="Card last 4 / receipt no." /></Field>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRecordOpen(false)}>Cancel</Button>
          <Button disabled={record.isPending || !form.amount} onClick={() => record.mutate()}>
            {record.isPending ? 'Recording…' : 'Record payment'}
          </Button>
        </div>
      </Modal>

      <Modal open={!!invoiceDetail} title={`Invoice ${invoiceDetail?.invoiceNumber ?? ''}`} onClose={() => setInvoiceDetail(null)} wide hideReset>
        {invoiceDetail && (
          <div className="space-y-3 text-sm">
            <p>Guest: <strong>{invoiceDetail.guestName ?? '—'}</strong> · Issued {formatDate(invoiceDetail.issuedAt)} · <StatusBadge status={invoiceDetail.status} /></p>
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-xs uppercase text-slate-500 dark:border-slate-800"><th className="py-2">Description</th><th>Qty</th><th>Unit</th><th className="text-right">Amount</th></tr></thead>
              <tbody>
                {invoiceDetail.items.map((i, idx) => (
                  <tr key={idx} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-2">{i.description}</td><td>{i.quantity}</td><td>{money(i.unitPrice, invoiceDetail.currency)}</td>
                    <td className="text-right">{money(i.amount, invoiceDetail.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="space-y-1 text-right">
              <div>Subtotal: {money(invoiceDetail.subtotal, invoiceDetail.currency)}</div>
              <div>Tax: {money(invoiceDetail.taxAmount, invoiceDetail.currency)}</div>
              <div>Discount: {money(invoiceDetail.discount, invoiceDetail.currency)}</div>
              <div className="font-bold">Total: {money(invoiceDetail.totalAmount, invoiceDetail.currency)}</div>
            </dl>
            <div className="flex justify-end"><Button onClick={() => downloadInvoicePdf(invoiceDetail.id)}><FileText /> Download PDF</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
