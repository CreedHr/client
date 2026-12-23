import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileCheck2, HardDriveUpload, ImageUp, Mail, RefreshCw, Save, Trash2, Upload } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http, HttpError } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';
import { FieldControl, isOn, isVisible, validate, type FormState } from '@/features/modules/FieldControl';
import { toFieldDef, type ServerField } from '@/services/meta';
import type { FieldDef } from '@/types';
import { useAuthStore } from '@/store/auth';
import { AccountData } from '@/features/settings/AccountData';

type UploadValue = { name: string; url: string | null } | null;

interface SettingsGroup {
  key: string;
  label: string;
  description: string;
  fields: (Omit<ServerField, 'type'> & { type: string; accept?: string; help?: string })[];
  values: Record<string, string | number | boolean | null | UploadValue>;
}

const isUpload = (field: { type: string }) => field.type === 'image' || field.type === 'file';

interface Gateway { id: string; label: string; enabled: boolean; enabledKey: string; fields: { key: string; label: string; type: string }[]; values: Record<string, string | null> }
const MAIN_GATEWAYS = ['razorpay', 'cashfree', 'stripe', 'bank', 'manually', 'paypal'];

/** Super admin: payment gateways companies can pay their subscription with (GET/PUT /platform/payments). */
function PaymentGateways() {
  const { push } = useToast();
  const qc = useQueryClient();
  const data = useQuery<{ gateways: Gateway[] }>({ queryKey: ['platform-payments'], queryFn: () => http.get('/platform/payments') });
  const [vals, setVals] = useState<Record<string, string | boolean>>({});
  const [showAll, setShowAll] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  useEffect(() => {
    const next: Record<string, string | boolean> = {};
    (data.data?.gateways ?? []).forEach((g) => {
      next[g.enabledKey] = g.enabled;
      g.fields.forEach((f) => { next[f.key] = g.values[f.key] ?? ''; });
    });
    setVals(next);
  }, [data.data]);
  const save = useMutation({
    mutationFn: () => http.put<{ message: string }>('/platform/payments', { values: vals }),
    onSuccess: (r) => { push(r.message); setErrs({}); void qc.invalidateQueries({ queryKey: ['platform-payments'] }); },
    onError: (e) => {
      if (e instanceof HttpError && e.errors) setErrs(Object.fromEntries(Object.entries(e.errors).map(([k, m]) => [k.replace(/^values\./, ''), m[0] ?? ''])));
      push(errorMessage(e), 'error');
    },
  });
  const all = data.data?.gateways ?? [];
  const rank = (id: string) => (MAIN_GATEWAYS.includes(id) ? MAIN_GATEWAYS.indexOf(id) : 99);
  const sorted = [...all].sort((a, b) => rank(a.id) - rank(b.id));
  const list = showAll ? sorted : sorted.filter((g) => MAIN_GATEWAYS.includes(g.id));
  return (
    <Card title="Payment gateways">
      <p className="mut" style={{ marginTop: -4, fontSize: 12.5 }}>
        How companies pay for their subscription. Razorpay and Cashfree support UPI, cards and net banking in India. Use test keys first, make a test purchase, then switch to live keys. Secret keys are never shown again.
      </p>
      <div className="gw-list">
        {list.map((g) => (
          <div key={g.id} className={`gw${vals[g.enabledKey] ? ' on' : ''}`}>
            <label className="gw-head">
              <input type="checkbox" checked={Boolean(vals[g.enabledKey])} onChange={(e) => setVals({ ...vals, [g.enabledKey]: e.target.checked })} />
              <b>{g.label}</b>
              <span className="mut">{vals[g.enabledKey] ? 'Enabled' : 'Off'}</span>
            </label>
            {vals[g.enabledKey] && g.fields.length ? (
              <div className="form-grid">
                {g.fields.map((f) => (
                  <div className="field" key={f.key}>
                    <label htmlFor={`gw-${f.key}`}>{f.label}{g.id === 'cashfree' && f.key === 'cashfree_mode' ? ' (sandbox / production)' : ''}</label>
                    {f.type === 'textarea' ? (
                      <textarea id={`gw-${f.key}`} rows={3} value={String(vals[f.key] ?? '')} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
                    ) : (
                      <input id={`gw-${f.key}`} type={f.type === 'password' ? 'password' : 'text'} autoComplete="off" value={String(vals[f.key] ?? '')} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
                    )}
                    {errs[f.key] ? <span className="err">{errs[f.key]}</span> : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <div className="form-actions" style={{ justifyContent: 'space-between' }}>
        <Button variant="ghost" onClick={() => setShowAll((v) => !v)}>{showAll ? 'Show main gateways' : `Show other gateways (${Math.max(0, all.length - MAIN_GATEWAYS.length)})`}</Button>
        <Button icon={<Save size={14} />} disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save gateways'}</Button>
      </div>
    </Card>
  );
}

interface DomainInfo { name: string; verified: boolean; txtName: string; txtValue: string; cname: string | null }

/** Client custom domain (e.g. hr.acme.in): the login page there shows the company's own logo and colours. */
function DomainCard() {
  const { push } = useToast();
  const qc = useQueryClient();
  const data = useQuery<{ domain: DomainInfo | null }>({ queryKey: ['branding', 'domain'], queryFn: () => http.get('/branding/domain') });
  const [value, setValue] = useState('');
  const d = data.data?.domain ?? null;
  useEffect(() => {
    if (d) setValue(d.name);
  }, [d]);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['branding', 'domain'] });
  const act = useMutation({
    mutationFn: (kind: 'save' | 'verify' | 'remove') =>
      kind === 'save' ? http.put<{ message: string }>('/branding/domain', { domain: value })
        : kind === 'verify' ? http.post<{ message: string }>('/branding/domain/verify')
          : http.delete('/branding/domain').then(() => ({ message: 'Custom domain removed' })),
    onSuccess: (r) => { push(r.message); refresh(); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  return (
    <div className="domain-card">
      <h4>Custom domain</h4>
      <p className="mut">Open the HRMS at your own address (e.g. hr.yourcompany.in). The sign-in page there shows your logo and colours.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input value={value} onChange={(e) => setValue(e.target.value.trim().toLowerCase())} placeholder="hr.yourcompany.in" aria-label="Custom domain" style={{ flex: '1 1 220px' }} />
        <Button variant="ghost" disabled={!value || act.isPending || value === d?.name} onClick={() => act.mutate('save')}>Save domain</Button>
        {d && !d.verified ? <Button disabled={act.isPending} onClick={() => act.mutate('verify')}>Verify</Button> : null}
        {d ? <Button variant="ghost" icon={<Trash2 size={14} />} disabled={act.isPending} onClick={() => act.mutate('remove')}>Remove</Button> : null}
      </div>
      {d ? (
        d.verified ? (
          <p className="domain-ok">✓ {d.name} is verified. Point it at the HRMS with the CNAME below if you have not yet.</p>
        ) : (
          <p className="mut" style={{ marginTop: 10 }}>Add these DNS records at your domain provider, wait a few minutes, then click <b>Verify</b>.</p>
        )
      ) : null}
      {d ? (
        <table className="sub-kv domain-dns">
          <tbody>
            <tr><td>TXT</td><td className="mono">{d.txtName}</td><td className="mono">{d.txtValue}</td></tr>
            {d.cname ? <tr><td>CNAME</td><td className="mono">{d.name}</td><td className="mono">{d.cname}</td></tr> : null}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}

/** Logo / favicon / key-file setting: preview, upload, replace, remove. */
function UploadSetting({ group, field, value, onDone }: { group: string; field: SettingsGroup['fields'][number]; value: UploadValue; onDone: () => void }) {
  const { push } = useToast();
  const [busy, setBusy] = useState(false);
  const inputId = `upload-${group}-${field.key}`;
  const accept = (field.accept ?? 'png,jpg,jpeg,webp').split(',').map((ext) => `.${ext.trim()}`).join(',');
  const send = async (file: File) => {
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const result = await http.upload<{ message: string }>(`/platform/settings/${group}/files/${field.key}`, form);
      push(result.message);
      onDone();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await http.delete(`/platform/settings/${group}/files/${field.key}`);
      push(`${field.label} removed`);
      onDone();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="upload-setting">
      <div className={`upload-preview${field.type === 'image' ? '' : ' file'}${field.key === 'logoDark' ? ' dark' : ''}`}>
        {value?.url && field.type === 'image' ? (
          <img src={value.url} alt={field.label} />
        ) : value ? (
          <FileCheck2 size={22} />
        ) : field.type === 'image' ? (
          <ImageUp size={22} />
        ) : (
          <Upload size={22} />
        )}
      </div>
      <div className="upload-body">
        <label htmlFor={inputId}>{field.label}</label>
        <small className="mut">{value ? `Current: ${value.name}` : 'Nothing uploaded yet'}</small>
        {field.help ? <small className="mut">{field.help}</small> : null}
        <div className="upload-actions">
          <input
            id={inputId}
            type="file"
            accept={accept}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void send(file);
            }}
          />
          <Button size="sm" variant="ghost" icon={<Upload size={14} />} disabled={busy} onClick={() => document.getElementById(inputId)?.click()}>
            {busy ? 'Uploading…' : value ? 'Replace' : 'Upload'}
          </Button>
          {value ? (
            <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} disabled={busy} onClick={() => void remove()}>
              Remove
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const toForm = (fields: FieldDef[], values: SettingsGroup['values']): FormState => {
  const out: FormState = {};
  fields.forEach((field) => {
    const v = values[field.key];
    out[field.key] = field.type === 'switch' ? (v === true || isOn(String(v ?? '')) ? 'Yes' : 'No') : v === null || v === undefined ? '' : String(v);
  });
  return out;
};

/**
 * API mode Settings: the real settings the backend uses (GET /platform/settings), grouped
 * like the old settings screens. Super admin sees platform groups (storage, reCAPTCHA,
 * ChatGPT, cookies, SEO, referral program, landing page); companies see system, brand,
 * currency and email.
 */
export default function ServerSettingsPage() {
  const { role } = usePermissions();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery<{ groups: SettingsGroup[] }>({
    queryKey: ['platform-settings'],
    queryFn: () => http.get('/platform/settings'),
  });
  const groups = data?.groups ?? [];
  const isOwner = useAuthStore((s) => s.user?.type === 'company');
  const [active, setActive] = useState(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('section') === 'account' ? '__account' : '',
  );
  const special = active === '__payments' || active === '__account';
  const group = groups.find((item) => item.key === active) ?? groups[0];
  const fields = useMemo(() => (group ? group.fields.filter((field) => !isUpload(field)).map((field) => toFieldDef(field as ServerField)) : []), [group]);
  const uploads = useMemo(() => (group ? group.fields.filter(isUpload) : []), [group]);
  const [values, setValues] = useState<FormState>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [testTo, setTestTo] = useState('');

  useEffect(() => {
    if (group) {
      setValues(toForm(fields, group.values as Record<string, string | number | boolean | null>));
      setErrors({});
    }
  }, [group, fields]);

  const save = useMutation({
    mutationFn: () => {
      const payload: Record<string, string | number | boolean> = {};
      fields.forEach((field) => {
        const value = values[field.key] ?? '';
        if (field.type === 'switch') payload[field.key] = isOn(value);
        else if (field.type === 'number' && value !== '') payload[field.key] = Number(value);
        else payload[field.key] = value;
      });
      return http.put<{ message: string }>(`/platform/settings/${group?.key}`, { values: payload });
    },
    onSuccess: (result) => {
      push(result.message);
      void queryClient.invalidateQueries({ queryKey: ['platform-settings'] });
    },
    onError: (err) => {
      if (err instanceof HttpError && err.errors) {
        setErrors(Object.fromEntries(Object.entries(err.errors).map(([key, messages]) => [key, messages[0] ?? 'Invalid'])));
      }
      push(errorMessage(err), 'error');
    },
  });

  const testEmail = useMutation({
    mutationFn: () => http.post<{ message: string }>('/platform/settings/email/test', { email: testTo }),
    onSuccess: (result) => push(result.message),
    onError: (err) => push(errorMessage(err), 'error'),
  });

  const testStorage = useMutation({
    mutationFn: () => http.post<{ message: string; ok: boolean }>('/platform/settings/storage/test'),
    onSuccess: (result) => push(result.message, result.ok ? 'default' : 'error'),
    onError: (err) => push(errorMessage(err), 'error'),
  });

  const clearCache = useMutation({
    mutationFn: () => http.post<{ message: string }>('/platform/cache/clear'),
    onSuccess: (result) => push(result.message),
    onError: (err) => push(errorMessage(err), 'error'),
  });

  const submit = () => {
    const found = validate(fields, values, true);
    setErrors(found);
    if (!Object.keys(found).length) save.mutate();
  };

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle={
          role === 'Super Admin'
            ? 'Platform-wide settings: brand, billing & GST, payment gateways, system, email, storage, reCAPTCHA, cookies, SEO, Google Calendar, referral program and landing page.'
            : 'Your company settings: brand (logo, favicon, title), system, currency and email.'
        }
        actions={
          <>
            <Button variant="ghost" icon={<RefreshCw size={14} />} onClick={() => void refetch()}>
              Reload
            </Button>
            {role === 'Super Admin' ? (
              <Button variant="ghost" icon={<Trash2 size={14} />} disabled={clearCache.isPending} onClick={() => clearCache.mutate()}>
                Clear cache
              </Button>
            ) : null}
            <Button icon={<Save size={14} />} disabled={!group || save.isPending || special} onClick={submit}>
              {save.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        }
      />

      {isLoading ? (
        <Card>
          <SkeletonRows rows={6} cols={2} />
        </Card>
      ) : error ? (
        <Card>{errorMessage(error, 'Could not load settings')}</Card>
      ) : !groups.length ? (
        <Card>There are no settings you can change.</Card>
      ) : (
        <div className="settings-layout">
          <Card style={{ padding: 8 }}>
            <nav aria-label="Settings sections">
              {groups.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`nav-link${item.key === group?.key && !special ? ' active' : ''}`}
                  aria-current={item.key === group?.key && !special ? 'page' : undefined}
                  onClick={() => setActive(item.key)}
                  style={{ width: '100%' }}
                >
                  <span>{item.label}</span>
                </button>
              ))}
              {role === 'Super Admin' ? (
                <button type="button" className={`nav-link${active === '__payments' ? ' active' : ''}`} onClick={() => setActive('__payments')} style={{ width: '100%' }}>
                  <span>Payment gateways</span>
                </button>
              ) : null}
              {isOwner ? (
                <button type="button" className={`nav-link${active === '__account' ? ' active' : ''}`} onClick={() => setActive('__account')} style={{ width: '100%' }}>
                  <span>Account & data</span>
                </button>
              ) : null}
            </nav>
          </Card>

          {active === '__account' ? <AccountData /> : active === '__payments' ? <PaymentGateways /> : group ? (
            <Card title={group.label}>
              <p className="mut" style={{ marginTop: -4, fontSize: 12.5 }}>
                {group.description}
              </p>
              {uploads.length ? (
                <div className="upload-grid">
                  {uploads.map((field) => (
                    <UploadSetting
                      key={field.key}
                      group={group.key}
                      field={field}
                      value={(group.values[field.key] as UploadValue) ?? null}
                      onDone={() => {
                        void queryClient.invalidateQueries({ queryKey: ['platform-settings'] });
                        void queryClient.invalidateQueries({ queryKey: ['branding'] });
                      }}
                    />
                  ))}
                </div>
              ) : null}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  submit();
                }}
              >
                <div className="form-grid">
                  {fields
                    .filter((field) => isVisible(field, values, true))
                    .map((field) => (
                      <FieldControl
                        key={field.key}
                        id={`settings-${field.key}`}
                        field={field}
                        value={values[field.key] ?? ''}
                        onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
                        error={errors[field.key]}
                        editing
                      />
                    ))}
                </div>
                <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
              </form>

              {group.key === 'brand' && role !== 'Super Admin' ? <DomainCard /> : null}

              {group.key === 'storage' ? (
                <div className="field" style={{ marginTop: 8 }}>
                  <label>Check the connection (uses the saved settings — save first)</label>
                  <div>
                    <Button variant="ghost" icon={<HardDriveUpload size={14} />} disabled={testStorage.isPending} onClick={() => testStorage.mutate()}>
                      {testStorage.isPending ? 'Testing…' : 'Test storage connection'}
                    </Button>
                  </div>
                </div>
              ) : null}

              {group.key === 'email' ? (
                <div className="field" style={{ marginTop: 8, maxWidth: 460 }}>
                  <label htmlFor="test-email">Send a test email (uses the saved settings)</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      id="test-email"
                      type="email"
                      value={testTo}
                      placeholder="you@example.com"
                      onChange={(event) => setTestTo(event.target.value)}
                    />
                    <Button
                      variant="ghost"
                      icon={<Mail size={14} />}
                      disabled={!testTo || testEmail.isPending}
                      onClick={() => testEmail.mutate()}
                    >
                      {testEmail.isPending ? 'Sending…' : 'Send'}
                    </Button>
                  </div>
                </div>
              ) : null}
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}
