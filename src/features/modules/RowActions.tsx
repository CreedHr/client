import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpCircle,
  Check,
  Copy,
  Download,
  KeyRound,
  LogIn,
  MoreHorizontal,
  Power,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Modal } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';
import { useAuthStore, type ImpersonationPayload } from '@/store/auth';
import {
  FieldControl,
  initialValues,
  isRequired,
  isVisible,
  validate,
  type FormState,
} from '@/features/modules/FieldControl';
import type { RowAction } from '@/services/meta';
import type { HrRecord, ModuleKey } from '@/types';

const ICONS: Record<string, LucideIcon> = {
  'log-in': LogIn,
  'arrow-up-circle': ArrowUpCircle,
  key: KeyRound,
  power: Power,
  check: Check,
  x: X,
  download: Download,
};

export const actionIcon = (name: string | null): LucideIcon =>
  name ? (ICONS[name] ?? MoreHorizontal) : MoreHorizontal;

/** Actions the server says apply to this row (`_actions` is a comma list). */
export const actionsFor = (row: HrRecord, actions: RowAction[]): RowAction[] => {
  const allowed = String(row._actions ?? '')
    .split(',')
    .filter(Boolean);
  return actions.filter((action) => allowed.includes(action.key));
};

/** A value shown once (device token, API key …): displayed in a dialog with copy buttons, never only in a toast. */
interface Secret {
  title: string;
  value: string;
  note?: string;
  fields?: { label: string; value: string }[];
}

interface ActionResult {
  message?: string;
  row: HrRecord | null;
  data?: {
    impersonate?: ImpersonationPayload;
    download?: string;
    fileName?: string;
    secret?: Secret;
  };
}

function CopyRow({
  label,
  value,
  onCopied,
}: {
  label: string;
  value: string;
  onCopied: () => void;
}) {
  const { push } = useToast();
  const copy = () => {
    if (!navigator.clipboard) {
      push('Copying is blocked in this browser — select the text and press Ctrl + C', 'error');
      return;
    }
    navigator.clipboard.writeText(value).then(
      () => {
        onCopied();
        push(`${label} copied`);
      },
      () => push('Could not copy — select the text and press Ctrl + C', 'error'),
    );
  };
  return (
    <div className="field" style={{ marginBottom: 10 }}>
      <label>{label}</label>
      <div style={{ display: 'flex', gap: 6 }}>
        <input
          readOnly
          value={value}
          onFocus={(event) => event.currentTarget.select()}
          aria-label={label}
          style={{ flex: 1, fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 12.5 }}
        />
        <Button size="sm" variant="ghost" icon={<Copy size={13} />} onClick={copy}>
          Copy
        </Button>
      </div>
    </div>
  );
}

