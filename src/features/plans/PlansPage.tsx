import { useMemo, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button, Pill } from '@/components/ui/button';
import { Progress } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { DEMO_ORG } from '@/lib/demo';
import { money } from '@/lib/utils';
import type { Plan } from '@/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { errorMessage, http, USE_MOCKS } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';
import { ModulePage } from '@/features/modules/ModulePage';

const PLANS: Plan[] = [
  {
    name: 'Free',
    price: 0,
    tagline: 'Tiny teams getting started',
    features: ['25 employees', '3 core modules', 'Basic reports', 'Community support'],
  },
  {
    name: 'Starter',
    price: 4,
    tagline: 'Growing teams, core HR',
    features: ['100 employees', '8 modules', 'Basic roles & permissions', 'Email support'],
  },
  {
    name: 'Professional',
    price: 9,
    tagline: 'Full HR suite + analytics',
    features: ['500 employees', 'All 12 modules', 'Granular permissions', 'Advanced analytics'],
    popular: true,
  },
  {
    name: 'Enterprise',
    price: 'custom',
    tagline: 'Scale, security, SLAs',
    features: ['Unlimited employees', 'All 12 + custom modules', 'SSO & audit trail', 'Dedicated support'],
  },
];

const LIMITS = {
  employees: [25, 100, 500, 5000],
  storage: [1, 20, 100, 1000],
  adminSeats: [1, 3, 10, 50],
};

const USAGE = { employees: 498, storage: 38, adminSeats: 7 };

const COMPARE: { feature: string; values: string[] }[] = [
  { feature: 'Employees', values: ['25', '100', '500', 'Unlimited'] },
  { feature: 'Modules', values: ['3', '8', 'All 12', 'All 12 + custom'] },
  { feature: 'Custom dashboards', values: ['—', '—', '✓', '✓'] },
  { feature: 'Roles & permissions', values: ['—', 'Basic', 'Granular', 'Granular + SSO'] },
  { feature: 'Advanced analytics', values: ['—', '—', '✓', '✓'] },
  { feature: 'Storage', values: ['1 GB', '20 GB', '100 GB', '1 TB'] },
  { feature: 'Support', values: ['Community', 'Email', 'Priority', 'Dedicated'] },
];

const usageTone = (pct: number): 'warn' | 'over' | undefined =>
  pct > 100 ? 'over' : pct >= 90 ? 'warn' : undefined;

