import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Paperclip, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';
import { useModuleConfig } from '@/services/meta';
import { useRecords } from '@/services/queries';
import { actionIcon, actionsFor, useRowActions } from '@/features/modules/RowActions';
import type { HrRecord } from '@/types';

const inr = (value: unknown) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value ?? 0));

const EMPTY = { category: '', date: new Date().toISOString().slice(0, 10), amount: '', quantity: '', currency: 'INR', exchangeRate: '', merchant: '' };

/** Claim drawer: expenses with receipts, policy flags, partial approval and an inline "add expense" row. */
export function ExpenseClaimPanel({ row }: { row: HrRecord }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const config = useModuleConfig('expenses');
  const records = useRecords('expenses', { parentId: row.id, pageSize: 100 });
  const categories = useRecords('expenseCategories', { pageSize: 100 });
  const rowActions = useRowActions('expenses', () => void queryClient.invalidateQueries({ queryKey: ['records', 'expenseClaims'] }));
  const fileRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const editable = ['Draft', 'Rejected'].includes(String(row.status));
  const items = records.data?.items ?? [];
  const active = (categories.data?.items ?? []).filter((c) => c.status === 'Active');
  const chosen = active.find((c) => c.name === form.category);
  const kind = String(chosen?.kind ?? 'Expense');
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['records', 'expenses'] });
    void queryClient.invalidateQueries({ queryKey: ['records', 'expenseClaims'] });
  };

  const add = async () => {
    setBusy(true);
    try {
      await http.post('/modules/expenses', {
        claim: row.id,
        expenseCategory: form.category,
        date: form.date,
        merchant: form.merchant,
        ...(kind === 'Expense' ? { amount: form.amount, currency: form.currency, ...(form.currency.toUpperCase() !== 'INR' ? { exchangeRate: form.exchangeRate } : {}) } : {}),
        ...(form.quantity ? { quantity: form.quantity } : {}),
      });
      setForm({ ...EMPTY, category: form.category, date: form.date });
      push('Expense added');
      refresh();
    } catch (error) {
      push(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file: File) => {
    if (!target) return;
    const body = new FormData();
    body.append('file', file);
    try {
      await http.upload(`/expenses/${target}/receipt`, body);
      push('Receipt attached');
      refresh();
    } catch (error) {
      push(errorMessage(error), 'error');
    }
  };

  return (
    <section>
      <h4 style={{ margin: '16px 0 8px' }}>Expenses · {inr(items.reduce((sum, x) => sum + Number(x.amountInr ?? 0), 0))}</h4>
      {records.isLoading ? <SkeletonRows rows={3} cols={4} /> : null}
      {records.error ? <p className="mut">{errorMessage(records.error)}</p> : null}
      {items.length ? (
        <div className="tw">
          <table className="tbl">
            <thead>
              <tr>
                <th>Expense</th>
                <th>Claimed</th>
                <th>Approved</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((x) => (
                <tr key={x.id}>
                  <td>
                    {String(x.expenseCategory ?? x.category)} · {String(x.date)}
                    {x.merchant ? <span className="mut"> · {String(x.merchant)}</span> : null}
                    {x.currency && x.currency !== 'INR' ? <div className="mut" style={{ fontSize: 12 }}>{String(x.currency)} {String(x.amount)} × {String(x.exchangeRate)}</div> : null}
                    {x.flags ? <div className="err" style={{ fontSize: 12 }}>{String(x.flags)}</div> : null}
                    {x.reviewNote ? <div className="mut" style={{ fontSize: 12 }}>Approver: {String(x.reviewNote)}</div> : null}
                  </td>
                  <td className="mono">{inr(x.amountInr)}</td>
                  <td className="mono">{x.approvedAmount === null || x.approvedAmount === undefined ? '—' : inr(x.approvedAmount)}</td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    {x.receipt ? (
                      <button type="button" className="icon-btn" title={`Receipt: ${String(x.receipt)}`} aria-label="Download receipt"
                        onClick={() => http.download(`/expenses/${x.id}/receipt`, String(x.receipt)).catch((error) => push(errorMessage(error), 'error'))}>
                        <Download size={13} />
                      </button>
                    ) : null}
                    {editable || row.status === 'Submitted' ? (
                      <button type="button" className="icon-btn" title={x.receipt ? 'Replace receipt' : 'Attach receipt'} aria-label="Attach receipt"
                        onClick={() => { setTarget(String(x.id)); fileRef.current?.click(); }}>
                        <Paperclip size={13} />
                      </button>
                    ) : null}
                    {actionsFor(x, config.rowActions).map((action) => {
                      const Icon = actionIcon(action.icon);
                      return (
                        <button key={action.key} type="button" className="icon-btn" title={action.label} aria-label={action.label} onClick={() => rowActions.run(action, x)}>
                          <Icon size={13} />
                        </button>
                      );
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : !records.isLoading ? (
        <p className="mut" style={{ fontSize: 12.5 }}>No expenses yet.</p>
      ) : null}
      <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ''; }} />

      {editable ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10, alignItems: 'center' }}>
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} aria-label="Category">
            <option value="">Category…</option>
            {active.map((c) => (
              <option key={c.id} value={String(c.name)}>{String(c.name)}</option>
            ))}
          </select>
          <input type="date" value={form.date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setForm({ ...form, date: e.target.value })} aria-label="Date" />
          {kind === 'Expense' ? (
            <>
              <input value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="Amount" inputMode="decimal" style={{ width: 90 }} aria-label="Amount" />
              <input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} style={{ width: 56 }} aria-label="Currency" />
              {form.currency.toUpperCase() !== 'INR' ? (
                <input value={form.exchangeRate} onChange={(e) => setForm({ ...form, exchangeRate: e.target.value })} placeholder="₹ rate" style={{ width: 70 }} aria-label="Exchange rate" />
              ) : null}
            </>
          ) : null}
          <input value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            placeholder={kind === 'Mileage' ? 'Km' : kind === 'Per Diem' ? 'Days' : 'Nights (hotel)'} inputMode="decimal" style={{ width: 90 }} aria-label="Quantity" />
          <input value={form.merchant} onChange={(e) => setForm({ ...form, merchant: e.target.value })} placeholder="Merchant" style={{ width: 120 }} aria-label="Merchant" />
          <Button size="sm" icon={<Plus size={13} />} disabled={busy || !form.category} onClick={() => void add()}>
            Add
          </Button>
        </div>
      ) : null}
    </section>
  );
}

