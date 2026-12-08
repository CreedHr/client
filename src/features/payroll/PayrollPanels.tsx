import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calculator, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';
import { useRecords } from '@/services/queries';
import type { HrRecord } from '@/types';

const inr = (value: number | null | undefined) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value ?? 0));

const REPORT_LABELS: Record<string, string> = {
  register: 'Salary register',
  bank: 'Bank transfer file',
  pf_ecr: 'PF ECR',
  esic: 'ESIC upload',
  pt: 'Professional tax',
  lwf: 'LWF',
  tds: 'TDS',
  variance: 'Variance',
  journal: 'Accounting journal',
  cost_centre: 'Cost centre',
  arrears: 'Retro differences',
};

const EVENT_LABELS: Record<string, string> = {
  processed: 'Processed',
  submitted: 'Submitted for approval',
  approved: 'Approved',
  rejected: 'Sent back',
  locked: 'Locked',
  released: 'Released',
  reopened: 'Reopened',
  rollback_requested: 'Rollback requested',
  rollback_cancelled: 'Rollback withdrawn',
  rolled_back: 'Rolled back to draft',
};

interface RunSummary {
  status: string;
  period: string | null;
  runType: string;
  totals: Record<string, number> | null;
  previous: { period: string; gross: number; net: number; employees: number } | null;
  exceptions: { employee?: string; severity: string; message: string }[];
  events: { event: string; note: string | null; created_at: string; user: string | null }[];
  reports: string[];
}

const STEPS = ['Draft', 'Processed', 'Submitted', 'Approved', 'Locked', 'Released'];

