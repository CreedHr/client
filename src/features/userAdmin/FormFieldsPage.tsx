import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http, HttpError } from '@/lib/http';
import { FieldControl, initialValues, isOn, isVisible, validate, type FormState } from '@/features/modules/FieldControl';
import type { FieldDef } from '@/types';

interface ConfigField {
  key: string;
  label: string;
  defaultLabel?: string;
  type: string;
  required: boolean;
  active: boolean;
  locked?: boolean;
  custom: boolean;
  options?: string[];
  showInTable?: boolean;
  help?: string | null;
  placeholder?: string | null;
  validation?: { min?: number; max?: number; pattern?: string; message?: string };
}

const TYPE_LABELS: Record<string, string> = {
  text: 'Text',
  textarea: 'Long text',
  number: 'Number',
  date: 'Date',
  email: 'Email',
  tel: 'Phone',
  select: 'Dropdown',
  multiselect: 'Multi-select',
  switch: 'Yes / No',
};

const customDialogFields = (types: string[], editing: boolean): FieldDef[] => [
  { key: 'label', label: 'Label', type: 'text', required: true },
  {
    key: 'type',
    label: 'Field type',
    type: 'select',
    required: true,
    options: types,
    choices: types.map((t) => ({ value: t, label: TYPE_LABELS[t] ?? t })),
    help: editing ? 'The type of a field that already holds values cannot be changed.' : undefined,
  },
  { key: 'options', label: 'Options', type: 'textarea', required: true, showIf: { type: 'select' }, help: 'One option per line.' },
  { key: 'multiOptions', label: 'Options', type: 'textarea', required: true, showIf: { type: 'multiselect' }, help: 'One option per line.' },
  { key: 'required', label: 'Required', type: 'switch' },
  { key: 'showInTable', label: 'Show as a table column', type: 'switch' },
  { key: 'help', label: 'Help text', type: 'text' },
  { key: 'placeholder', label: 'Placeholder', type: 'text' },
  { key: 'min', label: 'Minimum (value or length)', type: 'number' },
  { key: 'max', label: 'Maximum (value or length)', type: 'number' },
  { key: 'pattern', label: 'Pattern (regular expression)', type: 'text', placeholder: '^[A-Z]{5}[0-9]{4}[A-Z]$', help: 'Optional, e.g. PAN or Aadhaar format.' },
  { key: 'message', label: 'Pattern error message', type: 'text' },
];

const builtInDialogFields: FieldDef[] = [
  { key: 'label', label: 'Label', type: 'text', help: 'Leave blank to use the default label.' },
  { key: 'required', label: 'Required', type: 'switch' },
  { key: 'active', label: 'Enabled', type: 'switch' },
];

/**
 * Per-company form configuration: rename built-in fields, make them required or optional,
 * disable them, and add / edit / disable / remove custom fields (stored in the database).
 */
