import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http, HttpError } from '@/lib/http';
import { FieldControl, isOn, type FormState } from '@/features/modules/FieldControl';
import type { FieldDef } from '@/types';

interface Policy {
  passwordMinLength: number;
  passwordRequireUpper: boolean;
  passwordRequireLower: boolean;
  passwordRequireNumber: boolean;
  passwordRequireSymbol: boolean;
  loginMaxAttempts: number;
  logoutOnPasswordChange: boolean;
}

const FIELDS: FieldDef[] = [
  { key: 'passwordMinLength', label: 'Minimum password length', type: 'number', required: true, help: '8 to 64 characters.' },
  { key: 'loginMaxAttempts', label: 'Failed sign-ins before a 1-minute lock', type: 'number', required: true, help: '3 to 20 attempts.' },
  { key: 'passwordRequireUpper', label: 'Require an uppercase letter', type: 'switch' },
  { key: 'passwordRequireLower', label: 'Require a lowercase letter', type: 'switch' },
  { key: 'passwordRequireNumber', label: 'Require a number', type: 'switch' },
  { key: 'passwordRequireSymbol', label: 'Require a symbol', type: 'switch' },
  { key: 'logoutOnPasswordChange', label: 'Sign out other sessions when a password changes', type: 'switch' },
];

const toForm = (policy: Policy): FormState =>
  Object.fromEntries(Object.entries(policy).map(([key, value]) => [key, typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)]));

/** Company password policy and sign-in rules (applied to new passwords, resets and logins). */
export default function SecurityPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery<{ policy: Policy; summary: string }>({ queryKey: ['config-security'], queryFn: () => http.get('/config/security') });
  const [values, setValues] = useState<FormState>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (query.data) setValues(toForm(query.data.policy));
  }, [query.data]);

  const save = useMutation({
    mutationFn: () =>
      http.put<{ policy: Policy; summary: string }>(
        '/config/security',
        Object.fromEntries(FIELDS.map((field) => [field.key, field.type === 'switch' ? isOn(values[field.key]) : Number(values[field.key])])),
      ),
    onSuccess: (data) => {
      push('Security policy saved');
      setErrors({});
      queryClient.setQueryData(['config-security'], data);
    },
    onError: (error) => {
      if (error instanceof HttpError && error.errors) {
        setErrors(Object.fromEntries(Object.entries(error.errors).map(([key, messages]) => [key, messages[0] ?? 'Invalid'])));
      }
      push(errorMessage(error), 'error');
    },
  });

  return (
    <div>
      <PageHeader title="Security Policy" subtitle="Password rules and sign-in protection for everyone in your company." />
      <Card
        title="Passwords & sign-in"
        action={
          <Button size="sm" icon={<Save size={13} />} disabled={!query.data || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save policy'}
          </Button>
        }
      >
        {query.isLoading ? <SkeletonRows rows={4} cols={2} /> : null}
        {query.error ? <p className="mut">{errorMessage(query.error)}</p> : null}
        {query.data ? (
          <>
            <p className="mut" style={{ fontSize: 12.5, marginTop: 0 }}>
              Current rule: {query.data.summary}
            </p>
            <div className="form-grid">
              {FIELDS.map((field) => (
                <FieldControl
                  key={field.key}
                  id={`security-${field.key}`}
                  field={field}
                  value={values[field.key] ?? ''}
                  onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
                  error={errors[field.key]}
                  required={field.required}
                />
              ))}
            </div>
          </>
        ) : null}
      </Card>
    </div>
  );
}
