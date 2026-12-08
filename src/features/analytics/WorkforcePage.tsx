import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { SkeletonRows } from '@/components/ui/states';
import { errorMessage, http } from '@/lib/http';

interface Workforce {
  headcount: number;
  byDepartment: Record<string, number>;
  gender: Record<string, number>;
  ageBands: Record<string, number>;
  averageTenureYears: number | null;
  joiningTrend: Record<string, number>;
  exitTrend: Record<string, number>;
  attritionRate: number;
  absenteeismRate: number;
  leaveTrend: Record<string, number>;
  leaveLiability: number;
  salary: { period: string; gross: number; employerCost: number; byDepartment: { department: string; gross: number; cost: number }[] } | null;
  overtimeCost: number | null;
  timeToFillDays: number | null;
}

const inr = (v: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v);
const month = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });

function Bars({ data, format = (v: number) => String(v) }: { data: Record<string, number>; format?: (v: number) => string }) {
  const max = Math.max(1, ...Object.values(data));
  return (
    <div style={{ fontSize: 12.5 }}>
      {Object.entries(data).map(([label, value]) => (
        <div key={label} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 70px', gap: 8, alignItems: 'center', marginBottom: 4 }}>
          <span className="mut">{label}</span>
          <div className="meter" style={{ margin: 0 }}><i style={{ width: `${(value / max) * 100}%` }} /></div>
          <span className="mono" style={{ textAlign: 'right' }}>{format(value)}</span>
        </div>
      ))}
    </div>
  );
}

function Trend({ data }: { data: Record<string, number> }) {
  return <Bars data={Object.fromEntries(Object.entries(data).map(([k, v]) => [month(k), v]))} />;
}

/** Workforce analytics: headcount, diversity, age, tenure, joining / exits, attrition, absenteeism, leave, salary cost. */
export default function WorkforcePage() {
  const query = useQuery<Workforce>({ queryKey: ['workforce'], queryFn: () => http.get('/analytics/workforce') });
  const d = query.data;

  return (
    <div>
      <PageHeader title="Workforce analytics"
        subtitle="Live figures for the people you can see. Attrition covers the last 12 months; absenteeism the last 30 days." />
      {query.error ? <p className="mut">{errorMessage(query.error)}</p> : null}
      {!d ? <SkeletonRows rows={6} cols={4} /> : (
        <>
          <div className="stats-strip" style={{ marginBottom: 14 }}>
            <div><small>Headcount</small><b>{d.headcount}</b></div>
            <div><small>Attrition (12 mo)</small><b>{d.attritionRate}%</b></div>
            <div><small>Absenteeism (30 d)</small><b>{d.absenteeismRate}%</b></div>
            <div><small>Avg tenure</small><b>{d.averageTenureYears ?? '—'} yrs</b></div>
            <div><small>Leave liability</small><b>{inr(d.leaveLiability)}</b></div>
            <div><small>Time to fill</small><b>{d.timeToFillDays !== null ? `${d.timeToFillDays} d` : '—'}</b></div>
          </div>
          <div className="extras two">
            <Card title="Headcount by department"><Bars data={d.byDepartment} /></Card>
            <Card title="Gender ratio"><Bars data={d.gender} format={(v) => `${v} · ${d.headcount ? Math.round((v / d.headcount) * 100) : 0}%`} /></Card>
            <Card title="Age"><Bars data={d.ageBands} /></Card>
            <Card title="Joining trend (12 months)"><Trend data={d.joiningTrend} /></Card>
            <Card title="Exit trend (12 months)"><Trend data={d.exitTrend} /></Card>
            <Card title="Leave days taken (12 months)"><Trend data={d.leaveTrend} /></Card>
            <Card title={d.salary ? `Salary cost · ${d.salary.period}` : 'Salary cost'}>
              {d.salary ? (
                <>
                  <p style={{ fontSize: 12.5, margin: '0 0 8px' }}>Gross {inr(d.salary.gross)} · employer cost {inr(d.salary.employerCost)}{d.overtimeCost ? ` · overtime ${inr(d.overtimeCost)}` : ''}</p>
                  <Bars data={Object.fromEntries(d.salary.byDepartment.map((x) => [x.department, Number(x.cost)]))} format={inr} />
                </>
              ) : <p className="mut" style={{ fontSize: 12.5 }}>No processed payroll yet.</p>}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