export default function FormFieldsPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const forms = useQuery<{ modules: { key: string; title: string }[]; types: string[] }>({
    queryKey: ['config-forms'],
    queryFn: () => http.get('/config/forms'),
  });
  const [module, setModule] = useState('');
  useEffect(() => {
    if (!module && forms.data?.modules.length) setModule(forms.data.modules[0]?.key ?? '');
  }, [forms.data, module]);

  const form = useQuery<{ title: string; fields: ConfigField[] }>({
    queryKey: ['config-form', module],
    queryFn: () => http.get(`/config/forms/${module}`),
    enabled: Boolean(module),
  });

  const [dialog, setDialog] = useState<{ field: ConfigField | null; custom: boolean } | null>(null);
  const [values, setValues] = useState<FormState>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const types = forms.data?.types ?? Object.keys(TYPE_LABELS);
  const dialogFields = useMemo(
    () => (dialog?.custom ? customDialogFields(types, Boolean(dialog.field)) : builtInDialogFields),
    [dialog, types],
  );

  const open = (field: ConfigField | null, custom: boolean) => {
    const record: Record<string, string> = field
      ? {
          label: field.custom ? field.label : field.label === field.defaultLabel ? '' : field.label,
          type: field.type,
          options: (field.options ?? []).join('\n'),
          multiOptions: (field.options ?? []).join('\n'),
          required: field.required ? 'Yes' : 'No',
          active: field.active ? 'Yes' : 'No',
          showInTable: field.showInTable ? 'Yes' : 'No',
          help: field.help ?? '',
          placeholder: field.placeholder ?? '',
          min: field.validation?.min !== undefined ? String(field.validation.min) : '',
          max: field.validation?.max !== undefined ? String(field.validation.max) : '',
          pattern: field.validation?.pattern ?? '',
          message: field.validation?.message ?? '',
        }
      : { type: 'text', required: 'No', showInTable: 'No' };
    const fields = custom ? customDialogFields(types, Boolean(field)) : builtInDialogFields;
    setValues({ ...initialValues(fields, null), ...record });
    setErrors({});
    setDialog({ field, custom });
  };

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['config-form', module] });
    void queryClient.invalidateQueries({ queryKey: ['module-meta', module] });
  };

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => {
      const field = dialog?.field;
      return field
        ? http.put(`/config/forms/${module}/fields/${field.key}`, body)
        : http.post(`/config/forms/${module}/fields`, body);
    },
    onSuccess: () => {
      push(dialog?.field ? 'Field updated' : 'Custom field added');
      setDialog(null);
      refresh();
    },
    onError: (error) => {
      if (error instanceof HttpError && error.errors) {
        const found: Record<string, string> = {};
        Object.entries(error.errors).forEach(([key, messages]) => {
          found[key.replace('validation.', '')] = messages[0] ?? 'Invalid';
        });
        setErrors(found);
      }
      push(errorMessage(error), 'error');
    },
  });

  const patch = useMutation({
    mutationFn: ({ key, body }: { key: string; body: Record<string, unknown> }) => http.put(`/config/forms/${module}/fields/${key}`, body),
    onSuccess: refresh,
    onError: (error) => push(errorMessage(error), 'error'),
  });

  const remove = useMutation({
    mutationFn: (key: string) => http.delete(`/config/forms/${module}/fields/${key}`),
    onSuccess: () => {
      push('Field removed');
      refresh();
    },
    onError: (error) => push(errorMessage(error), 'error'),
  });

  const submit = () => {
    const found = validate(dialogFields, values, Boolean(dialog?.field));
    setErrors(found);
    if (Object.keys(found).length || !dialog) return;
    if (!dialog.custom) {
      save.mutate({ label: values.label ?? '', required: isOn(values.required), active: isOn(values.active) });
      return;
    }
    const type = values.type ?? 'text';
    const body: Record<string, unknown> = {
      label: values.label,
      type,
      required: isOn(values.required),
      showInTable: isOn(values.showInTable),
      help: values.help ?? '',
      placeholder: values.placeholder ?? '',
      validation: { min: values.min ?? '', max: values.max ?? '', pattern: values.pattern ?? '', message: values.message ?? '' },
    };
    if (type === 'select' || type === 'multiselect') body.options = type === 'select' ? values.options : values.multiOptions;
    save.mutate(body);
  };

  const fields = form.data?.fields ?? [];

  return (
    <div>
      <PageHeader
        title="Form Fields"
        subtitle="Choose which fields your company's forms show, which are required, and add your own custom fields."
        actions={
          <Button icon={<Plus size={14} />} disabled={!module} onClick={() => open(null, true)}>
            Add custom field
          </Button>
        }
      />

      {forms.isLoading ? (
        <Card>
          <SkeletonRows rows={5} cols={4} />
        </Card>
      ) : forms.error ? (
        <Card>{errorMessage(forms.error, 'Could not load form configuration')}</Card>
      ) : (
        <div className="settings-layout">
          <Card style={{ padding: 8 }}>
            <nav aria-label="Forms">
              {(forms.data?.modules ?? []).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`nav-link${item.key === module ? ' active' : ''}`}
                  style={{ width: '100%' }}
                  onClick={() => setModule(item.key)}
                >
                  <span>{item.title}</span>
                </button>
              ))}
            </nav>
          </Card>

          <Card title={form.data ? `${form.data.title} form` : 'Form'}>
            {form.isLoading ? <SkeletonRows rows={6} cols={5} /> : null}
            {form.error ? <p className="mut">{errorMessage(form.error)}</p> : null}
            {fields.length ? (
              <div className="tw">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th>Type</th>
                      <th>Required</th>
                      <th>Enabled</th>
                      <th>Table column</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {fields.map((field) => (
                      <tr key={field.key}>
                        <td>
                          <b>{field.label}</b>
                          <div className="mut mono" style={{ fontSize: 11.5 }}>
                            {field.key}
                            {field.custom ? ' · custom' : ''}
                          </div>
                        </td>
                        <td>{field.custom ? (TYPE_LABELS[field.type] ?? field.type) : 'Built-in'}</td>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`${field.label} required`}
                            checked={field.required}
                            disabled={field.locked || patch.isPending}
                            onChange={() => patch.mutate({ key: field.key, body: { required: !field.required } })}
                          />
                        </td>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`${field.label} enabled`}
                            checked={field.active}
                            disabled={field.locked || patch.isPending}
                            onChange={() => patch.mutate({ key: field.key, body: { active: !field.active } })}
                          />
                        </td>
                        <td className="mut">{field.custom ? (field.showInTable ? 'Yes' : 'No') : '—'}</td>
                        <td className="actions" style={{ whiteSpace: 'nowrap' }}>
                          <Button variant="ghost" size="sm" icon={<Pencil size={13} />} onClick={() => open(field, field.custom)}>
                            Edit
                          </Button>
                          {field.custom ? (
                            <Button
                              variant="danger"
                              size="sm"
                              icon={<Trash2 size={13} />}
                              disabled={remove.isPending}
                              onClick={() => {
                                if (window.confirm(`Remove the field ${field.label}? Values already stored are kept but no longer shown.`)) remove.mutate(field.key);
                              }}
                            >
                              Remove
                            </Button>
                          ) : !field.locked ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={<RotateCcw size={13} />}
                              disabled={remove.isPending}
                              title="Back to the default label and rules"
                              onClick={() => remove.mutate(field.key)}
                            >
                              Reset
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <p className="mut" style={{ fontSize: 12.5, marginTop: 10 }}>
              Locked fields (name, email, role) are always required. Disabled fields disappear from the form and are ignored when saving.
            </p>
          </Card>
        </div>
      )}

      <Modal
        open={Boolean(dialog)}
        title={dialog?.field ? `Edit ${dialog.field.label}` : 'Add custom field'}
        subtitle={form.data?.title}
        onClose={() => setDialog(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save'}
            </Button>
          </>
        }
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="form-grid">
            {dialogFields
              .filter((field) => isVisible(field, values, Boolean(dialog?.field)))
              .filter((field) => !(dialog?.field?.locked && (field.key === 'required' || field.key === 'active')))
              .map((field) => (
                <FieldControl
                  key={field.key}
                  id={`form-field-${field.key}`}
                  field={field}
                  value={values[field.key] ?? ''}
                  onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
                  error={errors[field.key]}
                  required={field.required}
                />
              ))}
          </div>
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>
      </Modal>
    </div>
  );
}
