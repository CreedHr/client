import { Building2, CreditCard, DollarSign, RefreshCw, Ticket, TrendingUp, UserPlus, Users } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChartCard, HeadcountLine, PayrollBars } from '@/components/charts';
import { useRecords } from '@/services/queries';
import { PulseWidget } from '@/features/dashboard/widgets';
import { useNavigate } from 'react-router-dom';
import { money } from '@/lib/utils';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@tanstack/react-query';
import { http, USE_MOCKS } from '@/lib/http';

interface Overview {
  companies: number;
  activeCompanies: number;
  newCompaniesThisMonth: number;
  employees: number;
  revenue: number;
  pendingPlanRequests: number;
  pendingOrders: number;
  revenueTrend: { labels: string[]; data: number[] };
  planMix: Record<string, number>;
}

const STATS = [
  { label: 'Total companies', value: '156', icon: Building2, tone: 'up', delta: '+9 this month' },
  { label: 'Total users', value: '3,420', icon: Users, tone: 'up', delta: '+12.4%' },
  { label: 'Total revenue', value: '$45,678', icon: DollarSign, tone: 'up', delta: 'MRR' },
  { label: 'Active plans', value: '89', icon: CreditCard, tone: 'up', delta: 'paid subscriptions' },
  { label: 'Pending requests', value: '12', icon: Ticket, tone: 'down', delta: 'need review' },
  { label: 'Monthly growth', value: '+15.2%', icon: TrendingUp, tone: 'up', delta: 'vs October' },
];

const ACTIVITY = [
  { id: 1, type: 'company', message: 'New company registered: TechCorp Inc.', time: '2 hours ago' },
  { id: 2, type: 'plan', message: 'Plan upgrade request from ABC Ltd.', time: '4 hours ago' },
  { id: 3, type: 'payment', message: 'Payment received: $299 from XYZ Corp', time: '6 hours ago' },
  { id: 4, type: 'domain', message: 'Domain request pending approval', time: '8 hours ago' },
  { id: 5, type: 'company', message: 'Nimbus Studio login disabled', time: 'yesterday' },
];

const TOP_PLANS = [
  { name: 'Professional', subscribers: 45, revenue: 13500 },
  { name: 'Starter', subscribers: 32, revenue: 9600 },
  { name: 'Enterprise', subscribers: 12, revenue: 7200 },
];

