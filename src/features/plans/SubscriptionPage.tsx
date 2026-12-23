import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, CreditCard, Download, FileText, Mail, RefreshCw, Sparkles } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button, Pill } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { Progress } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http, HttpError } from '@/lib/http';

/* ------------------------------------------------------------------ types */

type Cycle = 'monthly' | 'quarterly' | 'yearly';
interface ApiPlan {
  id: number;
  name: string;
  price: number;
  quarterlyPrice: number;
  yearlyPrice: number;
  enterprise: boolean;
  modules: string[] | null;
  duration: string;
  description: string | null;
  employees: number;
  seats: number;
  storage: number;
  trialDays: number;
  isDefault: boolean;
}
interface PlansPayload {
  plans: ApiPlan[];
  current: { planId: number | null; pendingRequest: number | null } | null;
}
interface Usage {
  plan: { id: number; name: string } | null;
  trial: boolean;
  expiresAt: string | null;
  daysLeft: number | null;
  expired: boolean;
  limits: Record<'employees' | 'users' | 'storage', { used: number; limit: number; unit?: string }>;
  lastOrder: { plan_id: number; billing_cycle: Cycle } | null;
}
interface Quote { original: number; discount: number; taxable: number; gst: number; gstRate: number; total: number }
interface Gateways { methods: { id: string; label: string; checkout: string }[]; gstRate: number; pricesIncludeGst: boolean }
interface Invoice { id: number; number: string; invoice_date: string; plan_name: string; billing_cycle: string; period_start: string | null; period_end: string | null; taxable_value: string; cgst: string; sgst: string; igst: string; total: string; status: string }
interface Profile { legal_name: string; gstin: string; pan: string; address: string; city: string; state_code: string; pincode: string; billing_email: string; phone: string }
type CheckoutResult = {
  status: 'approved' | 'pending' | 'requires_confirmation';
  message?: string;
  instructions?: Record<string, string>;
  razorpayOrderId?: string;
  razorpayKey?: string;
  amount?: number;
  cashfreeOrderId?: string;
  paymentSessionId?: string;
  mode?: 'sandbox' | 'production';
  clientSecret?: string;
  publishableKey?: string;
};

