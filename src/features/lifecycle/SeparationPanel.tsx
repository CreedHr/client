import { useQuery } from '@tanstack/react-query';
import { SkeletonRows } from '@/components/ui/states';
import { errorMessage, http } from '@/lib/http';
import { useModuleConfig } from '@/services/meta';
import { useRecords } from '@/services/queries';
import { actionIcon, actionsFor, useRowActions } from '@/features/modules/RowActions';
import type { HrRecord } from '@/types';

const inr = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value);

/** Separation drawer: clearance checklist (incl. asset recovery) and the full & final breakup. */
export function SeparationPanel({ row }: { row: HrRecord }) {
  const config = useModuleConfig('separationTasks');
  const records = useRecords('separationTasks', { parentId: row.id, pageSize: 100 });
  const rowActions = useRowActions('separationTasks');
  const items = records.data?.items ?? [];
  const fnf = String(row.fnfBreakup ?? '')
    .split('; ')
    .filter(Boolean)
    .map((line) => {
      const at = line.lastIndexOf(': ');
      return { label: line.slice(0, at), amount: Number(line.slice(at + 2)) };
    });

  return (
    <section>
      <h4 style={{ margin: '16px 0 8px' }}>Clearance · {String(row.clearance ?? '')}</h4>
      {records.isLoading ? <SkeletonRows rows={4} cols={3} /> : null}
      {records.error ? <p className="mut">{errorMessage(records.error)}</p> : null}
      {items.length ? (
        <div className="tw">
          <table className="tbl">
            <tbody>
              {items.map((task) => (
                <tr key={task.id}>
                  <td className="mut" style={{ width: 90 }}>{String(task.department)}</td>
                  <td>
                    {String(task.title)}
                    {task.note ? <div className="mut" style={{ fontSize: 12 }}>{String(task.note)}</div> : null}
                    {task.recoveryAmount ? <div className="mut" style={{ fontSize: 12 }}>Recover {inr(Number(task.recoveryAmount))}</div> : null}
                  </td>
                  <td>{String(task.status)}</td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    {actionsFor(task, config.rowActions).map((action) => {
                      const Icon = actionIcon(action.icon);
                      return (
                        <button key={action.key} type="button" className="icon-btn" title={action.label} aria-label={action.label} onClick={() => rowActions.run(action, task)}>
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
      ) : null}
      {fnf.length ? (
        <>
          <h4 style={{ margin: '16px 0 8px' }}>Full & final · {String(row.fnfStatus ?? '')}</h4>
          <dl className="kv">
            {fnf.map((item, index) => (
              <div key={`${item.label}-${index}`} style={{ display: 'contents' }}>
                <dt>{item.label}</dt>
                <dd className="mono">{Number.isFinite(item.amount) ? inr(item.amount) : '—'}</dd>
              </div>
            ))}
            <div style={{ display: 'contents' }}>
              <dt>
                <b>Net payable</b>
              </dt>
              <dd className="mono">
                <b>{inr(Number(row.fnfTotal ?? 0))}</b>
              </dd>
            </div>
          </dl>
        </>
      ) : null}
      {rowActions.dialog}
    </section>
  );
}

interface Analytics {
  months: number;
  exits: number;
  headcount: number;
  attritionRate: number;
  voluntary: number;
  involuntary: number;
  regretted: number;
  avgTenureMonths: number | null;
  retained: number;
  openExits: number;
  alumni: number;
  byReason: { label: string; count: number }[];
  byDepartment: { label: string; count: number }[];
}

/** Separations page: exit analytics for the last 12 months. */
export function ExitAnalytics() {
  const query = useQuery<Analytics>({ queryKey: ['exit-analytics'], queryFn: () => http.get('/lifecycle/exit-analytics?months=12') });
  const a = query.data;
  if (!a) return null;
  const top = (list: { label: string; count: number }[]) =>
    list.slice(0, 4).map((r) => `${r.label} (${r.count})`).join(', ') || '—';
  return (
    <div className="stats-strip">
      <div>
        <small>Exits · 12 months</small>
        <b>{a.exits}</b>
        <em>
          {a.voluntary} voluntary · {a.involuntary} involuntary
        </em>
      </div>
      <div>
        <small>Attrition</small>
        <b>{a.attritionRate}%</b>
        <em>{a.regretted} regretted</em>
      </div>
      <div>
        <small>Average tenure at exit</small>
        <b>{a.avgTenureMonths ?? '—'}</b>
        <em>months</em>
      </div>
      <div>
        <small>Open exits / retained</small>
        <b>
          {a.openExits} / {a.retained}
        </b>
        <em>{a.alumni} alumni eligible for rehire</em>
      </div>
      <div>
        <small>Top reasons</small>
        <em>{top(a.byReason)}</em>
      </div>
      <div>
        <small>By department</small>
        <em>{top(a.byDepartment)}</em>
      </div>
    </div>
  );
}
