import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Play, Plus, Save, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';

interface Notice { version: number; text: string; publishedAt: string | null; consents: { key: string; label: string }[]; requestDays: number }
interface Rule { key: string; label: string; what: string; action: string; help: string; minimum: number; enabled: boolean; months: number; lastRun: { affected: number; created_at: string; triggered_by: string } | null }
interface Check { key: string; label: string; issues: number; score: number }
interface Overview {
  notice: Notice;
  consents: { total: number; current: number; rows: { code: string; name: string; department: string | null; status: string; version: number | null; acceptedAt: string | null; choices: Record<string, boolean> | null }[] };
  retention: Rule[];
  preview: Record<string, number>;
  requests: { open: number; overdue: number };
  quality: { people: number; score: number | null; checks: Check[] };
  inventory: { category: string; data: string; classification: string; purpose: string; access: string; retention: string }[];
  runs: { rule: string; affected: number; action: string; triggered_by: string; created_at: string }[];
}

const when = (v: string | null) => (v ? new Date(v.replace(' ', 'T')).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

export default function PrivacyAdminPage() {
  const q = useQuery<Overview>({ queryKey: ['privacy', 'admin'], queryFn: () => http.get('/privacy/admin') });
  const [tab, setTab] = useState<'overview' | 'notice' | 'retention' | 'inventory'>('overview');
  return (
    <div>
      <PageHeader title="Privacy & data" subtitle="DPDP Act compliance and data governance: notice and consents, rights requests, retention, data quality and the record of processing." />
      <div className="bi-tabs" role="tablist">
        {([['overview', 'Overview'], ['notice', 'Notice & consents'], ['retention', 'Retention'], ['inventory', 'Data inventory']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {q.isLoading ? <Card><SkeletonRows rows={6} cols={3} /></Card> : q.error || !q.data ? <Card>{errorMessage(q.error, 'Could not load privacy settings')}</Card>
        : tab === 'overview' ? <OverviewTab o={q.data} />
          : tab === 'notice' ? <NoticeTab o={q.data} />
            : tab === 'retention' ? <RetentionTab o={q.data} />
              : <InventoryTab o={q.data} />}
    </div>
  );
}

function OverviewTab({ o }: { o: Overview }) {
  const [check, setCheck] = useState<Check | null>(null);
  const pct = o.consents.total ? Math.round((o.consents.current / o.consents.total) * 100) : 0;
  const rag = (v: number | null) => (v === null ? '' : v >= 90 ? 'rag-green' : v >= 70 ? 'rag-amber' : 'rag-red');
  return (
    <>
      <div className="bi-kpis">
        <div className={`bi-kpi ${rag(o.quality.score)}`}><span className="bi-kpi-label">Data quality score</span><b className="bi-kpi-value">{o.quality.score ?? '—'}{o.quality.score !== null ? '%' : ''}</b><span className="bi-kpi-meta">{o.quality.people} employee records checked</span></div>
        <div className={`bi-kpi ${o.notice.version ? rag(pct) : 'rag-red'}`}><span className="bi-kpi-label">Notice acknowledged</span><b className="bi-kpi-value">{o.notice.version ? `${pct}%` : 'Not published'}</b><span className="bi-kpi-meta">{o.consents.current} of {o.consents.total} people, version {o.notice.version || '—'}</span></div>
        <Link to="/privacy-requests" className={`bi-kpi click ${o.requests.overdue ? 'rag-red' : ''}`}><span className="bi-kpi-label">Open privacy requests</span><b className="bi-kpi-value">{o.requests.open}</b><span className="bi-kpi-meta">{o.requests.overdue} overdue · open the queue →</span></Link>
        <div className={`bi-kpi ${o.retention.some((r) => r.enabled) ? 'rag-green' : 'rag-amber'}`}><span className="bi-kpi-label">Retention rules on</span><b className="bi-kpi-value">{o.retention.filter((r) => r.enabled).length}/{o.retention.length}</b><span className="bi-kpi-meta">see the Retention tab</span></div>
      </div>
      <Card title="Employee master: data quality">
        <p className="mut">Missing or invalid statutory and bank details break payroll and filings. Click a line to see who needs fixing.</p>
        <table className="bi-table">
          <thead><tr><th>Check</th><th className="num">People with an issue</th><th className="num">Score</th></tr></thead>
          <tbody>
            {o.quality.checks.map((c) => (
              <tr key={c.key} className={c.issues ? 'click' : ''} onClick={c.issues ? () => setCheck(c) : undefined}>
                <td>{c.label}</td><td className={`num${c.issues ? ' mig-bad' : ''}`}>{c.issues}</td><td className="num">{c.score}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {check ? <QualityModal check={check} onClose={() => setCheck(null)} /> : null}
    </>
  );
}

function QualityModal({ check, onClose }: { check: Check; onClose: () => void }) {
  const q = useQuery<{ list: { rows: { code: string; name: string; department: string | null }[] } }>({ queryKey: ['privacy', 'quality', check.key], queryFn: () => http.get('/privacy/quality', { check: check.key }) });
  return (
    <Modal open title={check.label} subtitle={`${check.issues} people`} onClose={onClose}>
      {q.isLoading || !q.data ? <SkeletonRows rows={4} cols={3} /> : (
        <table className="bi-table">
          <thead><tr><th>Employee ID</th><th>Name</th><th>Department</th></tr></thead>
          <tbody>{q.data.list.rows.map((r, i) => <tr key={i}><td>{r.code ?? '—'}</td><td>{r.name}</td><td>{r.department ?? '—'}</td></tr>)}</tbody>
        </table>
      )}
    </Modal>
  );
}

function NoticeTab({ o }: { o: Overview }) {
  const { push } = useToast();
  const qc = useQueryClient();
  const [text, setText] = useState(o.notice.text);
  const [consents, setConsents] = useState(o.notice.consents);
  const [days, setDays] = useState(String(o.notice.requestDays));
  useEffect(() => { setText(o.notice.text); setConsents(o.notice.consents); setDays(String(o.notice.requestDays)); }, [o.notice]);
  const save = useMutation({
    mutationFn: () => http.put<{ message: string }>('/privacy/notice', { text, consents, requestDays: Number(days) }),
    onSuccess: (r) => { push(r.message); void qc.invalidateQueries({ queryKey: ['privacy'] }); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  return (
    <>
      <Card title={o.notice.version ? `Privacy notice — version ${o.notice.version}` : 'Privacy notice — not published yet'}
        action={<Button size="sm" icon={<Save size={13} />} disabled={save.isPending} onClick={() => save.mutate()}>{o.notice.version ? 'Publish changes' : 'Publish notice'}</Button>}>
        <p className="mut">Employees see this when they next open the app and must acknowledge it. Changing the text or the optional consents publishes a new version and asks everyone again. A template is filled in for you: adapt it with your legal adviser.</p>
        <textarea className="pv-editor" rows={14} value={text} onChange={(e) => setText(e.target.value)} />
        <h4 className="acct-h">Optional consents</h4>
        <div className="pv-consent-edit">
          {consents.map((c, i) => (
            <div key={i}>
              <input value={c.label} onChange={(e) => setConsents((all) => all.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => setConsents((all) => all.filter((_, j) => j !== i))}>Remove</Button>
            </div>
          ))}
          <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => setConsents((all) => [...all, { key: '', label: '' }])}>Add consent</Button>
        </div>
        <label className="pv-days">Reply to privacy requests within <input type="number" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} /> days</label>
      </Card>
      <Card title={`Acknowledgements (${o.consents.current} of ${o.consents.total})`}>
        <table className="bi-table">
          <thead><tr><th>Employee ID</th><th>Name</th><th>Department</th><th>Status</th><th>Acknowledged</th>{o.notice.consents.map((c) => <th key={c.key}>{c.label.slice(0, 28)}</th>)}</tr></thead>
          <tbody>
            {o.consents.rows.map((r, i) => (
              <tr key={i}>
                <td>{r.code ?? '—'}</td><td>{r.name}</td><td>{r.department ?? '—'}</td>
                <td><span className={`mig-pill s-${r.status === 'current' ? 'done' : r.status === 'outdated' ? 'committed' : 'not_started'}`}>{r.status === 'current' ? 'Current' : r.status === 'outdated' ? `Old version (${r.version})` : 'Pending'}</span></td>
                <td>{when(r.acceptedAt)}</td>
                {o.notice.consents.map((c) => <td key={c.key}>{r.choices ? (r.choices[c.key] ? 'Yes' : 'No') : '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

function RetentionTab({ o }: { o: Overview }) {
  const { push } = useToast();
  const qc = useQueryClient();
  const [rules, setRules] = useState(o.retention);
  useEffect(() => setRules(o.retention), [o.retention]);
  const save = useMutation({
    mutationFn: () => http.put<{ message: string }>('/privacy/retention', { rules: Object.fromEntries(rules.map((r) => [r.key, { enabled: r.enabled, months: r.months }])) }),
    onSuccess: (r) => { push(r.message); void qc.invalidateQueries({ queryKey: ['privacy'] }); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  const run = useMutation({
    mutationFn: (rule: string) => http.post<{ message: string }>(`/privacy/retention/${rule}/run`),
    onSuccess: (r) => { push(r.message); void qc.invalidateQueries({ queryKey: ['privacy'] }); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  const dirty = JSON.stringify(rules.map((r) => [r.enabled, r.months])) !== JSON.stringify(o.retention.map((r) => [r.enabled, r.months]));
  return (
    <>
      <Card title="Retention schedule" action={<Button size="sm" icon={<Save size={13} />} disabled={save.isPending || !dirty} onClick={() => save.mutate()}>Save schedule</Button>}>
        <p className="mut">Rules run every night once switched on. Records the law requires (payslips, PAN, UAN, bank details, tax and PF data) are never removed by these rules.</p>
        <div className="pv-rules">
          {rules.map((r, i) => (
            <div key={r.key} className="pv-rule">
              <label className="pv-switch"><input type="checkbox" checked={r.enabled} onChange={(e) => setRules((all) => all.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))} /> <b>{r.label}</b></label>
              <p>{r.what}</p>
              <p className="mut">{r.help}</p>
              <div className="pv-rule-row">
                <span>After</span>
                <input type="number" min={r.minimum} max={240} value={r.months} onChange={(e) => setRules((all) => all.map((x, j) => (j === i ? { ...x, months: Number(e.target.value) } : x)))} />
                <span>months (minimum {r.minimum})</span>
                <span className="pv-preview">{o.preview[r.key] ?? 0} records would be {r.action} now</span>
                <Button size="sm" variant="ghost" icon={<Play size={13} />} disabled={run.isPending || !r.enabled || dirty || !(o.preview[r.key] ?? 0)}
                  onClick={() => window.confirm(`${r.action === 'deleted' ? 'Permanently delete' : 'Anonymise'} ${o.preview[r.key]} records now? This cannot be undone.`) && run.mutate(r.key)}>Run now</Button>
              </div>
              {r.lastRun ? <small className="mut">Last run {when(r.lastRun.created_at)} by {r.lastRun.triggered_by}: {r.lastRun.affected} records</small> : null}
            </div>
          ))}
        </div>
      </Card>
      <Card title="Retention log">
        {o.runs.length ? (
          <table className="bi-table">
            <thead><tr><th>When</th><th>Rule</th><th className="num">Records</th><th>Action</th><th>By</th></tr></thead>
            <tbody>{o.runs.map((r, i) => <tr key={i}><td>{when(r.created_at)}</td><td>{o.retention.find((x) => x.key === r.rule)?.label ?? r.rule}</td><td className="num">{r.affected}</td><td>{r.action}</td><td>{r.triggered_by}</td></tr>)}</tbody>
          </table>
        ) : <p className="mut">No runs yet.</p>}
      </Card>
    </>
  );
}

function InventoryTab({ o }: { o: Overview }) {
  return (
    <Card title="Record of processing">
      <p className="mut">What personal data the company processes, why, who can see it and how long it is kept. Generated from your setup and retention schedule; useful for DPDP audits and for answering employees.</p>
      <div className="bi-table-wrap">
        <table className="bi-table">
          <thead><tr><th>Category</th><th>Data</th><th>Classification</th><th>Purpose / basis</th><th>Who can see it</th><th>Retention</th></tr></thead>
          <tbody>{o.inventory.map((r) => <tr key={r.category}><td><b>{r.category}</b></td><td>{r.data}</td><td>{r.classification}</td><td>{r.purpose}</td><td>{r.access}</td><td>{r.retention}</td></tr>)}</tbody>
        </table>
      </div>
    </Card>
  );
}