function SecretDialog({
  secret,
  subtitle,
  onClose,
}: {
  secret: Secret | null;
  subtitle?: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const close = () => {
    if (
      !copied &&
      !window.confirm(
        `Close without copying the ${secret?.title.toLowerCase() ?? 'value'}? It cannot be shown again.`,
      )
    )
      return;
    setCopied(false);
    onClose();
  };
  return (
    <Modal
      open={Boolean(secret)}
      title={secret?.title ?? ''}
      subtitle={subtitle}
      onClose={close}
      footer={<Button onClick={close}>{copied ? 'Done' : 'Close'}</Button>}
    >
      {secret ? (
        <>
          {secret.note ? <p style={{ marginTop: 0, fontSize: 13 }}>{secret.note}</p> : null}
          <CopyRow label={secret.title} value={secret.value} onCopied={() => setCopied(true)} />
          {(secret.fields ?? []).map((field) => (
            <CopyRow
              key={field.label}
              label={field.label}
              value={field.value}
              onCopied={() => undefined}
            />
          ))}
        </>
      ) : null}
    </Modal>
  );
}

/**
 * Runs row actions: opens a dialog when the action needs input or confirmation,
 * POSTs /modules/{module}/{id}/actions/{action}, refreshes the list, and handles
 * "Login as company" by switching the session to the company's token.
 */
export function useRowActions(module: ModuleKey, onRowUpdated?: (row: HrRecord | null) => void) {
  const [pending, setPending] = useState<{ action: RowAction; row: HrRecord } | null>(null);
  const [values, setValues] = useState<FormState>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState<{ value: Secret; subtitle: string } | null>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const startImpersonation = useAuthStore((s) => s.startImpersonation);
  const { push } = useToast();

  const execute = async (action: RowAction, row: HrRecord, input: FormState) => {
    setBusy(true);
    try {
      const payload: Record<string, string> = {};
      action.fields.forEach((field) => {
        if (isVisible(field, input, true) && (input[field.key] ?? '') !== '')
          payload[field.key] = input[field.key] ?? '';
      });
      const result = await http.post<ActionResult>(
        `/modules/${module}/${encodeURIComponent(row.id)}/actions/${action.key}`,
        payload,
      );
      setPending(null);
      if (result.data?.impersonate) {
        startImpersonation(result.data.impersonate);
        queryClient.clear();
        push(result.message ?? 'Signed in');
        navigate('/', { replace: true });
        return;
      }
      if (result.data?.download) {
        const name = String(row.payslipNumber ?? row.name ?? row.id);
        await http.download(result.data.download, result.data.fileName || `${name}.pdf`);
        push(`${action.label}: ${name}`);
        return;
      }
      if (result.data?.secret) {
        setSecret({ value: result.data.secret, subtitle: String(row.name ?? row.title ?? row.id) });
      }
      push(result.message ?? `${action.label} done`);
      void queryClient.invalidateQueries({ queryKey: ['records', module] });
      void queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      onRowUpdated?.(result.row);
    } catch (error) {
      push(errorMessage(error, `${action.label} failed`), 'error');
    } finally {
      setBusy(false);
    }
  };

  const run = (action: RowAction, row: HrRecord) => {
    if (action.fields.length || action.confirm) {
      setValues(initialValues(action.fields, null));
      setErrors({});
      setPending({ action, row });
      return;
    }
    void execute(action, row, {});
  };

  const confirm = () => {
    if (!pending) return;
    const found = validate(pending.action.fields, values, true);
    setErrors(found);
    if (Object.keys(found).length) return;
    void execute(pending.action, pending.row, values);
  };

  const dialog = (
    <>
      <SecretDialog
        secret={secret?.value ?? null}
        subtitle={secret?.subtitle}
        onClose={() => setSecret(null)}
      />
      <Modal
        open={Boolean(pending)}
        title={pending?.action.label ?? ''}
        subtitle={
          pending
            ? String(pending.row.name ?? pending.row.title ?? pending.row.company ?? pending.row.id)
            : undefined
        }
        onClose={() => setPending(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              variant={pending?.action.tone === 'danger' ? 'danger' : 'primary'}
              onClick={confirm}
              disabled={busy}
            >
              {busy ? 'Working…' : (pending?.action.label ?? 'Confirm')}
            </Button>
          </>
        }
      >
        {pending?.action.confirm ? <p style={{ marginTop: 0 }}>{pending.action.confirm}</p> : null}
        {pending?.action.fields.length ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              confirm();
            }}
          >
            <div className="form-grid">
              {pending.action.fields
                .filter((field) => isVisible(field, values, true))
                .map((field) => (
                  <FieldControl
                    key={field.key}
                    id={`action-${field.key}`}
                    field={field}
                    value={values[field.key] ?? ''}
                    onChange={(value) =>
                      setValues((current) => ({ ...current, [field.key]: value }))
                    }
                    error={errors[field.key]}
                    required={isRequired(field, true)}
                  />
                ))}
            </div>
            <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
          </form>
        ) : null}
      </Modal>
    </>
  );

  return { run, dialog, busy };
}

/** Compact icon buttons for a table row. */
export function RowActionButtons({
  actions,
  onRun,
}: {
  actions: RowAction[];
  onRun: (action: RowAction) => void;
}) {
  if (!actions.length) return null;
  return (
    <div className="row-actions">
      {actions.map((action) => {
        const Icon = actionIcon(action.icon);
        return (
          <button
            key={action.key}
            type="button"
            className="icon-btn"
            title={action.label}
            aria-label={action.label}
            onClick={(event) => {
              event.stopPropagation();
              onRun(action);
            }}
          >
            <Icon />
          </button>
        );
      })}
    </div>
  );
}
