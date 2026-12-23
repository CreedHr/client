import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Copy, Download, FileArchive, KeyRound, RotateCcw, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';
import { useAuthStore } from '@/store/auth';

interface ExportRow { id: number; status: string; size: number; tables: number; rows: number; createdAt: string; expiresAt: string | null }
interface AccountInfo {
  state: string;
  stateLabel: string;
  reason: string | null;
  deletionDueAt: string | null;
  canCancelDeletion: boolean;
  graceDays: number;
  exports: ExportRow[];
  retention?: { auditDays: number; punchDays: number };
}
interface ApiKey { id: number; name: string; access: string; lastUsedAt: string | null; expiresAt: string | null; createdAt: string }

const day = (value: string | null) =>
  value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const size = (bytes: number) => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * Company owner: account state, full data export (DPDP portability) and closing the account
 * (scheduled deletion with a grace period that can be cancelled). GET /account/data.
 */
export function AccountData() {
  const { push } = useToast();
  const qc = useQueryClient();
  const companyName = useAuthStore((s) => s.user?.name ?? '');
  const refreshMe = useAuthStore((s) => s.refresh);
  const info = useQuery<{ data: AccountInfo }>({ queryKey: ['account-data'], queryFn: () => http.get('/account/data') });
  const [closing, setClosing] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');

  const reload = () => {
    void qc.invalidateQueries({ queryKey: ['account-data'] });
    void refreshMe?.();
  };
  const exportNow = useMutation({
    mutationFn: () => http.post<{ message: string }>('/account/export'),
    onSuccess: (r) => { push(r.message); reload(); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  const close = useMutation({
    mutationFn: () => http.post<{ message: string }>('/account/close', { confirm, password, reason: reason || undefined }),
    onSuccess: (r) => { push(r.message); setClosing(false); setPassword(''); setConfirm(''); reload(); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  const cancel = useMutation({
    mutationFn: () => http.post<{ message: string }>('/account/close/cancel'),
    onSuccess: (r) => { push(r.message); reload(); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  const download = async (row: ExportRow) => {
    try {
      await http.download(`/account/exports/${row.id}/download`, `data-export-${row.createdAt.slice(0, 10)}.zip`);
    } catch (e) {
      push(errorMessage(e), 'error');
    }
  };

  if (info.isLoading) {
    return <Card title="Account & data"><SkeletonRows rows={4} cols={2} /></Card>;
  }
  if (info.error || !info.data) {
    return <Card title="Account & data">{errorMessage(info.error, 'Could not load the account details')}</Card>;
  }
  const a = info.data.data;

  return (
    <Card title="Account & data">
      <p className="mut" style={{ marginTop: -4, fontSize: 12.5 }}>
        Download a copy of all your company data at any time, or close the account. Only the account owner sees this section.
      </p>

      <div className="acct-state">
        <span className={`acct-pill acct-${a.state}`}>{a.stateLabel}</span>
        {a.state === 'closing' ? (
          <span>All company data will be permanently deleted on <b>{day(a.deletionDueAt)}</b>. The account is read-only until then.</span>
        ) : a.state === 'archived' ? (
          <span>The account is archived and read-only{a.reason ? `: ${a.reason}` : ''}. Contact support to restore it.</span>
        ) : (
          <span>Your account is active.</span>
        )}
        {a.state === 'closing' && a.canCancelDeletion ? (
          <Button size="sm" icon={<RotateCcw size={14} />} disabled={cancel.isPending} onClick={() => cancel.mutate()}>
            Cancel deletion
          </Button>
        ) : null}
      </div>

      <h4 className="acct-h">Export your data</h4>
      <p className="mut">
        A zip file with one spreadsheet (CSV) per table: employees, attendance, leave, payroll, documents list, settings and everything else. Passwords and secret keys are left out. Each file can be downloaded for 7 days.
      </p>
      <Button icon={<FileArchive size={14} />} disabled={exportNow.isPending} onClick={() => exportNow.mutate()}>
        {exportNow.isPending ? 'Preparing export…' : 'Create data export'}
      </Button>
      {a.exports.length ? (
        <table className="sub-kv acct-exports">
          <thead>
            <tr><th>Created</th><th>Contents</th><th>Size</th><th>Available until</th><th /></tr>
          </thead>
          <tbody>
            {a.exports.map((row) => (
              <tr key={row.id}>
                <td>{day(row.createdAt)}</td>
                <td>{row.tables} tables · {row.rows.toLocaleString('en-IN')} records</td>
                <td>{size(row.size)}</td>
                <td>{row.status === 'ready' ? day(row.expiresAt) : 'Expired'}</td>
                <td>
                  {row.status === 'ready' ? (
                    <Button size="sm" variant="ghost" icon={<Download size={14} />} onClick={() => void download(row)}>Download</Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      <RetentionSection initial={a.retention ?? { auditDays: 0, punchDays: 0 }} readOnly={a.state !== 'active'} />
      <ApiKeysSection readOnly={a.state !== 'active'} />

      {a.state === 'active' ? (
        <div className="acct-danger">
          <h4 className="acct-h"><AlertTriangle size={15} /> Close this account</h4>
          <p className="mut">
            The account becomes read-only straight away and everyone except you is signed out. After {a.graceDays} days all employees, records,
            documents and settings are permanently deleted. You can cancel until then. Export your data first. Tax invoices for your subscription are kept as the law requires.
          </p>
          {closing ? (
            <div className="acct-close-form">
              <label>
                Type <b>{companyName}</b> to confirm
                <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
              </label>
              <label>
                Your password
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              </label>
              <label>
                Reason (optional)
                <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button
                  variant="danger"
                  disabled={close.isPending || !password || confirm.trim().toLowerCase() !== companyName.trim().toLowerCase()}
                  onClick={() => close.mutate()}
                >
                  {close.isPending ? 'Scheduling…' : 'Schedule deletion'}
                </Button>
                <Button variant="ghost" onClick={() => setClosing(false)}>Keep my account</Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" onClick={() => setClosing(true)}>Close account…</Button>
          )}
        </div>
      ) : null}
    </Card>
  );
}

/** Company data-retention policy (PUT /account/retention). 0 keeps data forever. */
function RetentionSection({ initial, readOnly }: { initial: { auditDays: number; punchDays: number }; readOnly: boolean }) {
  const { push } = useToast();
  const qc = useQueryClient();
  const [audit, setAudit] = useState(String(initial.auditDays || 0));
  const [punch, setPunch] = useState(String(initial.punchDays || 0));
  const save = useMutation({
    mutationFn: () => http.put<{ message: string }>('/account/retention', { auditDays: Number(audit) || 0, punchDays: Number(punch) || 0 }),
    onSuccess: (r) => { push(r.message); void qc.invalidateQueries({ queryKey: ['account-data'] }); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  return (
    <>
      <h4 className="acct-h">Data retention</h4>
      <p className="mut">How long old records are kept before they are deleted automatically every night. 0 = keep forever; otherwise at least 30 days.</p>
      <div className="acct-row">
        <label>
          Audit log (days)
          <input type="number" min={0} max={3650} value={audit} disabled={readOnly} onChange={(e) => setAudit(e.target.value)} />
        </label>
        <label>
          Raw attendance punches (days)
          <input type="number" min={0} max={3650} value={punch} disabled={readOnly} onChange={(e) => setPunch(e.target.value)} />
        </label>
        <Button variant="ghost" disabled={readOnly || save.isPending} onClick={() => save.mutate()}>Save policy</Button>
      </div>
    </>
  );
}

/** Company API keys (GET/POST/DELETE /account/api-keys); the key is shown once. */
function ApiKeysSection({ readOnly }: { readOnly: boolean }) {
  const { push } = useToast();
  const qc = useQueryClient();
  const keys = useQuery<{ data: ApiKey[] }>({ queryKey: ['api-keys'], queryFn: () => http.get('/account/api-keys') });
  const [name, setName] = useState('');
  const [access, setAccess] = useState<'read' | 'write'>('read');
  const [days, setDays] = useState('365');
  const [fresh, setFresh] = useState<string | null>(null);
  const reload = () => void qc.invalidateQueries({ queryKey: ['api-keys'] });
  const create = useMutation({
    mutationFn: () => http.post<{ message: string; data: { token: string } }>('/account/api-keys', { name, access, days: Number(days) || undefined }),
    onSuccess: (r) => { setFresh(r.data.token); setName(''); push(r.message); reload(); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  const revoke = useMutation({
    mutationFn: (id: number) => http.delete(`/account/api-keys/${id}`),
    onSuccess: () => { push('API key revoked'); reload(); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  return (
    <>
      <h4 className="acct-h"><KeyRound size={15} /> API keys</h4>
      <p className="mut">
        Let your own systems (ERP, BI tools, scripts) use the HRMS API as your company. Send the key as <code>Authorization: Bearer &lt;key&gt;</code>.
        Read-only keys cannot change anything; no key can manage the account itself.
      </p>
      {fresh ? (
        <div className="acct-key">
          <code>{fresh}</code>
          <Button size="sm" variant="ghost" icon={<Copy size={14} />} onClick={() => { void navigator.clipboard?.writeText(fresh); push('Key copied'); }}>Copy</Button>
          <small>Copy it now: it will not be shown again.</small>
        </div>
      ) : null}
      <div className="acct-row">
        <label>
          Name
          <input value={name} maxLength={60} placeholder="e.g. Tally sync" disabled={readOnly} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Access
          <select value={access} disabled={readOnly} onChange={(e) => setAccess(e.target.value as 'read' | 'write')}>
            <option value="read">Read only</option>
            <option value="write">Read & write</option>
          </select>
        </label>
        <label>
          Expires after (days)
          <input type="number" min={1} max={730} value={days} disabled={readOnly} onChange={(e) => setDays(e.target.value)} />
        </label>
        <Button disabled={readOnly || !name.trim() || create.isPending} onClick={() => create.mutate()}>Create key</Button>
      </div>
      {keys.data?.data.length ? (
        <table className="sub-kv acct-exports">
          <thead>
            <tr><th>Name</th><th>Access</th><th>Last used</th><th>Expires</th><th /></tr>
          </thead>
          <tbody>
            {keys.data.data.map((k) => (
              <tr key={k.id}>
                <td>{k.name}</td>
                <td>{k.access}</td>
                <td>{k.lastUsedAt ? day(k.lastUsedAt) : 'Never'}</td>
                <td>{k.expiresAt ? day(k.expiresAt) : 'Never'}</td>
                <td>
                  <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} disabled={revoke.isPending} onClick={() => revoke.mutate(k.id)}>Revoke</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </>
  );
}
