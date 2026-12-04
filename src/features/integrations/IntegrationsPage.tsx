import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { CheckCircle2, KeyRound, Plug, RefreshCw, Save, Trash2, Webhook, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http, HttpError } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';
import { FieldControl, initialValues, isOn, isVisible, validate, type FormState } from '@/features/modules/FieldControl';
import { toFieldDef, type ServerField } from '@/services/meta';
import type { FieldDef } from '@/types';

interface ProviderField extends ServerField {
  secret?: boolean;
  default?: string;
}

interface CatalogProvider {
  slug: string;
  name: string;
  vendor: string | null;
  description: string;
  capabilities: string[];
  docs_url: string | null;
  fields: ProviderField[];
}

interface CatalogCategory {
  key: string;
  label: string;
  description: string;
  channel: string;
  allowed: boolean;
  providers: CatalogProvider[];
}

interface Connection {
  id: number;
  provider_slug: string;
  provider_name: string;
  category: string;
  channel: string | null;
  name: string;
  status: 'active' | 'inactive' | 'error';
  is_platform: boolean;
  usage_count: number;
  last_tested_at: string | null;
  last_test_status: string | null;
  last_error: string | null;
  values: Record<string, string | number | boolean | null>;
}

interface IntegrationsPayload {
  categories: CatalogCategory[];
  connections: Connection[];
  plan: { name: string | null; categories: string[]; max_integrations: number; used: number };
  stats: {
    notifications_sent: number;
    notifications_failed: number;
    notifications_skipped: number;
    retries_due: number;
    provider_calls_failed: number;
  };
}

interface AttemptLog {
  id: number;
  category: string | null;
  provider: string | null;
  channel: string | null;
  event: string | null;
  recipient: string | null;
  status: string;
  attempt: number;
  http_status: number | null;
  error: string | null;
  duration_ms: number | null;
  created_at: string;
}

interface NotificationLogRow {
  id: number;
  template: string | null;
  channel: string;
  recipient: string;
  subject: string | null;
  status: string;
  attempts: number;
  next_retry_at: string | null;
  error: string | null;
  created_at: string;
}

interface LogsPayload {
  attempts: AttemptLog[];
  notifications: NotificationLogRow[];
  webhooks: { id: number; event: string; status: string; http_status: number | null; error: string | null; created_at: string }[];
}

interface TemplateRow {
  key: string;
  channel: string;
  subject: string | null;
  body: string;
  is_override: boolean;
  is_active: boolean;
}

interface WebhookRow {
  id: number;
  name: string;
  url: string;
  events: string[];
  status: string;
  failure_count: number;
  last_called_at: string | null;
  has_secret: boolean;
}

interface PlanRow {
  id: number;
  name: string;
  price: number;
  categories: string[] | null;
  max_integrations: number;
  enable_chatgpt: string;
}

type TabKey = 'connections' | 'catalog' | 'logs' | 'templates' | 'webhooks' | 'plans';

type Push = ReturnType<typeof useToast>['push'];

const MASK = '••••••••';

const badgeClass = (status: string): string =>
  ['active', 'success', 'sent', 'ok'].includes(status) ? 'sg' : ['failed', 'error'].includes(status) ? 'sr' : 'sy';

const fmt = (value: string | null): string => (value ? new Date(value).toLocaleString() : '—');

/** Dynamic form field → FieldDef, keeping the "secret value stays unless replaced" hint. */
const providerFields = (provider: CatalogProvider, editing: boolean): FieldDef[] =>
  provider.fields.map((field) => {
    const def = toFieldDef({ ...field, required: Boolean(field.required) });
    if (field.secret && editing) {
      return { ...def, help: 'Leave blank to keep the saved value.' };
    }
    return def;
  });

