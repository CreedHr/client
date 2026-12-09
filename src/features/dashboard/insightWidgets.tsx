import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { money } from '@/lib/utils';
import { useInsights, type Insights } from '@/services/insights';
import { BarsChart, CountUp, DonutChart, FunnelChart, PALETTE, ReportCard, TrendChart } from '@/components/charts/insights';
import type { WidgetId } from '@/types';

const rupees = (v: number) => money(v, true);
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const legendOf = (labels: (string | number)[], data: number[], fmt: (v: number) => string = String) =>
  labels.map((l, i) => ({ label: `${l} · ${fmt(data[i] ?? 0)}`, color: PALETTE[i % PALETTE.length]! }));
const rowsOf = (head: string[], labels: (string | number)[], ...cols: (number | null)[][]) => [head, ...labels.map((l, i) => [String(l), ...cols.map((c) => c[i] ?? null)])];

/** Which insight section a widget needs; the widget is hidden when the caller cannot see that section. */
export const INSIGHT_SECTION: Partial<Record<WidgetId, keyof Insights>> = {
  attTrend: 'attendance',
  approvals: 'pending',
  leaveType: 'leave',
  payTrend: 'payroll',
  flow: 'workforce',
  hiring: 'hiring',
  expense: 'expenses',
  rating: 'ratings',
  diversity: 'workforce',
  assetMix: 'assets',
};

const useData = () => useInsights().data;

export function AttendanceTrendWidget() {
  const a = useData()?.attendance;
  if (!a) return null;
  const hasData = a.presentRate.some((v) => v !== null);
  return (
    <ReportCard
      title="Attendance trend · last 30 days"
      figure={a.average !== null ? <><CountUp value={a.average} format={(v) => v.toFixed(1)} />%</> : '—'}
      caption="average daily presence"
      height={230}
      empty={hasData ? null : 'No attendance recorded in the last 30 days'}
      legend={[{ label: 'Present %', color: 'var(--ac)' }, { label: 'Late arrivals', color: 'rgba(251,146,60,.7)' }]}
      rows={rowsOf(['Date', 'Present %', 'Late arrivals', 'Avg hours'], a.labels, a.presentRate, a.late, a.avgHours)}
    >
      <TrendChart labels={a.labels} series={[{ label: 'Present', data: a.presentRate }]} bars={[{ label: 'Late', data: a.late, color: 'rgba(251,146,60,.55)' }]} y={(v) => `${v}%`} y2 max={100} />
    </ReportCard>
  );
}

