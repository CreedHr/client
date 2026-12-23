import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, Copy, Database, FileSpreadsheet, KeyRound, Printer, RefreshCw, Target, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { BarsChart, DonutChart, PALETTE, ReportCard, TrendChart, CountUp } from '@/components/charts/insights';
import { errorMessage, http } from '@/lib/http';
import { buildXlsx, type Cell, type Sheet } from '@/lib/xlsx';

// ------------------------------------------------------------------ types (GET /bi/…)

interface Kpi {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  prev: number | null;
  delta: number | null;
  better: 'up' | 'down';
  target: number | null;
  status: 'green' | 'amber' | 'red' | null;
  drill: string | null;
  note?: string | null;
}
interface Chart { key: string; type: 'bar' | 'line' | 'doughnut'; title: string; labels: string[]; series: { label: string; data: (number | null)[] }[]; drill?: string; stacked?: boolean }
interface Column { key: string; label: string; type?: 'number' | 'money' | 'date' }
interface Table { key: string; title: string; columns: Column[]; rows: Record<string, string | number | null>[]; drill?: string }
interface Board { board: string; title: string; period: { from: string; to: string; months: number }; people: number; generatedAt: string; kpis: Kpi[]; charts: Chart[]; tables: Table[]; live?: boolean }
interface Meta {
  boards: { key: string; title: string; description: string }[];
  filters: { departments: { id: number; name: string }[]; branches: { id: number; name: string }[] };
  targets: Record<string, number>;
  targetDefs: { key: string; label: string; better: 'up' | 'down' }[];
  canManage: boolean;
}
interface Drill { title: string; count: number; columns: Column[]; rows: Record<string, string | number | null>[] }
interface Feed { enabled: boolean; createdAt: string | null; datasets: { key: string; label: string; url: string; csv: string }[]; token?: string; message?: string }

// ------------------------------------------------------------------ formatting

const inr = (v: number) =>
  v >= 1e7 ? `₹${(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(2)} L` : `₹${Math.round(v).toLocaleString('en-IN')}`;
const fmt = (v: number | null, unit: string) =>
  v === null || v === undefined ? '—' : unit === '₹' ? inr(v) : unit === '%' ? `${v}%` : unit === 'days' ? `${v} d` : v.toLocaleString('en-IN');