export default function IntegrationsPage() {
  const { role } = usePermissions();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('connections');
  const [editor, setEditor] = useState<{ provider: CatalogProvider; connection: Connection | null } | null>(null);
  const [form, setForm] = useState<FormState>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [testTo, setTestTo] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const data = useQuery<IntegrationsPayload>({
    queryKey: ['integrations'],
    queryFn: () => http.get('/integrations'),
  });

  const logs = useQuery<LogsPayload>({
    queryKey: ['integrations', 'logs'],
    queryFn: () => http.get('/integrations/logs'),
    enabled: tab === 'logs',
  });

  const templates = useQuery<{ templates: TemplateRow[] }>({
    queryKey: ['integrations', 'templates'],
    queryFn: () => http.get('/integrations/templates'),
    enabled: tab === 'templates',
  });

  const webhooks = useQuery<{ endpoints: WebhookRow[]; events: string[] }>({
    queryKey: ['integrations', 'webhooks'],
    queryFn: () => http.get('/integrations/webhooks'),
    enabled: tab === 'webhooks',
  });

  const plans = useQuery<{ plans: PlanRow[]; categories: Record<string, { label: string }> }>({
    queryKey: ['integrations', 'plans'],
    queryFn: () => http.get('/integrations/plans'),
    enabled: tab === 'plans' && role === 'Super Admin',
  });

  const categoryOf = (slug: string): CatalogCategory | undefined =>
    data.data?.categories.find((category) => category.providers.some((provider) => provider.slug === slug));

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['integrations'] });
  };

  const openProvider = (provider: CatalogProvider, connection: Connection | null) => {
    const fields = providerFields(provider, Boolean(connection));
    const base = connection ? connection.values : Object.fromEntries(provider.fields.map((f) => [f.key, f.default ?? '']));
    setEditor({ provider, connection });
    const init = initialValues(fields, base as Record<string, unknown>);
    // show that a secret exists without revealing it; saving the mask keeps the stored value
    if (connection) {
      Object.keys(init).forEach((key) => {
        if (init[key] === '' && base[key] === MASK) init[key] = MASK;
      });
    }
    setForm(init);
    setErrors({});
    setTestTo('');
    setTestResult(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = useMutation({
    mutationFn: (status: 'active' | 'inactive') => {
      if (!editor) throw new Error('Choose a provider first');
      const fields = providerFields(editor.provider, Boolean(editor.connection));
      const found = validate(fields, form, Boolean(editor.connection));
      setErrors(found);
      if (Object.keys(found).length) throw new Error('Check the highlighted fields');
      const values: Record<string, string | boolean> = {};
      fields.forEach((field) => {
        if (!isVisible(field, form, Boolean(editor.connection))) return;
        const value = form[field.key] ?? '';
        values[field.key] = field.type === 'switch' ? isOn(value) : value;
      });
      const body = { provider_slug: editor.provider.slug, name: editor.connection?.name ?? editor.provider.name, status, values };
      return editor.connection
        ? http.put<{ message: string; connection: Connection }>(`/integrations/${editor.connection.id}`, body)
        : http.post<{ message: string; connection: Connection }>('/integrations', body);
    },
    onSuccess: (result) => {
      push(result.message);
      setEditor(null);
      refreshAll();
    },
    onError: (error) => {
      if (error instanceof HttpError && error.errors) {
        setErrors(Object.fromEntries(Object.entries(error.errors).map(([key, messages]) => [key, messages[0] ?? 'Invalid'])));
      }
      push(errorMessage(error), 'error');
    },
  });

  const test = useMutation({
    mutationFn: () => {
      if (!editor?.connection) throw new Error('Save the connection before testing it');
      return http.post<{ ok: boolean; message: string }>(`/integrations/${editor.connection.id}/test`, { to: testTo || undefined });
    },
    onSuccess: (result) => {
      setTestResult({ ok: result.ok, message: result.message });
      push(result.message, result.ok ? 'default' : 'error');
      refreshAll();
    },
    onError: (error) => {
      const message = errorMessage(error, 'Connection test failed');
      setTestResult({ ok: false, message });
      push(message, 'error');
    },
  });

  const toggle = useMutation({
    mutationFn: (connection: Connection) =>
      http.put<{ message: string }>(`/integrations/${connection.id}`, {
        status: connection.status === 'active' ? 'inactive' : 'active',
      }),
    onSuccess: (result) => {
      push(result.message);
      refreshAll();
    },
    onError: (error) => push(errorMessage(error), 'error'),
  });

  const remove = useMutation({
    mutationFn: (connection: Connection) => http.delete(`/integrations/${connection.id}`),
    onSuccess: () => {
      push('Integration disconnected');
      setEditor(null);
      refreshAll();
    },
    onError: (error) => push(errorMessage(error), 'error'),
  });

  const plan = data.data?.plan;
  const stats = data.data?.stats;

  return (
    <div>
      <PageHeader
        title="Integrations"
        subtitle="Connect your company's own SMS, WhatsApp, email, AI, payment, storage and identity providers. Credentials are encrypted at rest and never shown again."
        actions={
          <Button variant="ghost" icon={<RefreshCw size={14} />} onClick={() => refreshAll()} disabled={data.isFetching}>
            Reload
          </Button>
        }
      />

      <div className="tabs-bar" role="tablist" aria-label="Integration sections">
        {([
          ['connections', 'Connections'],
          ['catalog', 'Provider catalog'],
          ['logs', 'Logs & retries'],
          ['templates', 'Message templates'],
          ['webhooks', 'Webhooks'],
          ...(role === 'Super Admin' ? [['plans', 'Plan access'] as [TabKey, string]] : []),
        ] as [TabKey, string][]).map(([key, label]) => (
          <button key={key} type="button" className={tab === key ? 'on' : ''} onClick={() => setTab(key)} role="tab" aria-selected={tab === key}>
            {label}
          </button>
        ))}
      </div>

      {data.isLoading ? (
        <Card>
          <SkeletonRows rows={6} cols={3} />
        </Card>
      ) : data.error ? (
        <Card>{errorMessage(data.error, 'Could not load integrations')}</Card>
      ) : (
        <>
          {plan ? (
            <Card style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <b>{plan.name ? `${plan.name} plan` : 'Platform integrations'}</b>
                  <div className="mut" style={{ fontSize: 12.5 }}>
                    {plan.used} connected
                    {plan.max_integrations > 0 ? ` of ${plan.max_integrations}` : ' (unlimited)'} · allowed categories:{' '}
                    {plan.categories.length ? plan.categories.join(', ') : 'none — upgrade the plan'}
                  </div>
                </div>
                <div className="stats-strip" style={{ border: 0, margin: 0, gap: 22 }}>
                  <div>
                    <small>Sent (7d)</small>
                    <b>{stats?.notifications_sent ?? 0}</b>
                  </div>
                  <div>
                    <small>Failed (7d)</small>
                    <b>{stats?.notifications_failed ?? 0}</b>
                  </div>
                  <div>
                    <small>Skipped</small>
                    <b>{stats?.notifications_skipped ?? 0}</b>
                  </div>
                  <div style={{ borderRight: 0 }}>
                    <small>Retries due</small>
                    <b>{stats?.retries_due ?? 0}</b>
                  </div>
                </div>
              </div>
            </Card>
          ) : null}

          {editor ? (
            <Card
              title={`${editor.connection ? 'Edit' : 'Connect'} ${editor.provider.name}`}
              style={{ marginBottom: 16 }}
            >
              <p className="mut" style={{ marginTop: -4, fontSize: 12.5 }}>
                {editor.provider.description}
                {editor.provider.docs_url ? (
                  <>
                    {' '}
                    <a href={editor.provider.docs_url} target="_blank" rel="noreferrer">
                      Provider docs
                    </a>
                  </>
                ) : null}
              </p>
              <div className="form-grid">
                {providerFields(editor.provider, Boolean(editor.connection))
                  .filter((field) => isVisible(field, form, Boolean(editor.connection)))
                  .map((field) => (
                    <FieldControl
                      key={field.key}
                      id={`integration-${field.key}`}
                      field={field}
                      value={form[field.key] ?? ''}
                      onChange={(value) => setForm((current) => ({ ...current, [field.key]: value }))}
                      error={errors[field.key]}
                      editing={Boolean(editor.connection)}
                    />
                  ))}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                <Button
                  icon={<Save size={14} />}
                  disabled={save.isPending}
                  onClick={() => save.mutate(editor.connection?.status === 'active' ? 'active' : 'inactive')}
                >
                  Save
                </Button>
                <Button
                  variant="ghost"
                  icon={<CheckCircle2 size={14} />}
                  disabled={save.isPending}
                  onClick={() => save.mutate('active')}
                >
                  Save &amp; activate
                </Button>
                {editor.connection ? (
                  <>
                    <input
                      aria-label="Test recipient"
                      placeholder="Send test to (email or phone)"
                      value={testTo}
                      onChange={(event) => setTestTo(event.target.value)}
                      style={{ background: 'var(--card)', border: '1px solid var(--bd)', borderRadius: 10, padding: '0 12px', height: 38, minWidth: 240 }}
                    />
                    <Button variant="ghost" icon={<Plug size={14} />} disabled={test.isPending} onClick={() => test.mutate()}>
                      {test.isPending ? 'Testing…' : 'Test connection'}
                    </Button>
                  </>
                ) : (
                  <small className="help" style={{ alignSelf: 'center' }}>
                    Save first, then run the connection test.
                  </small>
                )}
                <Button variant="ghost" onClick={() => setEditor(null)}>
                  Cancel
                </Button>
              </div>

              {testResult ? (
                <div
                  role="status"
                  style={{
                    marginTop: 12,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--bd)',
                    display: 'flex',
                    gap: 8,
                    alignItems: 'flex-start',
                    color: testResult.ok ? 'inherit' : 'var(--danger, #b91c1c)',
                  }}
                >
                  {testResult.ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                  <span style={{ fontSize: 12.5 }}>{testResult.message}</span>
                </div>
              ) : null}
            </Card>
          ) : null}

          {tab === 'connections' ? (
            <div style={{ display: 'grid', gap: 12 }}>
              {!data.data?.connections.length ? (
                <Card>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <KeyRound size={18} />
                    <span>No integrations connected yet. Open the provider catalog to connect your first provider.</span>
                  </div>
                </Card>
              ) : (
                data.data.connections.map((connection) => (
                  <Card key={connection.id}>
                    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                      <div style={{ minWidth: 220 }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <b>{connection.name}</b>
                          <span className={`badge ${badgeClass(connection.status)}`}>{connection.status}</span>
                          {connection.is_platform ? <span className="badge sy">platform</span> : null}
                        </div>
                        <small className="mut">
                          {connection.provider_name} · {connection.category} · used {connection.usage_count} times
                        </small>
                        <div className="mut" style={{ fontSize: 12, marginTop: 4 }}>
                          Last tested {fmt(connection.last_tested_at)}
                          {connection.last_test_status ? ` · ${connection.last_test_status}` : ''}
                        </div>
                        {connection.last_error ? (
                          <div style={{ color: 'var(--danger, #b91c1c)', fontSize: 12, marginTop: 4 }}>{connection.last_error}</div>
                        ) : null}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const provider = categoryOf(connection.provider_slug)?.providers.find((p) => p.slug === connection.provider_slug);
                            if (provider) openProvider(provider, connection);
                          }}
                        >
                          Edit
                        </Button>
                        <Button variant="ghost" size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate(connection)}>
                          {connection.status === 'active' ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Trash2 size={13} />}
                          disabled={remove.isPending}
                          onClick={() => {
                            if (window.confirm(`Disconnect ${connection.name}? Dependent modules will stop sending until another provider is active.`)) {
                              remove.mutate(connection);
                            }
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </div>
          ) : null}

          {tab === 'catalog' ? (
            <div style={{ display: 'grid', gap: 16 }}>
              {data.data?.categories.map((category) => (
                <Card key={category.key} title={category.label}>
                  <p className="mut" style={{ marginTop: -6, fontSize: 12.5 }}>
                    {category.description}
                    {!category.allowed ? <b> Not included in your plan.</b> : null}
                  </p>
                  <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
                    {category.providers.map((provider) => {
                      const existing = data.data?.connections.find((connection) => connection.provider_slug === provider.slug);
                      return (
                        <div key={provider.slug} className="thread" style={{ alignItems: 'flex-start' }}>
                          <div style={{ flex: 1 }}>
                            <b>{provider.name}</b>
                            {provider.vendor ? <small className="mut"> · {provider.vendor}</small> : null}
                            <div className="mut" style={{ fontSize: 12, marginTop: 2 }}>
                              {provider.description}
                            </div>
                            {existing ? <span className={`badge ${badgeClass(existing.status)}`} style={{ marginTop: 6 }}>{existing.status}</span> : null}
                          </div>
                          <Button
                            size="sm"
                            variant={existing ? 'ghost' : 'primary'}
                            disabled={!category.allowed}
                            onClick={() => openProvider(provider, existing ?? null)}
                          >
                            {existing ? 'Configure' : 'Connect'}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              ))}
            </div>
          ) : null}

          {tab === 'logs' ? (
            <div style={{ display: 'grid', gap: 16 }}>
              <Card title="Provider calls">
                {logs.isLoading ? <SkeletonRows rows={5} cols={4} /> : null}
                {logs.data?.attempts.length ? (
                  <div className="tw">
                    <table className="tbl">
                      <thead>
                        <tr>
                          <th>When</th>
                          <th>Channel</th>
                          <th>Event</th>
                          <th>Recipient</th>
                          <th>Status</th>
                          <th>Attempt</th>
                          <th>HTTP</th>
                          <th>Error</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logs.data.attempts.map((row) => (
                          <tr key={row.id}>
                            <td className="mut">{fmt(row.created_at)}</td>
                            <td>{row.channel ?? row.category ?? '—'}</td>
                            <td className="mono">{row.event ?? '—'}</td>
                            <td className="mut">{row.recipient ?? '—'}</td>
                            <td>
                              <span className={`badge ${badgeClass(row.status)}`}>{row.status}</span>
                            </td>
                            <td>{row.attempt}</td>
                            <td>{row.http_status ?? '—'}</td>
                            <td className="mut" style={{ maxWidth: 320 }}>
                              {row.error ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  !logs.isLoading && <p className="mut">No provider calls logged yet.</p>
                )}
              </Card>

              <Card title="Notification deliveries">
                {logs.data?.notifications.length ? (
                  <div className="tw">
                    <table className="tbl">
                      <thead>
                        <tr>
                          <th>When</th>
                          <th>Template</th>
                          <th>Channel</th>
                          <th>Recipient</th>
                          <th>Status</th>
                          <th>Attempts</th>
                          <th>Next retry</th>
                          <th>Error</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logs.data.notifications.map((row) => (
                          <tr key={row.id}>
                            <td className="mut">{fmt(row.created_at)}</td>
                            <td className="mono">{row.template ?? '—'}</td>
                            <td>{row.channel}</td>
                            <td className="mut">{row.recipient}</td>
                            <td>
                              <span className={`badge ${badgeClass(row.status)}`}>{row.status}</span>
                            </td>
                            <td>{row.attempts}</td>
                            <td className="mut">{fmt(row.next_retry_at)}</td>
                            <td className="mut" style={{ maxWidth: 300 }}>
                              {row.error ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mut">No notifications sent yet. Approving leave or generating payslips will use the active providers.</p>
                )}
                <small className="help">
                  Failed notifications retry automatically every ten minutes (three attempts, increasing backoff).
                </small>
              </Card>
            </div>
          ) : null}

          {tab === 'templates' ? <TemplatesTab query={templates} onSaved={refreshAll} push={push} /> : null}

          {tab === 'webhooks' ? <WebhooksTab query={webhooks} push={push} /> : null}

          {tab === 'plans' && role === 'Super Admin' ? <PlansTab query={plans} push={push} /> : null}
        </>
      )}
    </div>
  );
}

function TemplatesTab({
  query,
  onSaved,
  push,
}: {
  query: UseQueryResult<{ templates: TemplateRow[] }>;
  onSaved: () => void;
  push: Push;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Record<string, { subject: string; body: string }>>({});

  const save = useMutation({
    mutationFn: (row: TemplateRow) => {
      const key = `${row.key}|${row.channel}`;
      const values = draft[key] ?? { subject: row.subject ?? '', body: row.body };
      return http.put<{ message: string }>('/integrations/templates', { key: row.key, channel: row.channel, subject: values.subject, body: values.body });
    },
    onSuccess: (result) => {
      push(result.message);
      void queryClient.invalidateQueries({ queryKey: ['integrations', 'templates'] });
      onSaved();
    },
    onError: (error) => push(errorMessage(error), 'error'),
  });

  const reset = useMutation({
    mutationFn: (row: TemplateRow) => http.delete(`/integrations/templates/${encodeURIComponent(row.key)}/${row.channel}`),
    onSuccess: () => {
      push('Template reverted to the platform default');
      void queryClient.invalidateQueries({ queryKey: ['integrations', 'templates'] });
    },
    onError: (error) => push(errorMessage(error), 'error'),
  });

  if (query.isLoading) return <Card><SkeletonRows rows={5} cols={2} /></Card>;
  if (!query.data?.templates.length) return <Card>No templates available.</Card>;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {query.data.templates.map((row) => {
        const key = `${row.key}|${row.channel}`;
        const value = draft[key] ?? { subject: row.subject ?? '', body: row.body };
        return (
          <Card key={key} title={`${row.key} · ${row.channel}${row.is_override ? ' (custom)' : ' (default)'}`}>
            <div className="field">
              <label htmlFor={`subject-${key}`}>Subject</label>
              <input
                id={`subject-${key}`}
                value={value.subject}
                onChange={(event) => setDraft((current) => ({ ...current, [key]: { ...value, subject: event.target.value } }))}
              />
            </div>
            <div className="field">
              <label htmlFor={`body-${key}`}>Body</label>
              <textarea
                id={`body-${key}`}
                rows={4}
                value={value.body}
                onChange={(event) => setDraft((current) => ({ ...current, [key]: { ...value, body: event.target.value } }))}
              />
              <small className="help">Placeholders: {'{{employee}} {{company}} {{leave_type}} {{from}} {{to}} {{days}} {{url}}'}</small>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button size="sm" icon={<Save size={13} />} disabled={save.isPending} onClick={() => save.mutate(row)}>
                Save template
              </Button>
              {row.is_override ? (
                <Button size="sm" variant="ghost" disabled={reset.isPending} onClick={() => reset.mutate(row)}>
                  Revert to default
                </Button>
              ) : null}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function WebhooksTab({
  query,
  push,
}: {
  query: UseQueryResult<{ endpoints: WebhookRow[]; events: string[] }>;
  push: Push;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState('leave.approved');
  const [secret, setSecret] = useState('');
  const [logs, setLogs] = useState<LogsPayload['webhooks'] | null>(null);

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['integrations', 'webhooks'] });

  const create = useMutation({
    mutationFn: () =>
      http.post<{ message: string }>('/integrations/webhooks', {
        name,
        url,
        events: events.split(',').map((event) => event.trim()).filter(Boolean),
        secret: secret || undefined,
      }),
    onSuccess: (result) => {
      push(result.message);
      setName('');
      setUrl('');
      setSecret('');
      invalidate();
    },
    onError: (error) => push(errorMessage(error), 'error'),
  });

  const remove = useMutation({
    mutationFn: (id: number) => http.delete(`/integrations/webhooks/${id}`),
    onSuccess: () => {
      push('Webhook removed');
      invalidate();
    },
    onError: (error) => push(errorMessage(error), 'error'),
  });

  const loadLogs = () => {
    http
      .get<LogsPayload>('/integrations/logs')
      .then((result) => setLogs(result.webhooks))
      .catch((error: unknown) => push(errorMessage(error), 'error'));
  };

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="Add a webhook endpoint">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="wh-name">Name</label>
            <input id="wh-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Payroll sync" />
          </div>
          <div className="field">
            <label htmlFor="wh-url">Endpoint URL</label>
            <input id="wh-url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://hooks.example.com/hrms" />
          </div>
          <div className="field">
            <label htmlFor="wh-events">Events (comma separated, * for all)</label>
            <input id="wh-events" value={events} onChange={(event) => setEvents(event.target.value)} />
            <small className="help">Available: {(query.data?.events ?? []).join(', ')}</small>
          </div>
          <div className="field">
            <label htmlFor="wh-secret">Signing secret (optional)</label>
            <input id="wh-secret" type="password" value={secret} onChange={(event) => setSecret(event.target.value)} />
            <small className="help">Sent as X-HRMS-Signature: sha256=HMAC(body).</small>
          </div>
        </div>
        <Button icon={<Webhook size={14} />} disabled={create.isPending || !name || !url} onClick={() => create.mutate()}>
          Add webhook
        </Button>
      </Card>

      <Card title="Endpoints">
        {query.isLoading ? <SkeletonRows rows={3} cols={3} /> : null}
        {query.data?.endpoints.length ? (
          <div className="tw">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>URL</th>
                  <th>Events</th>
                  <th>Status</th>
                  <th>Failures</th>
                  <th>Last called</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {query.data.endpoints.map((row) => (
                  <tr key={row.id}>
                    <td>{row.name}</td>
                    <td className="mono mut" style={{ maxWidth: 280, wordBreak: 'break-all' }}>{row.url}</td>
                    <td className="mono">{row.events?.join(', ') || '*'}</td>
                    <td><span className={`badge ${badgeClass(row.status)}`}>{row.status}</span></td>
                    <td>{row.failure_count}</td>
                    <td className="mut">{fmt(row.last_called_at)}</td>
                    <td>
                      <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => remove.mutate(row.id)}>
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          !query.isLoading && <p className="mut">No webhook endpoints yet.</p>
        )}
        <div style={{ marginTop: 10 }}>
          <Button size="sm" variant="ghost" onClick={loadLogs}>
            Show delivery log
          </Button>
        </div>
        {logs ? (
          logs.length ? (
            <div className="tw" style={{ marginTop: 10 }}>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Event</th>
                    <th>Status</th>
                    <th>HTTP</th>
                    <th>Error</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((row) => (
                    <tr key={row.id}>
                      <td className="mut">{fmt(row.created_at)}</td>
                      <td className="mono">{row.event}</td>
                      <td><span className={`badge ${badgeClass(row.status)}`}>{row.status}</span></td>
                      <td>{row.http_status ?? '—'}</td>
                      <td className="mut">{row.error ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mut" style={{ marginTop: 10 }}>No webhook deliveries yet.</p>
          )
        ) : null}
      </Card>
    </div>
  );
}

function PlansTab({
  query,
  push,
}: {
  query: UseQueryResult<{ plans: PlanRow[]; categories: Record<string, { label: string }> }>;
  push: Push;
}) {
  const queryClient = useQueryClient();
  const categoryKeys = useMemo(() => Object.keys(query.data?.categories ?? {}), [query.data]);
  const [draft, setDraft] = useState<Record<number, { categories: string[]; max: number }>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (query.data && !ready) {
      setDraft(
        Object.fromEntries(
          query.data.plans.map((plan) => [
            plan.id,
            {
              categories: plan.categories ?? categoryKeys,
              max: plan.max_integrations,
            },
          ]),
        ),
      );
      setReady(true);
    }
  }, [query.data, ready, categoryKeys]);

  const save = useMutation({
    mutationFn: (planId: number) => {
      const value = draft[planId];
      return http.put<{ message: string }>(`/integrations/plans/${planId}`, { categories: value.categories, max_integrations: value.max });
    },
    onSuccess: (result) => {
      push(result.message);
      void queryClient.invalidateQueries({ queryKey: ['integrations', 'plans'] });
      void queryClient.invalidateQueries({ queryKey: ['integrations'] });
    },
    onError: (error) => push(errorMessage(error), 'error'),
  });

  if (query.isLoading) return <Card><SkeletonRows rows={3} cols={3} /></Card>;
  if (!query.data) return <Card>Could not load plans.</Card>;

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {query.data.plans.map((plan) => {
        const value = draft[plan.id] ?? { categories: plan.categories ?? categoryKeys, max: plan.max_integrations };
        return (
          <Card key={plan.id} title={`${plan.name} — ${plan.price > 0 ? `$${plan.price}` : 'free'}`}>
            <div className="field" style={{ maxWidth: 260 }}>
              <label htmlFor={`max-${plan.id}`}>Maximum connections (0 = unlimited)</label>
              <input
                id={`max-${plan.id}`}
                type="number"
                min={0}
                value={value.max}
                onChange={(event) => setDraft((current) => ({ ...current, [plan.id]: { ...value, max: Number(event.target.value) } }))}
              />
            </div>
            <div className="multi" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '8px 0 12px' }}>
              {categoryKeys.map((key) => {
                const on = value.categories.includes(key);
                return (
                  <label key={key} className={`chip${on ? ' on' : ''}`}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() =>
                        setDraft((current) => ({
                          ...current,
                          [plan.id]: {
                            ...value,
                            categories: on ? value.categories.filter((c) => c !== key) : [...value.categories, key],
                          },
                        }))
                      }
                    />
                    {query.data.categories[key]?.label ?? key}
                  </label>
                );
              })}
            </div>
            <Button size="sm" icon={<Save size={13} />} disabled={save.isPending} onClick={() => save.mutate(plan.id)}>
              Save plan access
            </Button>
            <small className="help" style={{ display: 'block', marginTop: 6 }}>
              Companies on this plan can only connect the categories selected here. Existing connections keep working after an upgrade; when a plan no longer allows a category, new connections are blocked.
            </small>
          </Card>
        );
      })}
    </div>
  );
}
