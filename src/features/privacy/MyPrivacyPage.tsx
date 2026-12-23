import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Send, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';
import { useAuthStore } from '@/store/auth';

export interface PrivacyMe {
  notice: { version: number; text: string; publishedAt: string | null; consents: { key: string; label: string }[]; requestDays: number } | null;
  accepted: boolean;
  acceptedAt: string | null;
  acceptedVersion: number | null;
  choices: Record<string, boolean>;
  requestTypes: { key: string; label: string }[];
}
interface RequestRow { id: string; type: string; details: string; raised: string; due: string; status: string; response: string | null }

const day = (v: string | null) => (v ? new Date(v.length <= 10 ? `${v}T00:00:00` : v.replace(' ', 'T')).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

/** The privacy notice with optional consents; used by the page and by the first-visit prompt. */
export function NoticeForm({ me, onDone }: { me: PrivacyMe; onDone?: () => void }) {
  const { push } = useToast();
  const qc = useQueryClient();
  const [choices, setChoices] = useState<Record<string, boolean>>(me.choices ?? {});
  useEffect(() => setChoices(me.choices ?? {}), [me.choices]);
  const save = useMutation({
    mutationFn: () => http.post<{ message: string }>('/privacy/accept', { choices }),
    onSuccess: (r) => { push(r.message); void qc.invalidateQueries({ queryKey: ['privacy', 'me'] }); onDone?.(); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  if (!me.notice) return <p className="mut">Your company has not published a privacy notice yet.</p>;
  return (
    <div className="pv-notice">
      <pre className="pv-text">{me.notice.text}</pre>
      {me.notice.consents.length ? (
        <div className="pv-choices">
          <b>Optional — you can change these any time:</b>
          {me.notice.consents.map((c) => (
            <label key={c.key}>
              <input type="checkbox" checked={!!choices[c.key]} onChange={(e) => setChoices((v) => ({ ...v, [c.key]: e.target.checked }))} />
              {c.label}
            </label>
          ))}
        </div>
      ) : null}
      <Button icon={<ShieldCheck size={14} />} disabled={save.isPending} onClick={() => save.mutate()}>
        {me.accepted ? 'Save my choices' : 'I have read this notice'}
      </Button>
    </div>
  );
}

export default function MyPrivacyPage() {
  const { push } = useToast();
  const qc = useQueryClient();
  const isSuper = useAuthStore((s) => s.user?.role === 'Super Admin');
  const me = useQuery<PrivacyMe>({ queryKey: ['privacy', 'me'], queryFn: () => http.get('/privacy/me'), enabled: !isSuper });
  const reqs = useQuery<{ items: RequestRow[] }>({ queryKey: ['privacy', 'my-requests'], queryFn: () => http.get('/modules/privacyRequests', { pageSize: 50 }), enabled: !isSuper });
  const [raise, setRaise] = useState(false);
  const [type, setType] = useState('access');
  const [details, setDetails] = useState('');
  const create = useMutation({
    mutationFn: () => http.post('/modules/privacyRequests', { type, details }),
    onSuccess: () => { push('Request sent to HR'); setRaise(false); setDetails(''); void qc.invalidateQueries({ queryKey: ['privacy', 'my-requests'] }); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  const [downloading, setDownloading] = useState(false);
  const download = async () => {
    setDownloading(true);
    try {
      await http.download('/privacy/my-data', `my-data-${new Date().toISOString().slice(0, 10)}.zip`);
    } catch (e) {
      push(errorMessage(e), 'error');
    } finally {
      setDownloading(false);
    }
  };

  if (isSuper) return <Card>Privacy settings belong to company accounts.</Card>;
  if (me.isLoading) return <Card><SkeletonRows rows={5} cols={2} /></Card>;
  if (me.error || !me.data) return <Card>{errorMessage(me.error, 'Could not load your privacy settings')}</Card>;
  const m = me.data;

  return (
    <div>
      <PageHeader title="My privacy" subtitle="What the company holds about you, your choices, and your rights under the Digital Personal Data Protection Act, 2023." />
      <div className="pv-grid">
        <Card title="Privacy notice" action={m.notice ? <span className={`mig-pill ${m.accepted ? 's-done' : 's-committed'}`}>{m.accepted ? `Acknowledged ${day(m.acceptedAt)}` : 'Please read'}</span> : null}>
          <NoticeForm me={m} />
        </Card>
        <div className="pv-side">
          <Card title="Your data">
            <p className="mut">Download everything held about you: profile, attendance, leave, payslips, documents list, assets, claims and sign-ins.</p>
            <Button icon={<Download size={14} />} disabled={downloading} onClick={() => void download()}>{downloading ? 'Preparing…' : 'Download my data'}</Button>
          </Card>
          <Card title="Your requests" action={<Button size="sm" icon={<Send size={13} />} onClick={() => setRaise(true)}>New request</Button>}>
            <p className="mut">Ask HR to give access to, correct or erase your data, nominate someone, or raise a grievance. HR must reply by the due date{m.notice ? ` (${m.notice.requestDays} days)` : ''}.</p>
            {reqs.data?.items.length ? (
              <ul className="pv-reqs">
                {reqs.data.items.map((r) => (
                  <li key={r.id}>
                    <div><b>{r.type}</b> <span className={`mig-pill s-${r.status === 'Completed' ? 'done' : r.status === 'Rejected' ? 'rolled_back' : 'committed'}`}>{r.status}</span></div>
                    <small className="mut">Raised {day(r.raised)} · due {day(r.due)}</small>
                    <p>{r.details}</p>
                    {r.response ? <p className="pv-reply"><FileText size={12} /> {r.response}</p> : null}
                  </li>
                ))}
              </ul>
            ) : <p className="mut">No requests yet.</p>}
          </Card>
        </div>
      </div>
      {raise ? (
        <Modal open title="New privacy request" onClose={() => setRaise(false)}
          footer={<><Button variant="ghost" onClick={() => setRaise(false)}>Cancel</Button><Button disabled={create.isPending || !details.trim()} onClick={() => create.mutate()}>Send to HR</Button></>}>
          <div className="bi-targets">
            <label><span>Request</span>
              <select value={type} onChange={(e) => setType(e.target.value)}>
                {m.requestTypes.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </label>
            <label className="mig-wide"><span>Details</span><textarea rows={5} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="What should change, or what do you need?" /></label>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