function DemoPlansPage() {
  const [yearly, setYearly] = useState(false);
  const [current, setCurrent] = useState('Professional');
  const { push } = useToast();

  const currentIndex = Math.max(
    0,
    PLANS.findIndex((plan) => plan.name === current),
  );

  const usage = useMemo(
    () => [
      {
        label: 'Employees',
        used: USAGE.employees,
        limit: LIMITS.employees[currentIndex] ?? 500,
      },
      { label: 'Storage', used: USAGE.storage, limit: LIMITS.storage[currentIndex] ?? 100, unit: 'GB' },
      {
        label: 'Admin seats',
        used: USAGE.adminSeats,
        limit: LIMITS.adminSeats[currentIndex] ?? 10,
      },
    ],
    [currentIndex],
  );

  const priceFor = (plan: Plan): string => {
    if (plan.price === 'custom') return 'Custom';
    if (plan.price === 0) return '$0';
    const value = yearly ? plan.price * 0.8 : plan.price;
    return `$${Number(value.toFixed(1))}`;
  };

  return (
    <div>
      <PageHeader
        title="Subscription plans"
        subtitle={
          <>
            Current plan: <b style={{ color: 'var(--fg)' }}>{current}</b> · {DEMO_ORG.people} people
          </>
        }
        actions={
          <div style={{ display: 'flex', gap: 6 }}>
            <Pill active={!yearly} onClick={() => setYearly(false)}>
              Billed monthly
            </Pill>
            <Pill active={yearly} onClick={() => setYearly(true)}>
              Billed yearly −20%
            </Pill>
          </div>
        }
      />

      <div className="plans">
        {PLANS.map((plan, index) => {
          const isCurrent = plan.name === current;
          const isHigher = index > currentIndex;
          const label = isCurrent
            ? 'Current plan'
            : plan.price === 'custom'
              ? 'Contact sales'
              : isHigher
                ? 'Upgrade'
                : 'Downgrade';
          return (
            <div
              key={plan.name}
              className={`plan${plan.popular ? ' pop' : ''}${isCurrent ? ' current' : ''}`}
            >
              {plan.popular ? (
                <span className="flag">
                  <Sparkles size={9} style={{ verticalAlign: 'middle' }} /> POPULAR
                </span>
              ) : null}
              <h4>{plan.name}</h4>
              <div className="price">
                {priceFor(plan)}
                {plan.price !== 'custom' ? (
                  <small> /emp/mo{yearly ? ', billed yearly' : ''}</small>
                ) : (
                  <small> pricing</small>
                )}
              </div>
              <div className="mut" style={{ fontSize: 12 }}>
                {plan.tagline}
              </div>
              <ul className="fl">
                {plan.features.map((feature) => (
                  <li key={feature}>
                    <Check /> {feature}
                  </li>
                ))}
              </ul>
              <Button
                variant={isCurrent ? 'ghost' : plan.popular ? 'primary' : 'ghost'}
                disabled={isCurrent}
                onClick={() => {
                  if (plan.price === 'custom') {
                    push('Sales will reach out (demo)');
                    return;
                  }
                  setCurrent(plan.name);
                  push(`Plan changed to ${plan.name} (demo)`);
                }}
              >
                {label}
              </Button>
            </div>
          );
        })}
      </div>

      <Card title="Usage & limits" style={{ marginBottom: 18 }}>
        <div className="kp">
          {usage.map((item) => {
            const pct = (item.used / item.limit) * 100;
            const tone = usageTone(pct);
            return (
              <div key={item.label} className="kc" style={{ padding: 0, border: 0, background: 'none' }}>
                <small>
                  {item.label} · {item.used}
                  {item.unit ? ` ${item.unit}` : ''} of {item.limit}
                  {item.unit ? ` ${item.unit}` : ''}
                </small>
                <Progress value={pct} tone={tone} />
                <em
                  className={tone === 'over' ? 'ng' : tone === 'warn' ? '' : 'up'}
                  style={{ color: tone === 'warn' ? 'var(--y)' : undefined, fontSize: 12 }}
                >
                  {tone === 'over'
                    ? 'Over limit — upgrade required'
                    : tone === 'warn'
                      ? 'Near limit'
                      : `${Math.round(pct)}% used`}
                </em>
              </div>
            );
          })}
        </div>
        <p className="mut" style={{ fontSize: 12, marginTop: 10 }}>
          {money(0)} usage is illustrative demo data. Limit checks run against the {current} plan.
        </p>
      </Card>

      <Card title="Compare plans">
        <div className="tw">
          <table className="compare">
            <thead>
              <tr>
                <th>Feature</th>
                {PLANS.map((plan) => (
                  <th key={plan.name} className={plan.name === current ? 'on' : undefined}>
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARE.map((row) => (
                <tr key={row.feature}>
                  <td>{row.feature}</td>
                  {row.values.map((value, index) => (
                    <td key={PLANS[index]?.name ?? index} className={PLANS[index]?.name === current ? 'on' : undefined}>
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

interface ApiPlan {
  id: number;
  name: string;
  price: number;
  yearlyPrice: number;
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
  current: {
    planId: number | null;
    expires: string | null;
    usage: { employees: number; seats: number; storage: number };
    pendingRequest: number | null;
    trialUsed: boolean;
    trialEnds: string | null;
    canTrial: boolean;
  } | null;
}

const limitLabel = (n: number, unit = ''): string => (n <= 0 || n >= 99999 ? 'Unlimited' : `${n}${unit}`);

/** API mode: plans table, the company's usage, and upgrade = a plan request for the super admin. */
function ApiPlansPage() {
  const [yearly, setYearly] = useState(false);
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery<PlansPayload>({ queryKey: ['plans'], queryFn: () => http.get('/plans') });
  const request = useMutation({
    mutationFn: (plan: ApiPlan) =>
      http.post('/modules/planRequests', { plan: plan.name, note: `Requested from the plans page (${yearly ? 'yearly' : 'monthly'})` }),
    onSuccess: (_, plan) => {
      push(`Upgrade to ${plan.name} requested — the platform admin will review it`);
      void queryClient.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: (err) => push(errorMessage(err), 'error'),
  });
  const trial = useMutation({
    mutationFn: (plan: ApiPlan) => http.post<{ message: string }>('/plans/trial', { plan: plan.name }),
    onSuccess: (result) => {
      push(result.message);
      void queryClient.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: (err) => push(errorMessage(err), 'error'),
  });

  if (isLoading) return <Card title="Subscription plans">Loading plans…</Card>;
  if (error || !data) return <Card title="Subscription plans">{errorMessage(error, 'Could not load plans')}</Card>;

  const plans = data.plans;
  const current = data.current;
  const currentPlan = plans.find((plan) => plan.id === current?.planId) ?? null;
  const currentIndex = currentPlan ? plans.indexOf(currentPlan) : -1;
  const priceOf = (plan: ApiPlan) => (yearly ? plan.yearlyPrice : plan.price);

  const usage = current && currentPlan
    ? [
        { label: 'Employees', used: current.usage.employees, limit: currentPlan.employees },
        { label: 'Users', used: current.usage.seats, limit: currentPlan.seats },
        { label: 'Storage', used: current.usage.storage, limit: currentPlan.storage, unit: 'GB' },
      ]
    : [];

  return (
    <div>
      <PageHeader
        title="Subscription plans"
        subtitle={
          current ? (
            <>
              Current plan: <b style={{ color: 'var(--fg)' }}>{currentPlan?.name ?? 'None'}</b>
              {current.trialEnds ? ` · trial until ${current.trialEnds.slice(0, 10)}` : current.expires ? ` · renews ${current.expires.slice(0, 10)}` : ''}
            </>
          ) : (
            'Plans offered to companies. Manage requests under Plan Requests.'
          )
        }
        actions={
          <div style={{ display: 'flex', gap: 6 }}>
            <Pill active={!yearly} onClick={() => setYearly(false)}>
              Monthly
            </Pill>
            <Pill active={yearly} onClick={() => setYearly(true)}>
              Yearly
            </Pill>
          </div>
        }
      />

      <div className="plans">
        {plans.length === 0 ? <Card>No plans are enabled yet.</Card> : null}
        {plans.map((plan, index) => {
          const isCurrent = plan.id === currentPlan?.id;
          const pending = current?.pendingRequest === plan.id;
          const label = !current
            ? `${limitLabel(plan.employees)} employees`
            : isCurrent
              ? 'Current plan'
              : pending
                ? 'Request pending'
                : index > currentIndex
                  ? 'Request upgrade'
                  : 'Request change';
          return (
            <div key={plan.id} className={`plan${plan.isDefault ? ' pop' : ''}${isCurrent ? ' current' : ''}`}>
              {plan.isDefault ? <span className="flag">DEFAULT</span> : null}
              <h4>{plan.name}</h4>
              <div className="price">
                {money(priceOf(plan))}
                <small> /{yearly ? 'year' : plan.duration === 'yearly' ? 'year' : 'month'}</small>
              </div>
              <div className="mut" style={{ fontSize: 12 }}>
                {plan.description || '—'}
              </div>
              <ul className="fl">
                <li>
                  <Check /> {limitLabel(plan.employees)} employees
                </li>
                <li>
                  <Check /> {limitLabel(plan.seats)} users
                </li>
                <li>
                  <Check /> {limitLabel(plan.storage, ' GB')} storage
                </li>
                {plan.trialDays ? (
                  <li>
                    <Check /> {plan.trialDays}-day trial
                  </li>
                ) : null}
              </ul>
              <Button
                variant={isCurrent ? 'ghost' : 'primary'}
                disabled={!current || isCurrent || pending || request.isPending}
                onClick={() => request.mutate(plan)}
              >
                {label}
              </Button>
              {current?.canTrial && !current.trialUsed && plan.trialDays > 0 && !isCurrent ? (
                <Button variant="ghost" size="sm" style={{ marginTop: 6 }} disabled={trial.isPending} onClick={() => trial.mutate(plan)}>
                  Start {plan.trialDays}-day free trial
                </Button>
              ) : null}
            </div>
          );
        })}
      </div>

      {usage.length ? (
        <Card title="Usage & limits">
          <div className="kp">
            {usage.map((item) => {
              const unlimited = item.limit <= 0;
              const pct = unlimited ? 0 : (item.used / item.limit) * 100;
              const tone = usageTone(pct);
              return (
                <div key={item.label} className="kc" style={{ padding: 0, border: 0, background: 'none' }}>
                  <small>
                    {item.label} · {item.used}
                    {item.unit ? ` ${item.unit}` : ''} of {unlimited ? 'unlimited' : `${item.limit}${item.unit ? ` ${item.unit}` : ''}`}
                  </small>
                  <Progress value={pct} tone={tone} />
                  <em className={tone === 'over' ? 'ng' : tone === 'warn' ? '' : 'up'} style={{ fontSize: 12 }}>
                    {tone === 'over' ? 'Over limit — upgrade required' : tone === 'warn' ? 'Near limit' : `${Math.round(pct)}% used`}
                  </em>
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

export default function PlansPage() {
  const { role } = usePermissions();
  if (USE_MOCKS) return <DemoPlansPage />;
  // the super admin manages plans (create / edit / enable / default) instead of buying one
  if (role === 'Super Admin') return <ModulePage module="subscriptionPlans" />;
  return <ApiPlansPage />;
}
