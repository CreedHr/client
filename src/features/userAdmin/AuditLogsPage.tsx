import { Fragment, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SkeletonRows } from '@/components/ui/states';
import { errorMessage, http } from '@/lib/http';

interface AuditRow {
  id: number;
  at: string;
  user: string | null;
  userId: number | null;
  event: string;
  module: string | null;
  recordId: string | null;
  description: string | null;
  changes: Record<string, unknown> | null;
  ip: string | null;
  userAgent: string | null;
}

interface AuditPage {
  items: AuditRow[];
  total: number;
  page: number;
  pageSize: number;
  events: string[];
  modules: string[];
}

const PAGE_SIZE = 25;
const label = (value: string) => value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const show = (value: unknown) => (value === null || value === undefined || value === '' ? '—' : String(value));

/** Company audit trail: sign-ins, user / role / configuration changes and every record change. */
export default function AuditLogsPage() {
  const [search, setSearch] = useState('');
  const [event, setEvent] = useState('');
  const [module, setModule] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);

  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (search.trim()) params.set('search', search.trim());
  if (event) params.set('event', event);
  if (module) params.set('module', module);
  if (dateFrom) params.set('dateFrom', dateFrom);
  if (dateTo) params.set('dateTo', dateTo);
  const query = useQuery<AuditPage>({
    queryKey: ['audit-logs', params.toString()],
    queryFn: () => http.get(`/audit-logs?${params.toString()}`),
    placeholderData: (previous) => previous,
  });
  const data = query.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const reset = (fn: () => void) => {
    fn();
    setPage(1);
  };

  return (
    <div>
      <PageHeader title="Audit Logs" subtitle="Who did what and when — sign-ins, user and role changes, configuration and record changes." />
      <Card raw>
        <div className="toolbar">
          <div className="input-wrap">
            <Search />
            <input value={search} onChange={(e) => reset(() => setSearch(e.target.value))} placeholder="Search description, user or IP…" aria-label="Search audit logs" />
          </div>
          <select value={event} onChange={(e) => reset(() => setEvent(e.target.value))} aria-label="Filter by event">
            <option value="">All events</option>
            {(data?.events ?? []).map((item) => (
              <option key={item} value={item}>
                {label(item)}
              </option>
            ))}
          </select>
          <select value={module} onChange={(e) => reset(() => setModule(e.target.value))} aria-label="Filter by module">
            <option value="">All modules</option>
            {(data?.modules ?? []).map((item) => (
              <option key={item} value={item}>
                {label(item)}
              </option>
            ))}
          </select>
          <label className="mut" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            From
            <input type="date" value={dateFrom} onChange={(e) => reset(() => setDateFrom(e.target.value))} aria-label="From date" />
          </label>
          <label className="mut" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            to
            <input type="date" value={dateTo} onChange={(e) => reset(() => setDateTo(e.target.value))} aria-label="To date" />
          </label>
        </div>

        {query.isLoading ? <SkeletonRows rows={8} cols={6} /> : null}
        {query.error ? <p className="mut" style={{ padding: 16 }}>{errorMessage(query.error)}</p> : null}
        {data ? (
          data.items.length ? (
            <div className="tw">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>User</th>
                    <th>Event</th>
                    <th>Module</th>
                    <th>Description</th>
                    <th>IP</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => (
                    <Fragment key={row.id}>
                      <tr onClick={() => setOpen(open === row.id ? null : row.id)} style={{ cursor: row.changes ? 'pointer' : undefined }}>
                        <td className="mut" style={{ whiteSpace: 'nowrap' }}>{row.at.slice(0, 16)}</td>
                        <td>{show(row.user)}</td>
                        <td className="mono">{label(row.event)}</td>
                        <td>{row.module ? label(row.module) : '—'}</td>
                        <td style={{ maxWidth: 420 }}>
                          {show(row.description)}
                          {row.changes ? <span className="mut"> · {Object.keys(row.changes).length} change(s)</span> : null}
                        </td>
                        <td className="mut mono">{show(row.ip)}</td>
                      </tr>
                      {open === row.id && row.changes ? (
                        <tr>
                          <td colSpan={6} style={{ background: 'var(--soft, transparent)' }}>
                            <dl className="kv">
                              {Object.entries(row.changes).map(([key, value]) => (
                                <div key={key} style={{ display: 'contents' }}>
                                  <dt>{key}</dt>
                                  <dd>{Array.isArray(value) ? `${show(value[0])} → ${show(value[1])}` : show(value)}</dd>
                                </div>
                              ))}
                            </dl>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mut" style={{ padding: 16 }}>No audit entries match these filters.</p>
          )
        ) : null}

        {data && data.total > PAGE_SIZE ? (
          <div className="toolbar" style={{ justifyContent: 'flex-end' }}>
            <span className="mut" style={{ fontSize: 12.5 }}>
              Page {page} of {pages} · {data.total} entries
            </span>
            <Button variant="ghost" size="sm" icon={<ChevronLeft size={13} />} disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <Button variant="ghost" size="sm" icon={<ChevronRight size={13} />} disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
