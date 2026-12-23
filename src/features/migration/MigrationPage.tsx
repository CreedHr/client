import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Download, FileUp, RefreshCw, RotateCcw, ShieldCheck, Upload, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';

// ------------------------------------------------------------------ types (GET /migration, /implementation)

interface Column { key: string; label: string; required: boolean; type: string; hint: string | null }
interface Dataset { key: string; label: string; help: string; imported: number; columns: Column[] }
interface BatchRow { id: number; dataset: string; datasetLabel: string; file_name: string; status: string; total: number; valid: number; invalid: number; created_count: number; created_by_name: string; created_at: string }
interface Result { row: number; ok: boolean; errors: string[]; warnings?: string[]; id?: number; data: Record<string, string> }
interface Reconciliation { checks: { label: string; file: number; system: number }[]; groups: { by: string; rows: { group: string; file: number; system: number }[] } | null; matched: boolean; at: string }
interface Batch {
  id: number; dataset: string; datasetLabel: string; fileName: string; status: string; total: number; valid: number; invalid: number; created: number;
  columns: { key: string; label: string }[]; ignored: string[]; results: Result[]; reconciliation: Reconciliation | null;
  createdBy: string; createdAt: string; committedAt: string | null; committedBy: string | null; rolledBackAt: string | null; rolledBackBy: string | null;
  signedOffAt: string | null; signedOffBy: string | null; signOffNote: string | null;
}
interface Stage {
  key: string; label: string; help: string; needsSignOff: boolean; status: 'not_started' | 'in_progress' | 'done'; owner: string | null; dueDate: string | null; note: string | null;
  signedOffAt: string | null; signedOffBy: string | null; signOffNote: string | null;
}
interface Plan {
  stages: Stage[];
  readiness: { stagesDone: number; stages: number; setup: { done: number; total: number }; batches: { committed: number; signedOff: number; awaitingSignOff: number; withErrors: number }; employees: number };
}

