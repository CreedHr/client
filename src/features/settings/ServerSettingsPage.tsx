import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, RefreshCw, Save, Trash2 } from 'lucide-react';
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

interface SettingsGroup {
  key: string;
  label: string;
  description: string;
  fields: ServerField[];
  values: Record<string, string | number | boolean | null>;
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
  const [active, setActive] = useState('');
  const group = groups.find((item) => item.key === active) ?? groups[0];
  const fields = useMemo(() => (group ? group.fields.map(toFieldDef) : []), [group]);
  const [values, setValues] = useState<FormState>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [testTo, setTestTo] = useState('');

  useEffect(() => {
    if (group) {
      setValues(toForm(fields, group.values));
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
            ? 'Platform-wide settings stored in the database: system, brand, currency, email, storage, reCAPTCHA, ChatGPT, cookies, SEO, referral program and landing page.'
            : 'Your company settings: system, brand, currency and email.'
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
            <Button icon={<Save size={14} />} disabled={!group || save.isPending} onClick={submit}>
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
                  className={`nav-link${item.key === group?.key ? ' active' : ''}`}
                  aria-current={item.key === group?.key ? 'page' : undefined}
                  onClick={() => setActive(item.key)}
                  style={{ width: '100%' }}
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </Card>

          {group ? (
            <Card title={group.label}>
              <p className="mut" style={{ marginTop: -4, fontSize: 12.5 }}>
                {group.description}
              </p>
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