/** Payroll run drawer: lifecycle, statutory totals, exceptions, comparison, reports, entries and audit trail. */
export function PayrollRunPanel({ row }: { row: HrRecord }) {
  const { push } = useToast();
  const summary = useQuery<RunSummary>({
    queryKey: ['payroll-summary', row.id, row.status],
    queryFn: () => http.get(`/payroll/runs/${row.id}/summary`),
  });
  const entries = useRecords('payrollEntries', { parentId: row.id, pageSize: 200 });
  const s = summary.data;
  const t = s?.totals;
  const step = STEPS.indexOf(String(row.status));
  const download = (type: string) => {
    http.download(`/payroll/runs/${row.id}/reports/${type}`, `${type}-${s?.period ?? row.id}.${type === 'pf_ecr' ? 'txt' : 'csv'}`).catch((error) => push(errorMessage(error), 'error'));
  };

  return (
    <section>
      <h4 style={{ margin: '16px 0 8px' }}>Lifecycle</h4>
      <div className="steps" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 12 }}>
        {STEPS.map((label, i) => (
          <span key={label} className={i <= step ? '' : 'mut'}>
            {i < step ? '✓' : i === step ? '◉' : '○'} {label}
            {i < STEPS.length - 1 ? ' ›' : ''}
          </span>
        ))}
      </div>
      {row.rollbackRequested ? <p className="err" style={{ fontSize: 12.5 }}>Rollback requested — {String(row.rollbackRequested)}</p> : null}
      {summary.isLoading ? <SkeletonRows rows={3} cols={3} /> : null}
      {summary.error ? <p className="mut">{errorMessage(summary.error)}</p> : null}
      {t ? (
        <>
          <div className="stats-strip" style={{ marginTop: 12 }}>
            <div><small>Gross</small><b>{inr(t.gross)}</b></div>
            <div><small>Net pay</small><b>{inr(t.net)}</b></div>
            <div><small>TDS</small><b>{inr(t.tds)}</b></div>
            <div><small>Employer cost</small><b>{inr(t.employer_cost)}</b></div>
          </div>
          <dl className="kv">
            <dt>PF (employee + employer)</dt>
            <dd className="mono">{inr(t.pf_employee)} + {inr(t.pf_employer)}</dd>
            <dt>EDLI + admin charges</dt>
            <dd className="mono">{inr((t.pf_edli ?? 0) + (t.pf_admin ?? 0))}</dd>
            <dt>ESIC (employee + employer)</dt>
            <dd className="mono">{inr(t.esic_employee)} + {inr(t.esic_employer)}</dd>
            <dt>Professional tax</dt>
            <dd className="mono">{inr(t.pt)}</dd>
            <dt>LWF (employee + employer)</dt>
            <dd className="mono">{inr(t.lwf_employee)} + {inr(t.lwf_employer)}</dd>
            <dt>Loans recovered · arrears · adjustments</dt>
            <dd className="mono">{inr(t.loans)} · {inr(t.arrears)} · {inr(t.adjustments)}</dd>
            {s?.previous ? (
              <>
                <dt>vs {s.previous.period}</dt>
                <dd className="mono">
                  Net {inr(s.previous.net)} → {inr(t.net)} ({s.previous.net ? (((t.net - s.previous.net) / s.previous.net) * 100).toFixed(1) : '—'}%)
                </dd>
              </>
            ) : null}
          </dl>
        </>
      ) : null}

      {s?.exceptions.length ? (
        <>
          <h4 style={{ margin: '14px 0 6px' }}>
            Exceptions · {s.exceptions.filter((x) => x.severity === 'error').length} error(s), {s.exceptions.filter((x) => x.severity !== 'error').length} warning(s)
          </h4>
          <ul style={{ fontSize: 12.5, margin: 0, paddingLeft: 18, maxHeight: 180, overflow: 'auto' }}>
            {s.exceptions.map((x, i) => (
              <li key={i} className={x.severity === 'error' ? 'err' : ''}>
                {x.employee ? <b>{x.employee}: </b> : null}
                {x.message}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {s?.reports.length ? (
        <>
          <h4 style={{ margin: '14px 0 6px' }}>Reports</h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {s.reports.map((type) => (
              <Button key={type} size="sm" variant="ghost" icon={<Download size={13} />} onClick={() => download(type)}>
                {REPORT_LABELS[type] ?? type}
              </Button>
            ))}
          </div>
        </>
      ) : null}

      {entries.data?.items.length ? (
        <>
          <h4 style={{ margin: '14px 0 6px' }}>Employees · {entries.data.total}</h4>
          <div className="tw" style={{ maxHeight: 280, overflow: 'auto' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Paid days</th>
                  <th>Gross</th>
                  <th>PF</th>
                  <th>TDS</th>
                  <th>Net</th>
                </tr>
              </thead>
              <tbody>
                {entries.data.items.map((e) => (
                  <tr key={e.id} title={String(e.breakup ?? '')}>
                    <td>
                      {String(e.employee)}
                      {e.exceptions ? (
                        <div className={e.status === 'Error' ? 'err' : 'mut'} style={{ fontSize: 11.5 }} title={String(e.exceptions)}>
                          {String(e.exceptions).split('; ').length} {e.status === 'Error' ? 'issue(s), incl. errors' : 'warning(s)'}
                        </div>
                      ) : null}
                    </td>
                    <td>{String(e.paidDays)}</td>
                    <td className="mono">{inr(Number(e.gross))}</td>
                    <td className="mono">{inr(Number(e.pf))}</td>
                    <td className="mono">{inr(Number(e.tds))}</td>
                    <td className="mono">{inr(Number(e.net))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      {s?.events.length ? (
        <>
          <h4 style={{ margin: '14px 0 6px' }}>Audit trail</h4>
          <ul style={{ fontSize: 12.5, margin: 0, paddingLeft: 18 }}>
            {s.events.map((ev, i) => (
              <li key={i}>
                <b>{EVENT_LABELS[ev.event] ?? ev.event}</b> · {ev.user ?? 'system'} · {new Date(ev.created_at).toLocaleString('en-IN')}
                {ev.note ? <span className="mut"> — {ev.note}</span> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

interface ComplianceDashboard {
  overdue: number;
  dueSoon: number;
  pending: number;
  items: { id: number; title: string; dueDate: string; amount: number | null; overdue: boolean; daysLeft: number; penalty: string | null }[];
}

/** Payroll runs + compliance pages: what is due, overdue and the penalty exposure. */
export function ComplianceStrip({ showExport = false }: { showExport?: boolean }) {
  const { push } = useToast();
  const query = useQuery<ComplianceDashboard>({ queryKey: ['payroll-compliance'], queryFn: () => http.get('/payroll/compliance') });
  const d = query.data;
  if (query.error) return null;

  return (
    <Card
      title="Compliance"
      action={
        showExport ? (
          <Button size="sm" variant="ghost" icon={<Download size={13} />}
            onClick={() => http.download('/payroll/reports/ctc-master', 'ctc-master.csv').catch((error) => push(errorMessage(error), 'error'))}>
            CTC master
          </Button>
        ) : null
      }
    >
      {d ? (
        <>
          <div className="stats-strip" style={{ marginBottom: 10 }}>
            <div><small>Overdue</small><b className={d.overdue ? 'err' : ''}>{d.overdue}</b></div>
            <div><small>Due in 7 days</small><b>{d.dueSoon}</b></div>
            <div><small>Pending</small><b>{d.pending}</b></div>
          </div>
          <ul style={{ fontSize: 12.5, margin: 0, paddingLeft: 18 }}>
            {d.items.slice(0, 6).map((i) => (
              <li key={i.id} className={i.overdue ? 'err' : ''}>
                {i.title} — due {new Date(`${i.dueDate}T00:00:00`).toLocaleDateString('en-IN')}
                {i.amount !== null ? ` · ${inr(i.amount)}` : ''}
                {i.penalty ? <div className="mut" style={{ fontSize: 11.5 }}>{i.penalty}</div> : null}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <SkeletonRows rows={3} cols={2} />
      )}
    </Card>
  );
}

interface Simulation {
  breakdown: { lines: { code: string; name: string; kind: string; monthly: number }[]; employerPf: number; employerEsi: number; computedCtc: number };
  monthly: { gross: number; pfEmployee: number; esicEmployee: number; pt: number; tds: number; otherDeductions: number; net: number };
  regimes: Record<'new' | 'old', { tax: { total: number }; income: { taxable: number } }>;
  better: 'new' | 'old';
}

/** Salary structures page: CTC → monthly breakup, statutory deductions, take-home and tax under both regimes. */
export function SalarySimulator() {
  const { push } = useToast();
  const structures = useRecords('salaryStructures', { pageSize: 100 });
  const [structure, setStructure] = useState('');
  const [ctc, setCtc] = useState('600000');
  const [state, setState] = useState('Maharashtra');
  const [result, setResult] = useState<Simulation | null>(null);
  const [busy, setBusy] = useState(false);
  const names = (structures.data?.items ?? []).filter((s) => s.status === 'Active').map((s) => String(s.name));
  const run = async () => {
    setBusy(true);
    try {
      setResult(await http.post<Simulation>('/payroll/simulate', { structure: structure || names[0], annualCtc: ctc, state }));
    } catch (error) {
      push(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Salary simulator">
      <div className="toolbar" style={{ paddingLeft: 0, flexWrap: 'wrap' }}>
        <select value={structure} onChange={(e) => setStructure(e.target.value)} aria-label="Structure">
          {names.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
        <input value={ctc} onChange={(e) => setCtc(e.target.value)} inputMode="numeric" aria-label="Annual CTC" placeholder="Annual CTC" style={{ width: 130 }} />
        <input value={state} onChange={(e) => setState(e.target.value)} aria-label="State" placeholder="State (for PT)" style={{ width: 140 }} />
        <Button size="sm" icon={<Calculator size={13} />} disabled={busy || !names.length} onClick={() => void run()}>
          Calculate
        </Button>
      </div>
      {!names.length ? <p className="mut" style={{ fontSize: 12.5 }}>Create a salary structure first.</p> : null}
      {result ? (
        <div className="extras two" style={{ marginTop: 8 }}>
          <dl className="kv">
            {result.breakdown.lines.map((l) => (
              <span key={l.code} style={{ display: 'contents' }}>
                <dt>{l.name}</dt>
                <dd className="mono">{l.kind === 'deduction' ? '−' : ''}{inr(l.monthly)}</dd>
              </span>
            ))}
            <dt>Employer PF · ESIC</dt>
            <dd className="mono">{inr(result.breakdown.employerPf)} · {inr(result.breakdown.employerEsi)}</dd>
          </dl>
          <dl className="kv">
            <dt>Gross (monthly)</dt>
            <dd className="mono">{inr(result.monthly.gross)}</dd>
            <dt>PF · ESIC · PT</dt>
            <dd className="mono">−{inr(result.monthly.pfEmployee)} · −{inr(result.monthly.esicEmployee)} · −{inr(result.monthly.pt)}</dd>
            <dt>TDS (new regime, avg.)</dt>
            <dd className="mono">−{inr(result.monthly.tds)}</dd>
            <dt>Take-home</dt>
            <dd className="mono"><b>{inr(result.monthly.net)}</b></dd>
            <dt>Annual tax: new · old</dt>
            <dd className="mono">{inr(result.regimes.new.tax.total)} · {inr(result.regimes.old.tax.total)} ({result.regimes.new.tax.total === result.regimes.old.tax.total ? 'same under both' : `${result.better} is lower`}, without declarations)</dd>
          </dl>
        </div>
      ) : null}
    </Card>
  );
}

interface TaxSheet {
  fy: string;
  sheet: { regime: string; remainingMonths: number; projectedGross: number; income: { taxable: number; standard: number; hra: number; deductions: Record<string, number> };
    tax: { total: number; rebate: number; cess: number; surcharge: number }; alreadyDeducted: number; monthly: number; declaration: string | null };
  compare: Record<'new' | 'old', { total: number; taxableIncome: number }>;
  better: 'new' | 'old';
}

/** Tax declarations page (employees): projected tax, TDS per month and the regime comparison. */
export function TaxSheetCard() {
  const { role } = usePermissions();
  const query = useQuery<TaxSheet>({ queryKey: ['tax-sheet'], queryFn: () => http.get('/payroll/tax-sheet'), enabled: role === 'Employee', retry: false });
  const d = query.data;
  if (role !== 'Employee' || query.error) return null;

  return (
    <Card title={`My tax · FY ${d?.fy ?? ''}`}>
      {d ? (
        <dl className="kv">
          <dt>Regime used</dt>
          <dd>{d.sheet.regime.toUpperCase()}{d.sheet.declaration ? ` (declaration ${d.sheet.declaration})` : ' (default — declare to change)'}</dd>
          <dt>Projected income</dt>
          <dd className="mono">{inr(d.sheet.projectedGross)}</dd>
          <dt>Taxable after deductions</dt>
          <dd className="mono">{inr(d.sheet.income.taxable)}</dd>
          <dt>Annual tax</dt>
          <dd className="mono">{inr(d.sheet.tax.total)}</dd>
          <dt>Deducted so far</dt>
          <dd className="mono">{inr(d.sheet.alreadyDeducted)}</dd>
          <dt>TDS per month (next {d.sheet.remainingMonths})</dt>
          <dd className="mono"><b>{inr(d.sheet.monthly)}</b></dd>
          <dt>New vs old regime</dt>
          <dd className="mono">{inr(d.compare.new.total)} vs {inr(d.compare.old.total)} — {d.compare.new.total === d.compare.old.total ? 'same under both' : `${d.better} regime is lower`}</dd>
        </dl>
      ) : (
        <SkeletonRows rows={3} cols={2} />
      )}
    </Card>
  );
}