const REVENUE = { labels: ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'], data: [31200, 33800, 36400, 39100, 42300, 45678] };

export default function SuperAdminPage() {
  const navigate = useNavigate();
  const { push } = useToast();
  const companies = useRecords('companies', { pageSize: 5 });
  const rows = companies.data?.items ?? [];
  const overview = useQuery<Overview>({
    queryKey: ['admin-overview'],
    queryFn: () => http.get('/admin/overview'),
    enabled: !USE_MOCKS,
  });
  const o = overview.data;

  const STATS_VIEW = USE_MOCKS || !o
    ? STATS
    : [
        { label: 'Total companies', value: String(o.companies), icon: Building2, tone: 'up', delta: `+${o.newCompaniesThisMonth} this month` },
        { label: 'Total employees', value: String(o.employees), icon: Users, tone: 'up', delta: 'across all tenants' },
        { label: 'Total revenue', value: money(o.revenue), icon: DollarSign, tone: 'up', delta: 'approved orders' },
        { label: 'Active companies', value: String(o.activeCompanies), icon: CreditCard, tone: 'up', delta: `of ${o.companies}` },
        { label: 'Pending requests', value: String(o.pendingPlanRequests), icon: Ticket, tone: 'down', delta: 'plan requests' },
        { label: 'Pending orders', value: String(o.pendingOrders), icon: TrendingUp, tone: 'down', delta: 'need review' },
      ];
  const REVENUE_VIEW = USE_MOCKS || !o ? REVENUE : o.revenueTrend;
  const TOP_PLANS_VIEW = USE_MOCKS || !o
    ? TOP_PLANS
    : Object.entries(o.planMix)
        .map(([name, subscribers]) => ({ name, subscribers: Number(subscribers), revenue: 0 }))
        .sort((a, b) => b.subscribers - a.subscribers);
  const ACTIVITY_VIEW = USE_MOCKS || !o
    ? ACTIVITY
    : [
        ...rows.slice(0, 3).map((row, index) => ({ id: index + 1, type: 'company', message: `Company: ${String(row.name)}`, time: String(row.created ?? '') })),
        { id: 90, type: 'plan', message: `${o.pendingPlanRequests} plan request(s) awaiting review`, time: 'now' },
        { id: 91, type: 'payment', message: `${o.pendingOrders} plan order(s) pending`, time: 'now' },
      ];

  const planLabels = TOP_PLANS_VIEW.map((plan) => plan.name);
  const planSubscribers = TOP_PLANS_VIEW.map((plan) => plan.subscribers);

  return (
    <div>
      <PageHeader
        title="Platform overview"
        subtitle="Every tenant, subscription and platform event across Career Creed HR."
        actions={
          <Button
            variant="ghost"
            icon={<RefreshCw size={14} />}
            onClick={() => {
              void companies.refetch();
              void overview.refetch();
              push('Platform metrics refreshed');
            }}
          >
            Refresh
          </Button>
        }
      />

      {/* same workforce pulse card the company dashboard shows (platform-wide for the super admin) */}
      <div className="grid12" style={{ marginBottom: 18 }}>
        <div className="widget" style={{ gridColumn: 'span 12' }}>
          <PulseWidget />
        </div>
      </div>

      <div className="kp" style={{ marginBottom: 18 }}>
        {STATS_VIEW.map((stat) => {
          const Icon = stat.icon;
          return (
            <div className="kc" key={stat.label}>
              <div className="ki">
                <Icon />
              </div>
              <small>{stat.label}</small>
              <strong>{stat.value}</strong>
              <em className={stat.tone === 'up' ? 'up' : 'ng'}>{stat.delta}</em>
            </div>
          );
        })}
      </div>

      <div className="grid12" style={{ marginBottom: 18 }}>
        <div style={{ gridColumn: 'span 8' }}>
          <ChartCard title="Recurring revenue (US$)" height={230}>
            <HeadcountLine labels={REVENUE_VIEW.labels} data={REVENUE_VIEW.data} />
          </ChartCard>
        </div>
        <div style={{ gridColumn: 'span 4' }}>
          <ChartCard title="Subscribers by plan" height={230}>
            <PayrollBars labels={planLabels} gross={planSubscribers} net={USE_MOCKS ? planSubscribers.map((value) => value + 18) : planSubscribers} />
          </ChartCard>
        </div>
      </div>

      <div className="grid12">
        <div style={{ gridColumn: 'span 6' }}>
          <Card title="Recent activity">
            {ACTIVITY_VIEW.map((item) => (
              <div className="ai" key={item.id}>
                <span
                  className={`led ${item.type === 'payment' ? '' : item.type === 'plan' ? 'y' : 'b'}`}
                  aria-hidden="true"
                />
                <div style={{ flex: 1 }}>
                  <b>{item.message}</b>
                  <small>
                    {item.time} · {item.type}
                  </small>
                </div>
              </div>
            ))}
          </Card>
        </div>

        <div style={{ gridColumn: 'span 6' }}>
          <Card
            title="Top performing plans"
            action={
              <Button variant="ghost" size="sm" onClick={() => navigate('/plan-orders')}>
                Orders
              </Button>
            }
          >
            {TOP_PLANS_VIEW.map((plan, index) => (
              <div className="lr" key={plan.name}>
                <div className="ki" style={{ width: 32, height: 32, margin: 0 }}>
                  <b style={{ fontSize: 12 }}>#{index + 1}</b>
                </div>
                <div>
                  <b style={{ fontSize: 13 }}>{plan.name}</b>
                  <small>{plan.subscribers} subscribers</small>
                </div>
                {USE_MOCKS ? <b className="mono">{money(plan.revenue)}</b> : null}
              </div>
            ))}
          </Card>
        </div>

        <div style={{ gridColumn: 'span 12' }}>
          <Card
            title="Newest companies"
            action={
              <div style={{ display: 'flex', gap: 6 }}>
                <Button variant="ghost" size="sm" icon={<UserPlus size={13} />} onClick={() => navigate('/companies')}>
                  Manage tenants
                </Button>
                <Button variant="ghost" size="sm" onClick={() => navigate('/plan-requests')}>
                  Plan requests
                </Button>
              </div>
            }
          >
            <div className="tw">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Plan</th>
                    <th>People</th>
                    <th>Created</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} onClick={() => navigate('/companies')}>
                      <td>
                        <div className="cell-person">
                          <div>
                            <b>{String(row.name)}</b>
                            <small>{String(row.email ?? '')}</small>
                          </div>
                        </div>
                      </td>
                      <td>{String(row.plan ?? '—')}</td>
                      <td className="mono">{String(row.people ?? 0)}</td>
                      <td className="mut">{String(row.created ?? '—')}</td>
                      <td>
                        <span className={`badge ${row.status === 'Active' ? 'sg' : 'sy'}`}>{row.status}</span>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="mut" style={{ textAlign: 'center', padding: 24 }}>
                        {companies.isLoading ? 'Loading tenants…' : 'No companies yet'}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
