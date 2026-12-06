import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LifeBuoy, ShieldOff } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http, HttpError } from '@/lib/http';

interface Grant {
  id: string;
  reason: string | null;
  grantedBy: string | null;
  grantedAt: string;
  expiresAt: string;
  revokedAt: string | null;
  revokedBy: string | null;
  sessions: number;
  lastUsedAt: string | null;
  status: 'Active' | 'Expired' | 'Revoked';
}

interface SupportData {
  active: { id: string; expiresAt: string } | null;
  maxDays: number;
  items: Grant[];
}

/**
 * The client decides whether platform support may enter this account. Without an active grant the
 * platform cannot see any employee data; with one, support works with sensitive data masked, no
 * downloads or exports, and every action appears in the audit log.
 */
export default function SupportAccessPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery<SupportData>({ queryKey: ['support-access'], queryFn: () => http.get('/support-access') });
  const [days, setDays] = useState('1');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['support-access'] });

  const grant = useMutation({
    mutationFn: () => http.post<{ message: string }>('/support-access', { days: Number(days), reason: reason.trim() }),
    onSuccess: (result) => {
      push(result.message);
      setReason('');
      setError(null);
      refresh();
    },
    onError: (err) => {
      setError(err instanceof HttpError && err.errors ? (Object.values(err.errors)[0]?.[0] ?? null) : null);
      push(errorMessage(err), 'error');
    },
  });
  const revoke = useMutation({
    mutationFn: (id: string) => http.delete(`/support-access/${id}`),
    onSuccess: () => {
      push('Support access revoked. Open support sessions have ended.');
      refresh();
    },
    onError: (err) => push(errorMessage(err), 'error'),
  });

  const data = query.data;
  const active = data?.active;

  return (
    <div>
      <PageHeader
        title="Support Access"
        subtitle="Platform support cannot see your employee data unless you allow it here — for a limited time, revocable at any time."
      />
      {query.isLoading ? <SkeletonRows rows={4} cols={3} /> : null}
      {query.error ? <p className="mut">{errorMessage(query.error)}</p> : null}
      {data ? (
        <>
          <Card
            title={active ? 'Support access is ON' : 'Support access is OFF'}
            action={
              active ? (
                <Button size="sm" variant="danger" icon={<ShieldOff size={13} />} disabled={revoke.isPending} onClick={() => revoke.mutate(active.id)}>
                  Revoke now
                </Button>
              ) : null
            }
          >
            {active ? (
              <p style={{ marginTop: 0 }}>
                Platform support may open a session in this account until <b>{active.expiresAt.slice(0, 16)}</b>. Sensitive numbers stay masked, medical data
                hidden, and files, exports, letters and password changes are blocked. Every support action is shown in the Audit Logs.
              </p>
            ) : (
              <p className="mut" style={{ marginTop: 0 }}>
                Nobody from the platform can open this account. Grant access only when you have asked support for help.
              </p>
            )}
            <div className="form-grid">
              <div className="field">
                <label htmlFor="support-days">Allow for</label>
                <select id="support-days" value={days} onChange={(event) => setDays(event.target.value)}>
                  {Array.from({ length: data.maxDays }, (_, i) => String(i + 1)).map((value) => (
                    <option key={value} value={value}>
                      {value} day{value === '1' ? '' : 's'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="support-reason">Reason / ticket *</label>
                <input
                  id="support-reason"
                  value={reason}
                  maxLength={255}
                  placeholder="Ticket #4521 — payroll run fails"
                  onChange={(event) => setReason(event.target.value)}
                />
                {error ? <span className="err">{error}</span> : null}
              </div>
            </div>
            <Button icon={<LifeBuoy size={14} />} disabled={grant.isPending || !reason.trim()} onClick={() => grant.mutate()}>
              {active ? 'Replace grant' : 'Grant support access'}
            </Button>
          </Card>
          <Card title="History" raw>
            {data.items.length ? (
              <div className="tw">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Granted</th>
                      <th>By</th>
                      <th>Reason</th>
                      <th>Until</th>
                      <th>Sessions</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((item) => (
                      <tr key={item.id}>
                        <td className="mut">{item.grantedAt}</td>
                        <td>{item.grantedBy ?? '—'}</td>
                        <td>{item.reason ?? '—'}</td>
                        <td>{item.revokedAt ? `Revoked ${item.revokedAt}${item.revokedBy ? ` by ${item.revokedBy}` : ''}` : item.expiresAt}</td>
                        <td className="mono">
                          {item.sessions}
                          {item.lastUsedAt ? <span className="mut"> · last {item.lastUsedAt}</span> : null}
                        </td>
                        <td>{item.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mut" style={{ padding: 16 }}>
                Support access has never been granted.
              </p>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
