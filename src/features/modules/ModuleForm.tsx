import { Fragment, useEffect, useState } from 'react';
import { Modal } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { useModuleConfig } from '@/services/meta';
import { errorMessage, HttpError } from '@/lib/http';
import { useCreateRecord, useUpdateRecord } from '@/services/queries';
import { strings } from '@/lib/strings';
import { FieldControl, initialValues, isRequired, isVisible, validate, type FormState } from '@/features/modules/FieldControl';
import type { FieldDef, FieldValue, HrRecord, ModuleKey } from '@/types';

/** Words whose singular is the same as the plural ("Numbering Series", not "Numbering Sery"). */
const INVARIANT = /(series|news|status|analysis)$/i;

/** "Companies" → "Company", "Plans" → "Plan" for dialog titles. */
const singular = (title: string): string =>
  INVARIANT.test(title)
    ? title
    : title.endsWith('ies')
      ? `${title.slice(0, -3)}y`
      : title.endsWith('s') && !title.endsWith('ss')
        ? title.slice(0, -1)
        : title;

/**
 * Add / edit dialog. Uses the server-defined form when the module has one (e.g. Companies:
 * password, enable-login switch, plan & billing on create), otherwise the registry fields
 * merged with server options.
 */
export function ModuleForm({
  module,
  open,
  record,
  onClose,
  onSaved,
  defaults,
}: {
  module: ModuleKey;
  open: boolean;
  record: HrRecord | null;
  onClose: () => void;
  onSaved: () => void;
  /** fixed values for new records (e.g. the employee of a profile section); their fields are not shown */
  defaults?: Record<string, string>;
}) {
  const config = useModuleConfig(module);
  const editing = Boolean(record);
  const fields: FieldDef[] = (
    config.formFields ??
    config.fields.filter((field) => !config.readonlyKeys.includes(field.key) && (field.key !== 'status' || config.statusEditable))
  ).filter((field) => !(defaults && field.key in defaults));
  const fieldsKey = fields.map((field) => `${field.key}:${(field.options ?? []).length}`).join('|');
  const create = useCreateRecord(module);
  const update = useUpdateRecord(module);
  const { push } = useToast();

  const [values, setValues] = useState<FormState>({});
  const [initial, setInitial] = useState<FormState>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Fresh values only when the dialog opens or switches record — never while the user types.
  useEffect(() => {
    if (!open) return;
    const start = initialValues(fields, record);
    if (!record && !config.formFields && start.status === '') {
      start.status = config.statuses.includes('Pending') ? 'Pending' : (config.statuses[0] ?? '');
    }
    setValues(start);
    setInitial(start);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record]);

  // Options can arrive after opening: fill empty required selects, keep everything typed.
  useEffect(() => {
    if (!open) return;
    setValues((current) => {
      const next = { ...current };
      fields.forEach((field) => {
        if (next[field.key] === undefined) next[field.key] = initialValues([field], record)[field.key] ?? '';
        // server defaults (e.g. employment type, billing cycle) when the form arrives after opening
        if (!record && next[field.key] === '' && field.defaultValue !== undefined) next[field.key] = field.defaultValue;
        if (field.type === 'select' && !next[field.key] && (field.required || field.key === 'status') && field.options?.length) {
          next[field.key] = field.defaultValue ?? (field.options.includes('Pending') ? 'Pending' : field.options[0]);
        }
      });
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fieldsKey]);

  const set = (key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const submit = async () => {
    const found = validate(fields, values, editing);
    setErrors(found);
    if (Object.keys(found).length) return;

    const payload: Record<string, FieldValue> = {};
    fields.forEach((field) => {
      if (!isVisible(field, values, editing)) return;
      const value = (values[field.key] ?? '').trim();
      if (value === '') {
        // allow clearing an optional field that had a value (never for passwords)
        if (editing && field.type !== 'password' && (initial[field.key] ?? '') !== '') payload[field.key] = '';
        return;
      }
      payload[field.key] = field.type === 'number' || field.type === 'money' ? Number(value) : value;
    });

    setSaving(true);
    try {
      if (record) {
        await update.mutateAsync({ id: record.id, patch: payload });
        push(`${strings.recordUpdated} · ${record.id}`);
      } else {
        await create.mutateAsync({ ...defaults, ...payload });
        push(strings.recordAdded);
      }
      onSaved();
    } catch (error) {
      if (error instanceof HttpError && error.errors) {
        const serverErrors: Record<string, string> = {};
        Object.entries(error.errors).forEach(([key, messages]) => {
          if (fields.some((field) => field.key === key)) serverErrors[key] = messages[0] ?? 'Invalid';
        });
        setErrors(serverErrors);
      }
      push(errorMessage(error, strings.recordError), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={record ? `Edit ${singular(config.title)}` : `Add ${singular(config.title)}`}
      subtitle={record ? String(record[fields[0]?.key ?? 'id'] ?? record.id) : `New ${singular(config.title).toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {strings.cancel}
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {saving ? 'Saving…' : strings.save}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="form-grid">
          {fields
            .filter((field) => isVisible(field, values, editing))
            .map((field) => (
              <Fragment key={field.key}>
                {field.section ? <h4 className="form-section">{field.section}</h4> : null}
                <FieldControl
                  id={`${module}-${field.key}`}
                  field={field}
                  value={values[field.key] ?? ''}
                  onChange={(value) => set(field.key, value)}
                  error={errors[field.key]}
                  required={isRequired(field, editing)}
                  suggestions={config.suggestions[field.key]}
                  editing={editing}
                />
              </Fragment>
            ))}
        </div>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}
