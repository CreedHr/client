import type { FieldDef } from '@/types';

export type FormState = Record<string, string>;

const YES = 'Yes';
const NO = 'No';

export const isOn = (value: string | undefined): boolean =>
  ['yes', 'true', '1', 'on', 'enabled', 'active'].includes(String(value ?? '').toLowerCase());

/** Field visible for this mode and the current values (create/edit-only, showIf). */
export const isVisible = (field: FieldDef, values: FormState, editing: boolean): boolean => {
  if (field.tableOnly) return false;
  if (field.mode === 'create' && editing) return false;
  if (field.mode === 'edit' && !editing) return false;
  if (!field.showIf) return true;
  return Object.entries(field.showIf).every(([key, expected]) => {
    const actual = values[key] ?? '';
    return actual === expected || (expected === YES && isOn(actual)) || (expected === NO && !isOn(actual) && actual !== '');
  });
};

export const isRequired = (field: FieldDef, editing: boolean): boolean =>
  Boolean(field.required) || (field.requiredOn === 'create' && !editing);

/** Initial string values for a set of fields, from a record (edit) or defaults (add). */
export const initialValues = (fields: FieldDef[], record: Record<string, unknown> | null): FormState => {
  const out: FormState = {};
  fields.forEach((field) => {
    const current = record?.[field.key];
    if (field.type === 'password') out[field.key] = '';
    else if (current !== undefined && current !== null && current !== '') {
      out[field.key] = field.type === 'switch' ? (isOn(String(current)) ? YES : NO) : String(current);
    } else if (field.defaultValue !== undefined) out[field.key] = field.defaultValue;
    else if (field.type === 'switch') out[field.key] = NO;
    else if (field.type === 'select' && field.required) out[field.key] = field.options?.[0] ?? '';
    else out[field.key] = '';
  });
  return out;
};

/** Returns field-key → message for invalid visible fields. */
export const validate = (fields: FieldDef[], values: FormState, editing: boolean): Record<string, string> => {
  const errors: Record<string, string> = {};
  fields.forEach((field) => {
    if (!isVisible(field, values, editing)) return;
    const value = (values[field.key] ?? '').trim();
    if (isRequired(field, editing) && value === '' && field.type !== 'switch') {
      errors[field.key] = 'Required';
      return;
    }
    if (value === '') return;
    if ((field.type === 'number' || field.type === 'money') && Number.isNaN(Number(value))) errors[field.key] = 'Enter a number';
    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors[field.key] = 'Enter a valid email';
    if (field.type === 'password' && value.length < 8) errors[field.key] = 'At least 8 characters';
    if (field.type === 'tel' && field.key.startsWith('cf_') && !/^\+?[0-9][0-9\s-]{6,18}$/.test(value)) errors[field.key] = 'Enter a valid phone number';
    if (field.pattern) {
      try {
        if (!new RegExp(field.pattern, 'u').test(value)) errors[field.key] = field.patternMessage || 'Invalid format';
      } catch {
        // an invalid pattern is rejected by the server when the field is saved
      }
    }
  });
  return errors;
};

/** One input for any FieldDef type, including server-driven password / switch / color fields. */
export function FieldControl({
  id,
  field,
  value,
  onChange,
  error,
  required,
  suggestions,
  editing,
}: {
  id: string;
  field: FieldDef;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  suggestions?: string[];
  editing?: boolean;
}) {
  const wide = field.type === 'textarea' || field.type === 'multiselect';
  const choices = field.choices ?? (field.options ?? []).map((option) => ({ value: option, label: option }));
  // server text fields with options = free text + suggestions (e.g. pick or type a department)
  const hints = suggestions ?? (field.type !== 'select' && field.type !== 'multiselect' && choices.length ? choices.map((c) => c.value) : undefined);
  const picked = value.split(',').map((item) => item.trim()).filter(Boolean);
  const help = field.type === 'password' && editing && !field.help ? 'Leave blank to keep the current password.' : field.help;

  return (
    <div className="field" style={wide ? { gridColumn: '1 / -1' } : undefined}>
      {field.type === 'switch' ? (
        <label htmlFor={id} className="switch-row">
          <button
            id={id}
            type="button"
            role="switch"
            aria-checked={isOn(value)}
            className={`switch${isOn(value) ? ' on' : ''}`}
            onClick={() => onChange(isOn(value) ? NO : YES)}
          >
            <i />
          </button>
          <span>{field.label}</span>
        </label>
      ) : (
        <>
          <label htmlFor={id}>
            {field.label}
            {required ? '*' : ''}
          </label>
          {field.type === 'multiselect' ? (
            <div id={id} className="multi" role="group" aria-label={field.label}>
              {choices.length === 0 ? <small className="help">Nothing to choose yet.</small> : null}
              {choices.map((choice) => {
                const on = picked.includes(choice.value);
                return (
                  <label key={choice.value} className={`chip${on ? ' on' : ''}`}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() =>
                        onChange((on ? picked.filter((item) => item !== choice.value) : [...picked, choice.value]).join(', '))
                      }
                    />
                    {choice.label}
                  </label>
                );
              })}
            </div>
          ) : field.type === 'select' ? (
            <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
              <option value="">Select…</option>
              {value && !choices.some((choice) => choice.value === value) ? <option value={value}>{value}</option> : null}
              {choices.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
          ) : field.type === 'textarea' ? (
            <textarea id={id} value={value} placeholder={field.placeholder} onChange={(event) => onChange(event.target.value)} />
          ) : field.type === 'color' ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="color"
                aria-label={field.label}
                value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'}
                onChange={(event) => onChange(event.target.value)}
                style={{ width: 46, padding: 2 }}
              />
              <input id={id} value={value} placeholder="#eab308" onChange={(event) => onChange(event.target.value)} />
            </div>
          ) : (
            <input
              id={id}
              type={
                field.type === 'money' || field.type === 'number'
                  ? 'number'
                  : field.type === 'date'
                    ? 'date'
                    : field.type === 'time'
                      ? 'time'
                    : field.type === 'email'
                      ? 'email'
                      : field.type === 'tel'
                        ? 'tel'
                        : field.type === 'password'
                          ? 'password'
                          : 'text'
              }
              autoComplete={field.type === 'password' ? 'new-password' : undefined}
              step={field.type === 'money' ? '0.01' : field.type === 'number' ? 'any' : undefined}
              value={value}
              placeholder={field.placeholder}
              list={hints ? `${id}-options` : undefined}
              onChange={(event) => onChange(event.target.value)}
            />
          )}
          {hints ? (
            <datalist id={`${id}-options`}>
              {hints.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          ) : null}
        </>
      )}
      {help && !error ? <small className="help">{help}</small> : null}
      {error ? <span className="err">{error}</span> : null}
    </div>
  );
}