export function ApprovalsWidget() {
  const pending = useData()?.pending;
  if (!pending) return null;
  const total = sum(pending.map((p) => p.count));
  return (
    <Card title="Waiting for approval" className="report-card">
      <div className="rc-figure">
        <b><CountUp value={total} /></b>
        <small>{total ? 'requests need a decision' : 'nothing pending'}</small>
      </div>
      {total === 0 ? (
        <p className="rc-empty" style={{ height: 120 }}>
          <CheckCircle2 size={18} /> All caught up
        </p>
      ) : (
        <ul className="approvals">
          {pending.map((p, i) => (
            <li key={p.key} style={{ '--i': i } as React.CSSProperties}>
              <Link to={p.path}>
                <span className="dot" style={{ background: PALETTE[i % PALETTE.length] }} />
                <span>{p.label}</span>
                <b>{p.count}</b>
                <ArrowUpRight size={13} />
              </Link>
              <i className="meter" style={{ width: `${total ? (p.count / total) * 100 : 0}%`, background: PALETTE[i % PALETTE.length] }} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function LeaveTypeWidget() {
  const d = useData();
  const l = d?.leave;
  if (!d || !l) return null;
  return (
    <ReportCard
      title="Leave taken by type"
      height={190}
      empty={l.total ? null : `No approved leave in the last ${d.months} months`}
      legend={legendOf(l.byType.labels, l.byType.data, (v) => `${v}d`)}
      rows={rowsOf(['Leave type', 'Days'], l.byType.labels, l.byType.data)}
    >
      <DonutChart labels={l.byType.labels} data={l.byType.data} format={(v) => `${v} days`} center={<div><b><CountUp value={l.total} /></b><small>days</small></div>} />
    </ReportCard>
  );
}

export function PayrollTrendWidget() {
  const d = useData();
  const p = d?.payroll;
  if (!d || !p) return null;
  return (
    <ReportCard
      title="Payroll cost"
      figure={<CountUp value={p.total} format={rupees} />}
      caption={`employer cost over ${d.months} months`}
      height={230}
      empty={p.total ? null : `No processed payroll in the last ${d.months} months`}
      legend={[{ label: 'Gross pay', color: PALETTE[0]! }, { label: 'Net pay', color: PALETTE[2]! }, { label: 'Employer cost', color: PALETTE[1]! }]}
      rows={rowsOf(['Month', 'Gross', 'Net', 'Employer cost'], d.labels, p.gross, p.net, p.employerCost)}
    >
      <BarsChart
        labels={d.labels}
        series={[{ label: 'Gross', data: p.gross, color: PALETTE[0] }, { label: 'Net', data: p.net, color: PALETTE[2] }, { label: 'Employer cost', data: p.employerCost, color: PALETTE[1] }]}
        y={rupees}
      />
    </ReportCard>
  );
}

export function FlowWidget() {
  const d = useData();
  const w = d?.workforce;
  if (!d || !w) return null;
  return (
    <ReportCard
      title="Joiners, exits & headcount"
      figure={<><CountUp value={w.attrition} format={(v) => v.toFixed(1)} />%</>}
      caption="annualised attrition"
      height={220}
      legend={[{ label: 'Headcount', color: 'var(--ac)' }, { label: 'Joiners', color: 'rgba(52,211,153,.75)' }, { label: 'Exits', color: 'rgba(244,114,182,.75)' }]}
      rows={rowsOf(['Month', 'Headcount', 'Joiners', 'Exits'], d.labels, w.headcount, w.joiners, w.exits)}
    >
      <TrendChart labels={d.labels} series={[{ label: 'Headcount', data: w.headcount }]} bars={[{ label: 'Joiners', data: w.joiners, color: 'rgba(52,211,153,.65)' }, { label: 'Exits', data: w.exits, color: 'rgba(244,114,182,.65)' }]} y2 />
    </ReportCard>
  );
}

export function HiringWidget() {
  const h = useData()?.hiring;
  if (!h) return null;
  const top = h.data[0] ?? 0;
  const hired = h.data[h.data.length - 1] ?? 0;
  return (
    <ReportCard
      title="Hiring funnel"
      figure={top ? <><CountUp value={(hired / top) * 100} format={(v) => v.toFixed(1)} />%</> : '—'}
      caption={`applicant-to-hire · ${h.rejected} rejected`}
      height={210}
      empty={top ? null : 'No candidates in this period'}
      rows={rowsOf(['Stage', 'Candidates'], h.labels, h.data)}
    >
      <FunnelChart labels={h.labels} data={h.data} />
    </ReportCard>
  );
}

export function ExpenseWidget() {
  const d = useData();
  const e = d?.expenses;
  if (!d || !e) return null;
  return (
    <ReportCard
      title="Expenses by category"
      height={190}
      empty={e.total ? null : `No expense claims in the last ${d.months} months`}
      legend={legendOf(e.byCategory.labels.slice(0, 5), e.byCategory.data.slice(0, 5), rupees)}
      rows={rowsOf(['Category', 'Amount (INR)'], e.byCategory.labels, e.byCategory.data)}
    >
      <DonutChart labels={e.byCategory.labels} data={e.byCategory.data} format={rupees} center={<div><b><CountUp value={e.total} format={rupees} /></b><small>claimed</small></div>} />
    </ReportCard>
  );
}

export function RatingWidget() {
  const r = useData()?.ratings;
  if (!r) return null;
  const avg = r.reviews ? r.data.reduce((s, n, i) => s + n * (i + 1), 0) / r.reviews : 0;
  return (
    <ReportCard
      title="Performance ratings"
      figure={r.reviews ? <CountUp value={avg} format={(v) => v.toFixed(2)} /> : '—'}
      caption={`average of ${r.reviews} review${r.reviews === 1 ? '' : 's'}`}
      height={180}
      empty={r.reviews ? null : 'No completed appraisals yet'}
      rows={rowsOf(['Rating', 'Reviews'], r.labels, r.data)}
    >
      <BarsChart labels={r.labels.map((l) => `★ ${l}`)} series={[{ label: 'Reviews', data: r.data, color: PALETTE[1] }]} />
    </ReportCard>
  );
}

export function DiversityWidget() {
  const w = useData()?.workforce;
  if (!w) return null;
  const total = sum(w.gender.data);
  return (
    <ReportCard
      title="Gender & age mix"
      height={150}
      empty={total ? null : 'No employees in this view'}
      legend={legendOf(w.gender.labels, w.gender.data, (v) => `${total ? Math.round((v / total) * 100) : 0}%`)}
      rows={[...rowsOf(['Gender', 'People'], w.gender.labels, w.gender.data), ...rowsOf(['Age band', 'People'], w.age.labels, w.age.data)]}
    >
      <div className="split">
        <div>
          <DonutChart labels={w.gender.labels} data={w.gender.data} center={<div><b><CountUp value={total} /></b><small>people</small></div>} />
        </div>
        <div>
          <BarsChart labels={w.age.labels} series={[{ label: 'People', data: w.age.data, color: PALETTE[5] }]} />
        </div>
      </div>
    </ReportCard>
  );
}

export function AssetMixWidget() {
  const a = useData()?.assets;
  if (!a) return null;
  const total = sum(a.data);
  return (
    <ReportCard
      title="Assets by status"
      figure={<CountUp value={a.value} format={rupees} />}
      caption="purchase value"
      height={170}
      empty={total ? null : 'No assets registered'}
      legend={legendOf(a.labels, a.data)}
      rows={rowsOf(['Status', 'Assets'], a.labels, a.data)}
    >
      <DonutChart labels={a.labels} data={a.data} center={<div><b><CountUp value={total} /></b><small>assets</small></div>} />
    </ReportCard>
  );
}
