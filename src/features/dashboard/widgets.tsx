import { Briefcase, CalendarCheck, CalendarDays, Clock, TrendingUp, Users } from 'lucide-react';
import type { Kpi } from '@/types';
import { Card } from '@/components/ui/card';
import { ToneTag } from '@/components/ui/badge';
import { useDashboardData } from '@/services/dashboard';
import {
  AttendancePolar,
  AttritionChart,
  ChartCard,
  DepartmentBars,
  DepartmentDoughnut,
  HeadcountLine,
  LeaveBalanceBars,
} from '@/components/charts';
import { CountUp } from '@/components/charts/insights';

const EmptyChart = ({ text }: { text: string }) => (
  <p className="mut" style={{ fontSize: 12.5, display: 'grid', placeItems: 'center', height: '100%', margin: 0 }}>
    {text}
  </p>
);

const KPI_ICONS = {
  users: Users,
  check: CalendarCheck,
  leave: CalendarDays,
  briefcase: Briefcase,
  // the employee self dashboard sends 'clock' (late arrivals)
  clock: Clock,
};

export function PulseWidget() {
  const PULSE = useDashboardData().data.pulse;
  const pct = `${PULSE.total ? (PULSE.checkedIn / PULSE.total) * 100 : 0}`;
  return (
    <div className="hero">
      <small>Today&apos;s workforce pulse</small>
      <strong>
        {PULSE.rate.toFixed(1)}
        <span>%</span>
      </strong>
      <div style={{ fontSize: 13, opacity: 0.9 }}>
        {PULSE.checkedIn} of {PULSE.total} people checked in so far
      </div>
      <div className="bar" role="progressbar" aria-label="Check-in rate" aria-valuenow={PULSE.rate} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${pct}%` }} />
      </div>
      <div className="hs">
        <span>
          <b>{String(PULSE.late).padStart(2, '0')}</b>
          Late arrivals
        </span>
        <span>
          <b>{String(PULSE.onLeave).padStart(2, '0')}</b>
          On leave
        </span>
        <span>
          <b>{String(PULSE.absent).padStart(2, '0')}</b>
          Absent
        </span>
      </div>
    </div>
  );
}

export function AiWidget() {
  const { insights: INSIGHTS } = useDashboardData().data;
  const tones: Record<string, 't1' | 't2' | 't3'> = { Risk: 't3', Cost: 't2', Win: 't1' };
  return (
    <Card title="Highlights">
      {INSIGHTS.map((insight) => (
        <div className="ai" key={insight.title}>
          <ToneTag tone={tones[insight.tag] ?? 't0'}>{insight.tag}</ToneTag>
          <div>
            <b>{insight.title}</b>
            <small>{insight.body}</small>
          </div>
        </div>
      ))}
    </Card>
  );
}

export function KpiStrip() {
  const KPIS = useDashboardData().data.kpis;
  return (
    <div className="kp">
      {KPIS.map((kpi: Kpi) => {
        // fall back to the people icon if the server sends an icon we don't map yet
        const Icon = KPI_ICONS[kpi.icon] ?? Users;
        return (
          <div className="kc" key={kpi.label}>
            <div className="ki">
              <Icon />
            </div>
            <small>{kpi.label}</small>
            <strong><AnimatedValue value={String(kpi.value)} /></strong>
            <em className={kpi.tone === 'up' ? 'up' : 'ng'}>
              {kpi.tone === 'up' ? '▲' : '▼'} {kpi.delta}
            </em>
          </div>
        );
      })}
    </div>
  );
}

/** "1,240", "92.5%", "₹4.2L" … count up the number part and keep prefix / suffix. */
function AnimatedValue({ value }: { value: string }) {
  const m = /^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/.exec(value);
  if (!m) return <>{value}</>;
  const [, prefix, digits, suffix] = m;
  const target = Number(digits!.replace(/,/g, ''));
  const decimals = digits!.includes('.') ? digits!.split('.')[1]!.length : 0;
  return (
    <>
      {prefix}
      <CountUp value={target} format={(v) => v.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} />
      {suffix}
    </>
  );
}

export function GrowthWidget() {
  const GROWTH = useDashboardData().data.growth;
  return (
    <ChartCard title="Headcount growth" action={<TrendingUp size={15} className="mut" />}>
      <HeadcountLine labels={GROWTH.labels} data={GROWTH.data} />
    </ChartCard>
  );
}

export function MixWidget() {
  const DEPARTMENTS = useDashboardData().data.departments;
  const total = DEPARTMENTS.data.reduce((sum, value) => sum + value, 0);
  return (
    <Card title="Department mix">
      <div className="donut-wrap">
        <div className="donut" style={{ height: 176 }}>
          <DepartmentDoughnut labels={DEPARTMENTS.labels} data={DEPARTMENTS.data} />
          <div className="donut-center">
            <div>
              <b>{total}</b>
              <small>people</small>
            </div>
          </div>
        </div>
        <ul className="legend">
          {DEPARTMENTS.labels.map((label, index) => (
            <li key={label}>
              <i style={{ background: ['#2b9cf2', '#a78bfa', '#34d399', '#fb923c', '#f472b6'][index] }} />
              {label}
              <b>{total ? Math.round(((DEPARTMENTS.data[index] ?? 0) / total) * 100) : 0}%</b>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

export function AttritionWidget() {
  const TENURE = useDashboardData().data.tenure;
  const risk = TENURE.risk;
  return (
    <ChartCard title="Attrition by tenure">
      <AttritionChart labels={TENURE.labels} exits={TENURE.exits} risk={risk ?? TENURE.exits.map(() => 0)} />
      <div className="chart-legend">
        <span>
          <i style={{ background: 'rgba(43,156,242,.7)' }} /> Exits
        </span>
        {risk ? (
          <span>
            <i style={{ background: '#a78bfa' }} /> Risk score
          </span>
        ) : null}
      </div>
    </ChartCard>
  );
}

export function AttendanceWidget() {
  const PULSE = useDashboardData().data.pulse;
  const present = Math.max(PULSE.checkedIn - PULSE.late, 0);
  const total = present + PULSE.late + PULSE.onLeave + PULSE.absent;
  return (
    <ChartCard title="Attendance today">
      {total === 0 ? (
        <EmptyChart text="Nobody has checked in yet today" />
      ) : (
        <AttendancePolar present={present} late={PULSE.late} onLeave={PULSE.onLeave} absent={PULSE.absent} />
      )}
      <div className="chart-legend">
        <span>
          <i style={{ background: '#2b9cf2' }} /> Present {present}
        </span>
        <span>
          <i style={{ background: '#fb923c' }} /> Late {PULSE.late}
        </span>
        <span>
          <i style={{ background: '#a78bfa' }} /> On leave {PULSE.onLeave}
        </span>
        <span>
          <i style={{ background: '#f472b6' }} /> Absent {PULSE.absent}
        </span>
      </div>
    </ChartCard>
  );
}

export function LeaveWidget() {
  const BALANCES = useDashboardData().data.leaveBalance;
  return (
    <ChartCard title="Leave balance">
      {BALANCES.length === 0 ? (
        <EmptyChart text="No leave balances yet" />
      ) : (
        <LeaveBalanceBars
          labels={BALANCES.map((balance) => balance.type)}
          left={BALANCES.map((balance) => balance.left)}
          total={BALANCES.map((balance) => balance.total)}
        />
      )}
      <div className="chart-legend">
        <span>
          <i style={{ background: 'var(--ac)' }} /> Remaining
        </span>
        <span>
          <i style={{ background: 'rgba(167,139,250,.75)' }} /> Used
        </span>
      </div>
    </ChartCard>
  );
}

export function DeptBarWidget() {
  const DEPARTMENTS = useDashboardData().data.departments;
  const total = DEPARTMENTS.data.reduce((sum, value) => sum + value, 0);
  return (
    <ChartCard title="Headcount by department">
      {total === 0 ? (
        <EmptyChart text="No departments with people yet" />
      ) : (
        <DepartmentBars labels={DEPARTMENTS.labels} data={DEPARTMENTS.data} />
      )}
    </ChartCard>
  );
}