const CYCLES: { id: Cycle; label: string; months: number }[] = [
  { id: 'monthly', label: 'Monthly', months: 1 },
  { id: 'quarterly', label: 'Quarterly', months: 3 },
  { id: 'yearly', label: 'Annual', months: 12 },
];
const inr = (n: number) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2 })}`;
const limit = (n: number, unit = '') => (n <= 0 ? 'Unlimited' : `${n.toLocaleString('en-IN')}${unit}`);
const priceOf = (p: ApiPlan, c: Cycle) => (c === 'yearly' ? p.yearlyPrice : c === 'quarterly' ? p.quarterlyPrice : p.price);
const saving = (p: ApiPlan, c: Cycle) => {
  const months = CYCLES.find((x) => x.id === c)!.months;
  const full = p.price * months;
  return full > 0 && priceOf(p, c) < full ? Math.round((1 - priceOf(p, c) / full) * 100) : 0;
};

/** Load a payment provider's checkout script once. */
const scripts: Record<string, Promise<void>> = {};
function loadScript(src: string): Promise<void> {
  scripts[src] ??= new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error('Could not load the payment page. Check your connection and try again.'));
    document.head.appendChild(el);
  });
  return scripts[src]!;
}

/* ------------------------------------------------------------------ checkout dialog */

function Checkout({ plan, cycle, onClose, onDone }: { plan: ApiPlan; cycle: Cycle; onClose: () => void; onDone: (msg: string) => void }) {
  const [coupon, setCoupon] = useState('');
  const [applied, setApplied] = useState('');
  const [gateway, setGateway] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [bank, setBank] = useState<Record<string, string> | null>(null);
  const gateways = useQuery<Gateways>({ queryKey: ['billing', 'gateways'], queryFn: () => http.get('/billing/gateways') });
  const quote = useQuery<Quote>({
    queryKey: ['billing', 'quote', plan.id, cycle, applied],
    queryFn: () => http.post('/billing/quote', { plan_id: plan.id, billing_cycle: cycle, coupon_code: applied || undefined }),
    retry: false,
  });
  const usable = (gateways.data?.methods ?? []).filter((m) => m.checkout === 'api');
  useEffect(() => {
    if (!gateway && usable.length) setGateway(usable[0]!.id);
  }, [usable, gateway]);

  const confirm = async (path: string, body: Record<string, unknown>) => {
    await http.post(path, body);
    onDone(`${plan.name} is active. Your GST invoice is under Invoices.`);
  };

  const pay = async () => {
    setErr(null);
    setBusy(true);
    try {
      const r = await http.post<CheckoutResult>('/billing/checkout', { plan_id: plan.id, billing_cycle: cycle, coupon_code: applied || undefined, gateway });
      if (r.status === 'approved') return onDone(r.message ?? `${plan.name} activated.`);
      if (r.status === 'pending') {
        setBank(r.instructions ?? {});
        return;
      }
      if (r.razorpayOrderId) {
        await loadScript('https://checkout.razorpay.com/v1/checkout.js');
        const Rzp = (window as unknown as { Razorpay: new (o: Record<string, unknown>) => { open: () => void } }).Razorpay;
        await new Promise<void>((resolve, reject) => {
          new Rzp({
            key: r.razorpayKey, amount: r.amount, currency: 'INR', order_id: r.razorpayOrderId, name: 'Career Creed HRMS', description: `${plan.name} · ${cycle}`,
            theme: { color: '#2b9cf2' },
            handler: (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
              void confirm('/billing/razorpay/confirm', resp).then(resolve, reject),
            modal: { ondismiss: () => reject(new Error('Payment was cancelled.')) },
          }).open();
        });
        return;
      }
      if (r.paymentSessionId && r.cashfreeOrderId) {
        await loadScript('https://sdk.cashfree.com/js/v3/cashfree.js');
        const cf = (window as unknown as { Cashfree: (o: { mode: string }) => { checkout: (o: Record<string, unknown>) => Promise<{ error?: { message: string } }> } }).Cashfree({ mode: r.mode ?? 'sandbox' });
        const result = await cf.checkout({ paymentSessionId: r.paymentSessionId, redirectTarget: '_modal' });
        if (result?.error) throw new Error(result.error.message);
        await confirm('/billing/cashfree/confirm', { order_id: r.cashfreeOrderId });
        return;
      }
      if (r.clientSecret && r.publishableKey) {
        await loadScript('https://js.stripe.com/v3/');
        const stripe = (window as unknown as { Stripe: (k: string) => { confirmCardPayment: (s: string) => Promise<{ error?: { message: string }; paymentIntent?: { id: string } }> } }).Stripe(r.publishableKey);
        const res = await stripe.confirmCardPayment(r.clientSecret);
        if (res.error) throw new Error(res.error.message);
        await confirm('/billing/stripe/confirm', { payment_intent_id: res.paymentIntent?.id });
        return;
      }
      throw new Error('This payment method could not be started.');
    } catch (e) {
      setErr(e instanceof HttpError || e instanceof Error ? errorMessage(e) : 'Payment failed');
    } finally {
      setBusy(false);
    }
  };

  const q = quote.data;
  return (
    <Modal open title={`${plan.name} · ${CYCLES.find((c) => c.id === cycle)!.label}`} subtitle="Review the amount and choose how to pay" onClose={onClose}
      footer={bank ? <Button onClick={() => onDone('Order created — we will activate the plan once the payment is received.')}>Done</Button> : (
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon={<CreditCard size={14} />} disabled={busy || !q || !gateway} onClick={() => void pay()}>
            {busy ? 'Processing…' : q ? `Pay ${inr(q.total)}` : 'Pay'}
          </Button>
        </>
      )}>
      {bank ? (
        <div className="sub-bank">
          <p><b>Order created.</b> Transfer <b>{q ? inr(q.total) : ''}</b> and mention the order number in the remarks. The plan is activated as soon as the payment is confirmed.</p>
          {Object.keys(bank).length ? (
            <table className="sub-kv"><tbody>{Object.entries(bank).map(([k, v]) => <tr key={k}><td>{k.replace(/^bank_/, '').replace(/_/g, ' ')}</td><td><b>{v}</b></td></tr>)}</tbody></table>
          ) : null}
        </div>
      ) : (
        <>
          <table className="sub-kv">
            <tbody>
              <tr><td>{plan.name} ({cycle})</td><td>{q ? inr(q.original) : '…'}</td></tr>
              {q && q.discount > 0 ? <tr><td>Coupon {applied}</td><td className="up">− {inr(q.discount)}</td></tr> : null}
              <tr><td>Taxable value</td><td>{q ? inr(q.taxable) : '…'}</td></tr>
              <tr><td>GST @ {q?.gstRate ?? gateways.data?.gstRate ?? 18}%</td><td>{q ? inr(q.gst) : '…'}</td></tr>
              <tr className="total"><td>Total payable</td><td>{q ? inr(q.total) : '…'}</td></tr>
            </tbody>
          </table>
          {quote.error ? <p className="err">{errorMessage(quote.error)}</p> : null}
          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="sub-coupon">Coupon code</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input id="sub-coupon" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Optional" />
              <Button variant="ghost" disabled={!coupon || coupon === applied} onClick={() => setApplied(coupon.trim())}>Apply</Button>
              {applied ? <Button variant="ghost" onClick={() => { setApplied(''); setCoupon(''); }}>Remove</Button> : null}
            </div>
          </div>
          <div className="field">
            <label>Pay with</label>
            {usable.length === 0 ? <p className="mut">No payment method is enabled yet — please contact the platform administrator.</p> : null}
            <div className="sub-gateways">
              {usable.map((m) => (
                <label key={m.id} className={`sub-gw${gateway === m.id ? ' on' : ''}`}>
                  <input type="radio" name="gateway" checked={gateway === m.id} onChange={() => setGateway(m.id)} /> {m.label}
                </label>
              ))}
            </div>
          </div>
          <p className="mut" style={{ fontSize: 12 }}>A GST tax invoice is issued automatically after payment. Add your GSTIN under Billing details to claim input tax credit.</p>
          {err ? <p className="err" role="alert">{err}</p> : null}
        </>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ billing (GST) details */

function BillingDetails() {
  const { push } = useToast();
  const qc = useQueryClient();
  const data = useQuery<{ profile: Partial<Profile> | null; states: { code: string; name: string }[] }>({ queryKey: ['billing', 'profile'], queryFn: () => http.get('/billing/profile') });
  const [f, setF] = useState<Partial<Profile>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (data.data) setF(data.data.profile ?? {});
  }, [data.data]);
  const save = useMutation({
    mutationFn: () => http.put<{ message: string }>('/billing/profile', f),
    onSuccess: (r) => { push(r.message); setErrors({}); void qc.invalidateQueries({ queryKey: ['billing', 'profile'] }); },
    onError: (e) => {
      if (e instanceof HttpError && e.errors) setErrors(Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0] ?? ''])));
      push(errorMessage(e), 'error');
    },
  });
  const field = (k: keyof Profile, label: string, props: Record<string, unknown> = {}) => (
    <div className="field">
      <label htmlFor={`bp-${k}`}>{label}</label>
      <input id={`bp-${k}`} value={(f[k] as string) ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} />
      {errors[k] ? <span className="err">{errors[k]}</span> : null}
    </div>
  );
  return (
    <Card title="Billing details (GST)" action={<Building2 size={15} className="mut" />}>
      <p className="mut" style={{ marginTop: -4, fontSize: 12.5 }}>Printed on your invoices. With a GSTIN you can claim input tax credit; the GSTIN also sets your state for CGST/SGST or IGST.</p>
      <form className="form-grid" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }}>
        {field('legal_name', 'Legal name *')}
        {field('gstin', 'GSTIN', { placeholder: '29ABCDE1234F1Z5', maxLength: 15, style: { textTransform: 'uppercase' } })}
        {field('pan', 'PAN', { placeholder: 'ABCDE1234F', maxLength: 10, style: { textTransform: 'uppercase' } })}
        {field('billing_email', 'Billing email', { type: 'email' })}
        {field('address', 'Address')}
        {field('city', 'City')}
        <div className="field">
          <label htmlFor="bp-state">State</label>
          <select id="bp-state" value={f.state_code ?? ''} onChange={(e) => setF({ ...f, state_code: e.target.value })}>
            <option value="">Select…</option>
            {(data.data?.states ?? []).map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
          </select>
          {errors.state_code ? <span className="err">{errors.state_code}</span> : null}
        </div>
        {field('pincode', 'PIN code', { maxLength: 6, inputMode: 'numeric' })}
        {field('phone', 'Phone')}
        <div className="form-actions" style={{ gridColumn: '1 / -1' }}>
          <Button type="submit" disabled={save.isPending || !f.legal_name}>{save.isPending ? 'Saving…' : 'Save billing details'}</Button>
        </div>
      </form>
    </Card>
  );
}

/* ------------------------------------------------------------------ invoices */

function Invoices() {
  const { push } = useToast();
  const data = useQuery<{ invoices: Invoice[] }>({ queryKey: ['billing', 'invoices'], queryFn: () => http.get('/billing/invoices') });
  const rows = data.data?.invoices ?? [];
  return (
    <Card title="Invoices" action={<FileText size={15} className="mut" />}>
      {rows.length === 0 ? <p className="mut">No invoices yet. A GST invoice is created for every payment.</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Invoice</th><th>Date</th><th>Plan</th><th>Period</th><th style={{ textAlign: 'right' }}>GST</th><th style={{ textAlign: 'right' }}>Total</th><th /></tr></thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id}>
                  <td className="mono">{i.number}</td>
                  <td>{new Date(i.invoice_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                  <td>{i.plan_name} <span className="mut">· {i.billing_cycle}</span></td>
                  <td className="mut">{i.period_start ? `${i.period_start} → ${i.period_end ?? '—'}` : '—'}</td>
                  <td style={{ textAlign: 'right' }}>{inr(Number(i.cgst) + Number(i.sgst) + Number(i.igst))}</td>
                  <td style={{ textAlign: 'right' }}><b>{inr(Number(i.total))}</b></td>
                  <td style={{ textAlign: 'right' }}>
                    <Button size="sm" variant="ghost" icon={<Download size={13} />}
                      onClick={() => void http.download(`/billing/invoices/${i.id}/pdf`, `${i.number.replace(/\//g, '-')}.pdf`).catch((e) => push(errorMessage(e), 'error'))}>
                      PDF
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ page */

/** Company subscription: plans with online checkout, licence usage, renewal, GST billing details and invoices. */
export default function SubscriptionPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [buying, setBuying] = useState<{ plan: ApiPlan; cycle: Cycle } | null>(null);
  const plans = useQuery<PlansPayload>({ queryKey: ['plans'], queryFn: () => http.get('/plans') });
  const usage = useQuery<Usage>({ queryKey: ['billing', 'usage'], queryFn: () => http.get('/billing/usage') });
  const sales = useMutation({
    mutationFn: (plan: ApiPlan) => http.post<{ message: string }>('/billing/contact-sales', { plan_id: plan.id }),
    onSuccess: (r) => { push(r.message); void qc.invalidateQueries({ queryKey: ['plans'] }); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  // ?plan=ID from sign-up / landing page opens checkout for that plan
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get('plan'));
    const p = plans.data?.plans.find((x) => x.id === id);
    if (p && !p.enterprise && p.price > 0) setBuying({ plan: p, cycle });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plans.data]);

  const u = usage.data;
  const currentId = u?.plan?.id ?? plans.data?.current?.planId ?? null;
  const list = useMemo(() => plans.data?.plans ?? [], [plans.data]);
  const currentPlan = list.find((p) => p.id === currentId) ?? null;
  const renewCycle: Cycle = (u?.lastOrder?.billing_cycle as Cycle) ?? 'monthly';

  const done = (msg: string) => {
    setBuying(null);
    push(msg);
    void qc.invalidateQueries({ queryKey: ['billing'] });
    void qc.invalidateQueries({ queryKey: ['plans'] });
  };

  if (plans.isLoading) return <Card title="Subscription">Loading plans…</Card>;
  if (plans.error || !plans.data) return <Card title="Subscription">{errorMessage(plans.error, 'Could not load plans')}</Card>;

  const status = u
    ? u.expired
      ? { tone: 'over', text: u.trial ? 'Your trial has ended' : 'Your subscription has ended — renew to restore paid modules' }
      : u.trial
        ? { tone: 'warn', text: `Free trial · ${u.daysLeft ?? 0} day${u.daysLeft === 1 ? '' : 's'} left` }
        : u.expiresAt
          ? { tone: (u.daysLeft ?? 99) <= 7 ? 'warn' : 'ok', text: `Renews on ${new Date(u.expiresAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} · ${u.daysLeft} days left` }
          : { tone: 'ok', text: 'No expiry' }
    : null;

  return (
    <div>
      <PageHeader
        title="Subscription & billing"
        subtitle={<>Current plan: <b style={{ color: 'var(--fg)' }}>{currentPlan?.name ?? u?.plan?.name ?? 'None'}</b>{status ? ` · ${status.text}` : ''}</>}
        actions={currentPlan && !currentPlan.enterprise && currentPlan.price > 0 ? (
          <Button icon={<RefreshCw size={14} />} onClick={() => setBuying({ plan: currentPlan, cycle: renewCycle })}>Renew now</Button>
        ) : undefined}
      />

      {u ? (
        <Card title="Licence usage">
          <div className="kp">
            {([['employees', 'Employees'], ['users', 'Admin users'], ['storage', 'Storage']] as const).map(([k, label]) => {
              const l = u.limits[k];
              const pct = l.limit > 0 ? (l.used / l.limit) * 100 : 0;
              const tone = pct > 100 ? 'over' : pct >= 90 ? 'warn' : undefined;
              return (
                <div key={k} className="kc" style={{ padding: 0, border: 0, background: 'none' }}>
                  <small>{label} · {l.used.toLocaleString('en-IN')}{l.unit ? ` ${l.unit}` : ''} of {l.limit > 0 ? `${l.limit.toLocaleString('en-IN')}${l.unit ? ` ${l.unit}` : ''}` : 'unlimited'}</small>
                  <Progress value={pct} tone={tone} />
                  <em className={tone === 'over' ? 'ng' : tone ? '' : 'up'} style={{ fontSize: 12 }}>
                    {tone === 'over' ? 'Over the limit — upgrade to add more' : tone === 'warn' ? 'Almost full' : l.limit > 0 ? `${Math.round(pct)}% used` : 'No limit'}
                  </em>
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}

      <div className="sub-cycle">
        {CYCLES.map((c) => (
          <Pill key={c.id} active={cycle === c.id} onClick={() => setCycle(c.id)}>{c.label}</Pill>
        ))}
        <span className="mut">Prices in ₹, {buying ? '' : 'plus GST'}</span>
      </div>

      <div className="plans">
        {list.map((plan) => {
          const isCurrent = plan.id === currentId;
          const pending = plans.data.current?.pendingRequest === plan.id;
          const off = saving(plan, cycle);
          return (
            <div key={plan.id} className={`plan${plan.isDefault ? ' pop' : ''}${isCurrent ? ' current' : ''}`}>
              {plan.enterprise ? <span className="flag">ENTERPRISE</span> : isCurrent ? <span className="flag">CURRENT</span> : off ? <span className="flag">SAVE {off}%</span> : null}
              <h4>{plan.name}</h4>
              <div className="price">
                {plan.enterprise ? 'Custom' : priceOf(plan, cycle) > 0 ? inr(priceOf(plan, cycle)) : 'Free'}
                {!plan.enterprise && priceOf(plan, cycle) > 0 ? <small> /{cycle === 'yearly' ? 'year' : cycle === 'quarterly' ? 'quarter' : 'month'}</small> : null}
              </div>
              <div className="mut" style={{ fontSize: 12 }}>{plan.description || '—'}</div>
              <ul className="fl">
                <li><Check /> {limit(plan.employees)} employees</li>
                <li><Check /> {limit(plan.seats)} admin users</li>
                <li><Check /> {limit(plan.storage, ' GB')} storage</li>
                <li><Check /> {plan.modules ? plan.modules.join(', ') : 'All modules'}</li>
                {plan.trialDays ? <li><Sparkles size={14} /> {plan.trialDays}-day free trial</li> : null}
              </ul>
              {plan.enterprise ? (
                <Button variant="ghost" icon={<Mail size={14} />} disabled={pending || sales.isPending} onClick={() => sales.mutate(plan)}>
                  {pending ? 'Our team will contact you' : 'Contact sales'}
                </Button>
              ) : (
                <Button variant={isCurrent ? 'ghost' : 'primary'} disabled={priceOf(plan, cycle) <= 0 && isCurrent}
                  onClick={() => setBuying({ plan, cycle })}>
                  {isCurrent ? (priceOf(plan, cycle) > 0 ? 'Renew / change cycle' : 'Current plan') : priceOf(plan, cycle) > 0 ? 'Choose plan' : 'Switch to free'}
                </Button>
              )}
            </div>
          );
        })}
      </div>

      <div className="sub-grid">
        <BillingDetails />
        <Invoices />
      </div>

      {buying ? <Checkout plan={buying.plan} cycle={buying.cycle} onClose={() => setBuying(null)} onDone={done} /> : null}
    </div>
  );
}