interface Inbox {
  items: { type: 'trip' | 'claim'; id: number; employee: string; title: string; amount: number; step: string }[];
}

/** Trips and claims page: what waits for the caller's approval, plus the accounting export for finance. */
export function TravelInbox({ showExport = false }: { showExport?: boolean }) {
  const { push } = useToast();
  const { role } = usePermissions();
  const query = useQuery<Inbox>({ queryKey: ['travel-approvals'], queryFn: () => http.get('/travel/approvals') });
  const [from, setFrom] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const items = query.data?.items ?? [];
  if (query.error || (!items.length && !(showExport && role !== 'Employee'))) return null;

  return (
    <Card title={`Waiting for my approval · ${items.length}`}
      action={showExport && role !== 'Employee' ? (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
          <Button size="sm" variant="ghost" icon={<Download size={13} />}
            onClick={() => http.download(`/expenses/export?from=${from}&to=${to}`, `expenses-${from}-${to}.csv`).catch((error) => push(errorMessage(error), 'error'))}>
            Accounting export
          </Button>
        </div>
      ) : null}>
      {items.length ? (
        <ul style={{ fontSize: 12.5, margin: 0, paddingLeft: 18 }}>
          {items.slice(0, 8).map((i) => (
            <li key={`${i.type}-${i.id}`}>
              <b>{i.employee}</b> — {i.title} · {inr(i.amount)} <span className="mut">({i.type === 'trip' ? 'trip' : 'claim'}, {i.step} step)</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mut" style={{ fontSize: 12.5 }}>Nothing waiting for you.</p>
      )}
    </Card>
  );
}