const cell = (v: string | number | null | undefined, type?: Column['type']) =>
  v === null || v === undefined || v === '' ? '—'
    : type === 'money' ? `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
      : type === 'date' ? new Date(`${String(v).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
        : typeof v === 'number' ? v.toLocaleString('en-IN') : String(v);

const save = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const xCell = (v: string | number | null, type?: Column['type']): Cell =>
  v === null || v === undefined ? '' : type === 'money' ? { v: Number(v), s: 'money' } : typeof v === 'number' ? { v, s: Number.isInteger(v) ? 'int' : 'dec' } : String(v);
const tableSheet = (name: string, columns: Column[], rows: Record<string, string | number | null>[], about: string): Sheet => ({
  name: name.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '),
  rows: [[{ v: name, s: 'title' }], [{ v: about, s: 'note' }], [], columns.map((c) => ({ v: c.label, s: 'header' as const })), ...rows.map((r) => columns.map((c) => xCell(r[c.key] ?? null, c.type)))],
  widths: columns.map((c) => Math.max(14, c.label.length + 4)),
  freezeRows: 4,
  filter: rows.length ? { header: 3, last: 3 + rows.length, cols: columns.length } : undefined,
});

// ------------------------------------------------------------------ page

export default function ReportsPage() {
  const { push } = useToast();
  const meta = useQuery<Meta>({ queryKey: ['bi', 'meta'], queryFn: () => http.get('/bi/boards') });
  const [board, setBoard] = useState('');
  const [months, setMonths] = useState('6');
  const [department, setDepartment] = useState('');
  const [branch, setBranch] = useState('');
  const [drill, setDrill] = useState<{ metric: string; extra?: Record<string, string> } | null>(null);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [feedOpen, setFeedOpen] = useState(false);
  const active = board || meta.data?.boards[0]?.key || '';
  const params = useMemo(() => {
    const p = new URLSearchParams({ months });
    if (department) p.set('department', department);
    if (branch) p.set('branch', branch);
    return p.toString();
  }, [months, department, branch]);

  const data = useQuery<Board>({
    queryKey: ['bi', 'board', active, params],
    queryFn: () => http.get(`/bi/boards/${active}?${params}`),
    enabled: !!active,
    refetchInterval: active === 'workforce' ? 60_000 : false,
  });

  const exportBoard = () => {
    const b = data.data;
    if (!b) return;
    const dept = meta.data?.filters.departments.find((d) => String(d.id) === department)?.name;
    const br = meta.data?.filters.branches.find((d) => String(d.id) === branch)?.name;
    const scope = `${b.period.from} to ${b.period.to}${dept ? ` · ${dept}` : ''}${br ? ` · ${br}` : ''} · ${b.people} people in scope`;
    const kpiRows: Cell[][] = b.kpis.map((k) => [k.label, k.value === null ? '' : k.unit === '₹' ? { v: k.value, s: 'money' } : { v: k.value, s: Number.isInteger(k.value) ? 'int' : 'dec' },
      k.unit === '₹' ? 'INR' : k.unit, k.prev ?? '', k.delta === null ? '' : `${k.delta > 0 ? '+' : ''}${k.delta}%`, k.target ?? '', k.status ? k.status.toUpperCase() : '']);
    const sheets: Sheet[] = [{
      name: 'KPIs',
      rows: [[{ v: `${b.title} — KPIs`, s: 'title' }], [{ v: scope, s: 'note' }], [], ['KPI', 'Value', 'Unit', 'Previous period', 'Change', 'Target', 'Status'].map((v) => ({ v, s: 'header' as const })), ...kpiRows],
      widths: [32, 16, 8, 16, 10, 12, 10], freezeRows: 4,
    }];
    for (const c of b.charts) {
      const cols: Column[] = [{ key: 'label', label: 'Item' }, ...c.series.map((s, i) => ({ key: `s${i}`, label: s.label, type: 'number' as const }))];
      const rows = c.labels.map((l, i) => Object.fromEntries([['label', l], ...c.series.map((s, j) => [`s${j}`, s.data[i] ?? null])]));
      sheets.push(tableSheet(c.title, cols, rows, scope));
    }
    for (const t of b.tables) sheets.push(tableSheet(t.title, t.columns, t.rows, scope));
    save(buildXlsx(sheets, { title: `${b.title} report`, author: 'HRMS' }), `${b.board}-report-${b.period.to}.xlsx`);
    push('Excel report downloaded');
  };

  if (meta.isLoading) return <Card><SkeletonRows rows={6} cols={3} /></Card>;
  if (meta.error || !meta.data) return <Card>{errorMessage(meta.error, 'Could not load Reports & BI')}</Card>;
  const info = meta.data.boards.find((b) => b.key === active);

  return (
    <div className="bi-page">
      <PageHeader
        title="Reports & BI"
        subtitle={info?.description ?? 'Company dashboards, KPI scorecards and drill-through reports.'}
        actions={
          <>
            {meta.data.canManage ? (
              <>
                <Button variant="ghost" icon={<Target size={14} />} onClick={() => setTargetsOpen(true)}>KPI targets</Button>
                <Button variant="ghost" icon={<Database size={14} />} onClick={() => setFeedOpen(true)}>Power BI / Excel feed</Button>
              </>
            ) : null}
            <Button variant="ghost" icon={<Printer size={14} />} onClick={() => window.print()}>Print / PDF</Button>
            <Button icon={<FileSpreadsheet size={14} />} disabled={!data.data} onClick={exportBoard}>Export Excel</Button>
          </>
        }
      />

      <div className="bi-tabs no-print" role="tablist" aria-label="Boards">
        {meta.data.boards.map((b) => (
          <button key={b.key} type="button" role="tab" aria-selected={b.key === active} className={b.key === active ? 'on' : ''} onClick={() => setBoard(b.key)}>
            {b.title}
          </button>
        ))}
      </div>

      <Card className="bi-toolbar no-print">
        {active !== 'workforce' ? (
          <div className="bi-pills" role="group" aria-label="Period">
            {[['1', 'This month'], ['3', '3 months'], ['6', '6 months'], ['12', '12 months']].map(([v, l]) => (
              <button key={v} type="button" className={months === v ? 'on' : ''} onClick={() => setMonths(v)}>{l}</button>
            ))}
          </div>
        ) : (
          <span className="bi-live"><i /> Live · refreshes every minute</span>
        )}
        <select value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Department">
          <option value="">All departments</option>
          {meta.data.filters.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select value={branch} onChange={(e) => setBranch(e.target.value)} aria-label="Branch">
          <option value="">All branches</option>
          {meta.data.filters.branches.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <span className="mut bi-scope">{data.data ? `${data.data.people} people in scope` : ''}</span>
        <Button variant="ghost" size="sm" icon={<RefreshCw size={13} />} onClick={() => void data.refetch()}>Refresh</Button>
      </Card>

      {data.isLoading ? (
        <Card><SkeletonRows rows={5} cols={4} /></Card>
      ) : data.error || !data.data ? (
        <Card>{errorMessage(data.error, 'Could not load this board')}</Card>
      ) : (
        <>
          <div className="bi-kpis">
            {data.data.kpis.map((k) => <KpiTile key={k.key} k={k} onDrill={k.drill ? () => setDrill({ metric: k.drill as string }) : undefined} />)}
          </div>
          <div className="bi-charts">
            {data.data.charts.map((c) => <BoardChart key={c.key} c={c} onDrill={c.drill ? () => setDrill({ metric: c.drill as string }) : undefined} onDepartment={c.drill === 'departmentPeople' ? (name) => setDrill({ metric: 'departmentPeople', extra: { departmentName: name } }) : undefined} />)}
          </div>
          {data.data.tables.map((t) => (
            <Card key={t.key} title={t.title} className="bi-table-card">
              <DataTable columns={t.columns} rows={t.rows}
                onRow={t.drill || t.key === 'deptPay' || t.key === 'costDept' ? (r) => setDrill({ metric: 'departmentPeople', extra: { departmentName: String(r.department ?? '') } }) : undefined} />
            </Card>
          ))}
          <p className="mut bi-foot">Generated {new Date(data.data.generatedAt).toLocaleString('en-IN')} · Click a figure, chart or row to see the records behind it.</p>
        </>
      )}

      {drill ? <DrillModal metric={drill.metric} extra={drill.extra} params={params} onClose={() => setDrill(null)} /> : null}
      {targetsOpen ? <TargetsModal meta={meta.data} onClose={() => setTargetsOpen(false)} /> : null}
      {feedOpen ? <FeedModal onClose={() => setFeedOpen(false)} /> : null}
    </div>
  );
}

// ------------------------------------------------------------------ pieces

function KpiTile({ k, onDrill }: { k: Kpi; onDrill?: () => void }) {
  const good = k.delta === null || k.delta === 0 ? null : (k.delta > 0) === (k.better === 'up');
  const Tag = onDrill ? 'button' : 'div';
  return (
    <Tag type={onDrill ? 'button' : undefined} className={`bi-kpi${onDrill ? ' click' : ''}${k.status ? ` rag-${k.status}` : ''}`} onClick={onDrill}
      title={onDrill ? 'Show the records behind this number' : undefined}>
      <span className="bi-kpi-label">{k.label}</span>
      <b className="bi-kpi-value">
        {k.value === null ? '—' : <CountUp value={k.value} format={(v) => fmt(k.unit === '%' || k.unit === 'days' ? Math.round(v * 10) / 10 : v, k.unit)} />}
      </b>
      <span className="bi-kpi-meta">
        {k.delta !== null ? (
          <span className={good === null ? '' : good ? 'up' : 'down'}>
            {k.delta >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />} {Math.abs(k.delta)}% vs previous
          </span>
        ) : k.note ? <span>{k.note}</span> : null}
        {k.target !== null ? <span className="bi-target">Target {fmt(k.target, k.unit)}</span> : null}
      </span>
    </Tag>
  );
}

function BoardChart({ c, onDrill, onDepartment }: { c: Chart; onDrill?: () => void; onDepartment?: (name: string) => void }) {
  const total = c.series[0]?.data.reduce<number>((s, v) => s + (v ?? 0), 0) ?? 0;
  const empty = !c.labels.length || c.series.every((s) => s.data.every((v) => !v)) ? 'No data for this period yet' : null;
  const rows = [['', ...c.series.map((s) => s.label)], ...c.labels.map((l, i) => [l, ...c.series.map((s) => s.data[i] ?? null)])];
  const money = /cost|pay|₹|expense/i.test(c.title + c.series.map((s) => s.label).join());
  const y = money ? (v: number) => inr(v) : undefined;
  return (
    <div className={c.type === 'doughnut' ? 'bi-chart small' : 'bi-chart'}>
      <ReportCard title={c.title} rows={rows} empty={empty} legend={c.series.length > 1 || c.type === 'doughnut'
        ? (c.type === 'doughnut' ? c.labels : c.series.map((s) => s.label)).map((label, i) => ({ label: String(label), color: PALETTE[i % PALETTE.length] })) : undefined}>
        {c.type === 'line' ? (
          <TrendChart labels={c.labels} series={c.series.map((s, i) => ({ label: s.label, data: s.data, color: PALETTE[i] }))} y={y} />
        ) : c.type === 'doughnut' ? (
          <DonutChart labels={c.labels} data={c.series[0]?.data.map((v) => v ?? 0) ?? []} format={y} center={<><b>{money ? inr(total) : total.toLocaleString('en-IN')}</b><small>total</small></>} />
        ) : (
          <BarsChart labels={c.labels} stacked={c.stacked} series={c.series.map((s, i) => ({ label: s.label, data: s.data.map((v) => v ?? 0), color: PALETTE[i] }))} y={y} />
        )}
      </ReportCard>
      {onDepartment && c.labels.length ? (
        <div className="bi-chips no-print">
          {c.labels.map((l) => <button key={l} type="button" onClick={() => onDepartment(l)}>{l}</button>)}
        </div>
      ) : onDrill && !empty ? (
        <button type="button" className="bi-drill-link no-print" onClick={onDrill}>View records →</button>
      ) : null}
    </div>
  );
}

function DataTable({ columns, rows, onRow }: { columns: Column[]; rows: Record<string, string | number | null>[]; onRow?: (r: Record<string, string | number | null>) => void }) {
  if (!rows.length) return <p className="mut">No records.</p>;
  return (
    <div className="bi-table-wrap">
      <table className="bi-table">
        <thead><tr>{columns.map((c) => <th key={c.key} className={c.type && c.type !== 'date' ? 'num' : ''}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={onRow ? 'click' : ''} onClick={onRow ? () => onRow(r) : undefined}>
              {columns.map((c) => <td key={c.key} className={c.type && c.type !== 'date' ? 'num' : ''}>{cell(r[c.key], c.type)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DrillModal({ metric, extra, params, onClose }: { metric: string; extra?: Record<string, string>; params: string; onClose: () => void }) {
  const qs = new URLSearchParams(params);
  Object.entries(extra ?? {}).forEach(([k, v]) => qs.set(k, v));
  const q = useQuery<Drill>({ queryKey: ['bi', 'drill', metric, qs.toString()], queryFn: () => http.get(`/bi/drill/${metric}?${qs.toString()}`) });
  const title = q.data ? `${q.data.title}${extra?.departmentName ? ` — ${extra.departmentName}` : ''}` : 'Records';
  return (
    <Modal open title={title} subtitle={q.data ? `${q.data.count} record${q.data.count === 1 ? '' : 's'}` : undefined} onClose={onClose}
      footer={q.data?.rows.length ? (
        <Button icon={<FileSpreadsheet size={14} />} onClick={() => q.data && save(buildXlsx([tableSheet(title, q.data.columns, q.data.rows, `Exported ${new Date().toLocaleString('en-IN')}`)]), `${metric}.xlsx`)}>
          Download Excel
        </Button>
      ) : undefined}>
      {q.isLoading ? <SkeletonRows rows={5} cols={4} /> : q.error || !q.data ? <p>{errorMessage(q.error, 'Could not load the records')}</p> : <DataTable columns={q.data.columns} rows={q.data.rows} />}
    </Modal>
  );
}

function TargetsModal({ meta, onClose }: { meta: Meta; onClose: () => void }) {
  const { push } = useToast();
  const qc = useQueryClient();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(meta.targetDefs.map((d) => [d.key, meta.targets[d.key] !== undefined ? String(meta.targets[d.key]) : ''])));
  const saveTargets = useMutation({
    mutationFn: () => http.put<{ message: string }>('/bi/targets', { targets: values }),
    onSuccess: (r) => { push(r.message); void qc.invalidateQueries({ queryKey: ['bi'] }); onClose(); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  return (
    <Modal open title="KPI targets" subtitle="Scorecard tiles turn green, amber (within 10 %) or red against these targets. Leave a field empty for no target." onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={saveTargets.isPending} onClick={() => saveTargets.mutate()}>Save targets</Button></>}>
      <div className="bi-targets">
        {meta.targetDefs.map((d) => (
          <label key={d.key}>
            <span>{d.label} <small className="mut">({d.better === 'up' ? 'higher is better' : 'lower is better'})</small></span>
            <input type="number" min={0} step="any" value={values[d.key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [d.key]: e.target.value }))} />
          </label>
        ))}
      </div>
    </Modal>
  );
}

function FeedModal({ onClose }: { onClose: () => void }) {
  const { push } = useToast();
  const qc = useQueryClient();
  const feed = useQuery<Feed>({ queryKey: ['bi', 'feed'], queryFn: () => http.get('/bi/feed') });
  const [token, setToken] = useState<string | null>(null);
  const rotate = useMutation({
    mutationFn: () => http.post<Feed>('/bi/feed'),
    onSuccess: (r) => { setToken(r.token ?? null); push(r.message ?? 'Feed key created'); void qc.invalidateQueries({ queryKey: ['bi', 'feed'] }); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  const revoke = useMutation({
    mutationFn: () => http.delete('/bi/feed'),
    onSuccess: () => { setToken(null); push('Feed switched off. Reports using the old key stop refreshing.'); void qc.invalidateQueries({ queryKey: ['bi', 'feed'] }); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  const copy = (text: string) => void navigator.clipboard?.writeText(text).then(() => push('Copied'));
  const f = feed.data;
  return (
    <Modal open title="Power BI / Excel data feed" subtitle="Live company data for Power BI, Excel (Get Data → From Web) or Google Sheets. Personal identifiers (PAN, Aadhaar, bank, phone, address) are never included." onClose={onClose}>
      {feed.isLoading || !f ? <SkeletonRows rows={4} cols={2} /> : (
        <div className="bi-feed">
          <div className="bi-feed-key">
            <KeyRound size={15} />
            <span>{f.enabled ? `Feed key active since ${f.createdAt ? new Date(f.createdAt).toLocaleDateString('en-IN') : '—'}` : 'The feed is off. Create a key to switch it on.'}</span>
            <Button size="sm" disabled={rotate.isPending} onClick={() => rotate.mutate()}>{f.enabled ? 'Replace key' : 'Create key'}</Button>
            {f.enabled ? <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} disabled={revoke.isPending} onClick={() => revoke.mutate()}>Switch off</Button> : null}
          </div>
          {token ? (
            <div className="bi-token">
              <p><b>Copy this key now.</b> It is not shown again; replacing it stops reports that use the old key.</p>
              <code>{token}</code>
              <Button size="sm" variant="ghost" icon={<Copy size={13} />} onClick={() => copy(token)}>Copy key</Button>
            </div>
          ) : null}
          <ol className="bi-steps">
            <li><b>Power BI Desktop:</b> Get data → Web → Advanced. URL: a dataset link below. Add a header <code>Authorization</code> = <code>Bearer YOUR_KEY</code>. Expand the <code>value</code> list into a table.</li>
            <li><b>Excel:</b> Data → From Web → paste the CSV link with <code>&key=YOUR_KEY</code> added at the end (keep the key inside your organisation).</li>
            <li>Refresh the report any time to pull the latest data. Plan limits and account status apply.</li>
          </ol>
          <table className="bi-table">
            <thead><tr><th>Dataset</th><th>Link</th><th /></tr></thead>
            <tbody>
              {f.datasets.map((d) => (
                <tr key={d.key}>
                  <td>{d.label}</td>
                  <td className="mono bi-url">{d.url}</td>
                  <td><Button size="sm" variant="ghost" icon={<Copy size={13} />} onClick={() => copy(d.url)}>Copy</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