const STATUS_LABEL: Record<string, string> = { validated: 'Validated', committed: 'Committed', signed_off: 'Signed off', rolled_back: 'Rolled back' };
const when = (v: string | null) => (v ? new Date(v.replace(' ', 'T')).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

export default function MigrationPage() {
  const [tab, setTab] = useState<'data' | 'plan'>('data');
  return (
    <div className="mig-page">
      <PageHeader title="Implementation & import" subtitle="Move your data in from the old system, check it, and take the company live step by step." />
      <div className="bi-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'data'} className={tab === 'data' ? 'on' : ''} onClick={() => setTab('data')}>Data migration</button>
        <button type="button" role="tab" aria-selected={tab === 'plan'} className={tab === 'plan' ? 'on' : ''} onClick={() => setTab('plan')}>Implementation plan</button>
      </div>
      {tab === 'data' ? <DataTab /> : <PlanTab />}
    </div>
  );
}

// ------------------------------------------------------------------ data migration

function DataTab() {
  const { push } = useToast();
  const qc = useQueryClient();
  const q = useQuery<{ datasets: Dataset[]; batches: BatchRow[]; maxRows: number }>({ queryKey: ['migration'], queryFn: () => http.get('/migration') });
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string>('');

  const send = async (file: File) => {
    setBusy(target);
    try {
      const form = new FormData();
      form.append('file', file);
      const r = await http.upload<{ message: string; batch: Batch }>(`/migration/${target}`, form);
      push(r.message, r.batch.invalid ? 'error' : undefined);
      void qc.invalidateQueries({ queryKey: ['migration'] });
      setOpen(r.batch.id);
    } catch (e) {
      push(errorMessage(e), 'error');
    } finally {
      setBusy(null);
      if (input.current) input.current.value = '';
    }
  };

  if (q.isLoading) return <Card><SkeletonRows rows={6} cols={3} /></Card>;
  if (q.error || !q.data) return <Card>{errorMessage(q.error, 'Could not load data migration')}</Card>;

  return (
    <>
      <Card className="mig-howto">
        <ol>
          <li><b>Download a template</b> for each dataset, in the order shown (masters first, then employees, then balances and history).</li>
          <li><b>Fill it in Excel</b> and save as <i>CSV UTF-8</i>. Columns marked * are required; people are referenced by Employee ID.</li>
          <li><b>Upload.</b> Every row is checked with the same rules as the forms. Nothing is saved yet.</li>
          <li><b>Fix errors</b>: download the error rows, correct them, and upload that file again.</li>
          <li><b>Commit</b>, compare the <b>reconciliation</b> with your old system, then <b>sign off</b>. A wrong batch can be rolled back.</li>
        </ol>
      </Card>
      <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && void send(e.target.files[0])} />
      <div className="mig-datasets">
        {q.data.datasets.map((d, i) => (
          <Card key={d.key} className="mig-ds">
            <div className="mig-ds-head">
              <span className="mig-step">{i + 1}</span>
              <div>
                <h4>{d.label}</h4>
                <p className="mut">{d.help}</p>
              </div>
            </div>
            <p className="mut mig-cols">{d.columns.filter((c) => c.required).map((c) => c.label).join(', ')}{d.columns.length ? ` + ${d.columns.filter((c) => !c.required).length} optional columns` : ''}</p>
            <div className="mig-ds-actions">
              <Button size="sm" variant="ghost" icon={<Download size={13} />} onClick={() => void http.download(`/migration/templates/${d.key}`, `${d.key}-template.csv`).catch((e) => push(errorMessage(e), 'error'))}>Template</Button>
              <Button size="sm" icon={<Upload size={13} />} disabled={!!busy} onClick={() => { setTarget(d.key); input.current?.click(); }}>{busy === d.key ? 'Checking…' : 'Upload CSV'}</Button>
              {d.imported ? <span className="mig-count">{d.imported.toLocaleString('en-IN')} imported</span> : null}
            </div>
          </Card>
        ))}
      </div>

      <Card title="Batches" action={<Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} onClick={() => void q.refetch()}>Refresh</Button>}>
        {q.data.batches.length ? (
          <table className="bi-table">
            <thead><tr><th>#</th><th>Dataset</th><th>File</th><th className="num">Rows</th><th className="num">Errors</th><th className="num">Created</th><th>Status</th><th>Uploaded</th></tr></thead>
            <tbody>
              {q.data.batches.map((b) => (
                <tr key={b.id} className="click" onClick={() => setOpen(b.id)}>
                  <td>{b.id}</td><td>{b.datasetLabel}</td><td>{b.file_name}</td><td className="num">{b.total}</td>
                  <td className="num">{b.invalid ? <span className="mig-bad">{b.invalid}</span> : 0}</td><td className="num">{b.created_count}</td>
                  <td><span className={`mig-pill s-${b.status}`}>{STATUS_LABEL[b.status] ?? b.status}</span></td>
                  <td>{when(b.created_at)} · {b.created_by_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="mut">No uploads yet.</p>}
      </Card>
      {open ? <BatchModal id={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function BatchModal({ id, onClose }: { id: number; onClose: () => void }) {
  const { push } = useToast();
  const qc = useQueryClient();
  const q = useQuery<{ batch: Batch }>({ queryKey: ['migration', 'batch', id], queryFn: () => http.get(`/migration/batches/${id}`) });
  const [only, setOnly] = useState<'all' | 'errors' | 'warnings'>('all');
  const [emails, setEmails] = useState(false);
  const [note, setNote] = useState('');
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: Record<string, unknown> }) => http.post<{ message: string; batch: Batch }>(`/migration/batches/${id}/${path}`, body ?? {}),
    onSuccess: (r) => {
      push(r.message);
      qc.setQueryData(['migration', 'batch', id], { batch: r.batch });
      void qc.invalidateQueries({ queryKey: ['migration'], exact: true });
    },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  const b = q.data?.batch;
  const rows = (b?.results ?? []).filter((r) => only === 'all' || (only === 'errors' ? !r.ok : (r.warnings?.length ?? 0) > 0));
  const warnCount = (b?.results ?? []).filter((r) => (r.warnings?.length ?? 0) > 0).length;
  const showCols = (b?.columns ?? []).slice(0, 4);

  return (
    <Modal open title={b ? `${b.datasetLabel} — batch #${b.id}` : 'Batch'} subtitle={b ? `${b.fileName} · ${STATUS_LABEL[b.status] ?? b.status}` : undefined} onClose={onClose}>
      {q.isLoading || !b ? <SkeletonRows rows={5} cols={3} /> : (
        <div className="mig-batch">
          <div className="mig-stats">
            <span><b>{b.total}</b> rows</span>
            <span className="ok"><CheckCircle2 size={14} /> <b>{b.valid}</b> valid</span>
            <span className={b.invalid ? 'bad' : ''}><XCircle size={14} /> <b>{b.invalid}</b> with errors</span>
            {warnCount ? <span className="warn"><AlertTriangle size={14} /> <b>{warnCount}</b> with warnings</span> : null}
            {b.created ? <span><b>{b.created}</b> created</span> : null}
          </div>
          {b.ignored.length ? <p className="mut">Columns ignored (no matching field): {b.ignored.join(', ')}</p> : null}

          {b.status === 'validated' ? (
            <div className="mig-actions">
              {b.invalid ? (
                <Button size="sm" variant="ghost" icon={<Download size={13} />} onClick={() => void http.download(`/migration/batches/${b.id}/errors.csv`, `batch-${b.id}-errors.csv`)}>Download error rows</Button>
              ) : null}
              {b.dataset === 'employees' ? (
                <label className="mig-check"><input type="checkbox" checked={emails} onChange={(e) => setEmails(e.target.checked)} /> Send welcome emails</label>
              ) : null}
              {b.invalid && b.valid ? (
                <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ path: 'commit', body: { validOnly: true, sendEmails: emails } })}>Commit {b.valid} valid rows only</Button>
              ) : null}
              <Button size="sm" icon={<FileUp size={13} />} disabled={act.isPending || b.invalid > 0} onClick={() => act.mutate({ path: 'commit', body: { sendEmails: emails } })}>
                {act.isPending ? 'Saving…' : `Commit all ${b.total} rows`}
              </Button>
            </div>
          ) : null}

          {b.reconciliation ? (
            <div className={`mig-recon ${b.reconciliation.matched ? 'ok' : 'bad'}`}>
              <h4>{b.reconciliation.matched ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />} Reconciliation: {b.reconciliation.matched ? 'file and system match' : 'differences found'}</h4>
              <table className="bi-table">
                <thead><tr><th>Check</th><th className="num">In file</th><th className="num">In system</th></tr></thead>
                <tbody>
                  {b.reconciliation.checks.map((c) => <tr key={c.label} className={c.file !== c.system ? 'mig-diff' : ''}><td>{c.label}</td><td className="num">{c.file.toLocaleString('en-IN')}</td><td className="num">{c.system.toLocaleString('en-IN')}</td></tr>)}
                  {b.reconciliation.groups?.rows.map((g) => <tr key={g.group} className={g.file !== g.system ? 'mig-diff' : ''}><td>{b.reconciliation?.groups?.by}: {g.group}</td><td className="num">{g.file}</td><td className="num">{g.system}</td></tr>)}
                </tbody>
              </table>
              <div className="mig-actions">
                {b.status !== 'rolled_back' ? <Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} disabled={act.isPending} onClick={() => act.mutate({ path: 'reconcile' })}>Re-check</Button> : null}
              </div>
            </div>
          ) : null}

          {b.status === 'committed' ? (
            <div className="mig-actions">
              <input className="mig-note" placeholder={b.reconciliation?.matched ? 'Sign-off note (optional)' : 'Explain the differences (required)'} value={note} onChange={(e) => setNote(e.target.value)} />
              <Button size="sm" icon={<ShieldCheck size={13} />} disabled={act.isPending} onClick={() => act.mutate({ path: 'signoff', body: { note } })}>Sign off</Button>
              <Button size="sm" variant="danger" icon={<RotateCcw size={13} />} disabled={act.isPending}
                onClick={() => window.confirm(`Remove the ${b.created} records this batch created?`) && act.mutate({ path: 'rollback' })}>Roll back</Button>
            </div>
          ) : null}
          {b.status === 'signed_off' ? (
            <div className="mig-signed">
              <ShieldCheck size={15} /> Signed off by {b.signedOffBy} on {when(b.signedOffAt)}{b.signOffNote ? ` — “${b.signOffNote}”` : ''}
              <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ path: 'signoff', body: { remove: true } })}>Remove sign-off</Button>
            </div>
          ) : null}
          {b.status === 'rolled_back' ? <p className="mig-bad">Rolled back by {b.rolledBackBy} on {when(b.rolledBackAt)}.</p> : null}

          <div className="bi-pills" role="group" aria-label="Rows">
            {(['all', 'errors', 'warnings'] as const).map((k) => <button key={k} type="button" className={only === k ? 'on' : ''} onClick={() => setOnly(k)}>{k === 'all' ? 'All rows' : k === 'errors' ? 'Errors' : 'Warnings'}</button>)}
          </div>
          <div className="bi-table-wrap">
            <table className="bi-table">
              <thead><tr><th>Line</th>{showCols.map((c) => <th key={c.key}>{c.label}</th>)}<th>Result</th></tr></thead>
              <tbody>
                {rows.slice(0, 500).map((r) => (
                  <tr key={r.row}>
                    <td>{r.row}</td>
                    {showCols.map((c) => <td key={c.key}>{r.data[c.key] ?? ''}</td>)}
                    <td>
                      {r.ok ? <span className="mig-ok">✓ {r.id ? 'Created' : 'OK'}</span> : <span className="mig-bad">{r.errors.join(' · ')}</span>}
                      {r.warnings?.length ? <div className="mig-warn">{r.warnings.join(' · ')}</div> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 500 ? <p className="mut">Showing the first 500 rows. Download the error rows for the full list.</p> : null}
          </div>
          <p className="mut">Uploaded {when(b.createdAt)} by {b.createdBy}{b.committedAt ? ` · committed ${when(b.committedAt)} by ${b.committedBy}` : ''}</p>
        </div>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ implementation plan

function PlanTab() {
  const { push } = useToast();
  const qc = useQueryClient();
  const q = useQuery<Plan>({ queryKey: ['implementation'], queryFn: () => http.get('/implementation') });
  const [edit, setEdit] = useState<Stage | null>(null);
  const sign = useMutation({
    mutationFn: ({ stage, remove, note }: { stage: string; remove?: boolean; note?: string }) => http.post<{ message: string }>(`/implementation/${stage}/signoff`, { remove, note }),
    onSuccess: (r) => { push(r.message); void qc.invalidateQueries({ queryKey: ['implementation'] }); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  if (q.isLoading) return <Card><SkeletonRows rows={6} cols={3} /></Card>;
  if (q.error || !q.data) return <Card>{errorMessage(q.error, 'Could not load the implementation plan')}</Card>;
  const r = q.data.readiness;
  const pct = Math.round((r.stagesDone / r.stages) * 100);

  return (
    <>
      <div className="bi-kpis">
        <div className="bi-kpi"><span className="bi-kpi-label">Plan progress</span><b className="bi-kpi-value">{pct}%</b><span className="bi-kpi-meta">{r.stagesDone} of {r.stages} stages done</span></div>
        <div className="bi-kpi"><span className="bi-kpi-label">Company setup</span><b className="bi-kpi-value">{r.setup.done}/{r.setup.total}</b><span className="bi-kpi-meta">setup checklist steps</span></div>
        <div className="bi-kpi"><span className="bi-kpi-label">Migration batches</span><b className="bi-kpi-value">{r.batches.committed}</b><span className="bi-kpi-meta">{r.batches.signedOff} signed off · {r.batches.awaitingSignOff} awaiting</span></div>
        <div className={`bi-kpi${r.batches.withErrors ? ' rag-amber' : ''}`}><span className="bi-kpi-label">Uploads with errors</span><b className="bi-kpi-value">{r.batches.withErrors}</b><span className="bi-kpi-meta">to fix and re-upload</span></div>
        <div className="bi-kpi"><span className="bi-kpi-label">Employees in system</span><b className="bi-kpi-value">{r.employees.toLocaleString('en-IN')}</b><span className="bi-kpi-meta">compare with your old headcount</span></div>
      </div>
      <Card>
        <ol className="mig-stages">
          {q.data.stages.map((s, i) => (
            <li key={s.key} className={`st-${s.status}`}>
              <span className="mig-dot">{s.status === 'done' ? '✓' : i + 1}</span>
              <div className="mig-stage-body">
                <div className="mig-stage-top">
                  <b>{s.label}</b>
                  <span className={`mig-pill s-${s.status}`}>{s.status === 'done' ? 'Done' : s.status === 'in_progress' ? 'In progress' : 'Not started'}</span>
                  {s.owner ? <span className="mut">Owner: {s.owner}</span> : null}
                  {s.dueDate ? <span className="mut">Due {new Date(`${s.dueDate}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span> : null}
                </div>
                <p className="mut">{s.help}</p>
                {s.note ? <p className="mig-stage-note">{s.note}</p> : null}
                {s.signedOffAt ? <p className="mig-signed"><ShieldCheck size={14} /> {s.key === 'golive' ? 'Go-live approved' : 'Signed off'} by {s.signedOffBy} on {when(s.signedOffAt)}{s.signOffNote ? ` — “${s.signOffNote}”` : ''}</p> : null}
              </div>
              <div className="mig-stage-actions">
                <Button size="sm" variant="ghost" onClick={() => setEdit(s)}>Update</Button>
                {s.needsSignOff && !s.signedOffAt ? (
                  <Button size="sm" disabled={sign.isPending || s.status !== 'done'} title={s.status !== 'done' ? 'Mark the stage done first' : undefined}
                    onClick={() => { const note = window.prompt(`${s.key === 'golive' ? 'Approve go-live' : `Sign off ${s.label}`} — note (optional):`) ?? undefined; if (note !== undefined) sign.mutate({ stage: s.key, note }); }}>
                    {s.key === 'golive' ? 'Approve go-live' : 'Sign off'}
                  </Button>
                ) : null}
                {s.signedOffAt ? <Button size="sm" variant="ghost" disabled={sign.isPending} onClick={() => sign.mutate({ stage: s.key, remove: true })}>Remove sign-off</Button> : null}
              </div>
            </li>
          ))}
        </ol>
      </Card>
      {edit ? <StageModal stage={edit} onClose={() => setEdit(null)} /> : null}
    </>
  );
}

function StageModal({ stage, onClose }: { stage: Stage; onClose: () => void }) {
  const { push } = useToast();
  const qc = useQueryClient();
  const [v, setV] = useState({ status: stage.status, owner: stage.owner ?? '', dueDate: stage.dueDate ?? '', note: stage.note ?? '' });
  const save = useMutation({
    mutationFn: () => http.put<{ message: string }>(`/implementation/${stage.key}`, { ...v, dueDate: v.dueDate || null }),
    onSuccess: (r) => { push(r.message); void qc.invalidateQueries({ queryKey: ['implementation'] }); onClose(); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  return (
    <Modal open title={stage.label} subtitle={stage.help} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={save.isPending} onClick={() => save.mutate()}>Save</Button></>}>
      <div className="bi-targets">
        <label><span>Status</span>
          <select value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as Stage['status'] })}>
            <option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="done">Done</option>
          </select>
        </label>
        <label><span>Owner</span><input value={v.owner} onChange={(e) => setV({ ...v, owner: e.target.value })} maxLength={120} /></label>
        <label><span>Due date</span><input type="date" value={v.dueDate} onChange={(e) => setV({ ...v, dueDate: e.target.value })} /></label>
        <label className="mig-wide"><span>Notes / issues</span><textarea rows={4} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} maxLength={1000} /></label>
      </div>
    </Modal>
  );
}
