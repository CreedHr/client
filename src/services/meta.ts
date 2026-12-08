import { useQuery } from '@tanstack/react-query';
import { http, USE_MOCKS } from '@/lib/http';
import { MODULES } from '@/features/modules/config';
import type { ModuleConfig } from '@/features/modules/registry/types';
import type { Action, FieldDef, ModuleKey } from '@/types';

/** A field as the server describes it (server-driven forms and action dialogs). */
export interface ServerField {
  key: string;
  label: string;
  type: FieldDef['type'];
  required?: boolean | 'create';
  options?: (string | { value: string; label: string })[];
  mode?: 'create' | 'edit';
  showIf?: Record<string, string>;
  help?: string;
  placeholder?: string;
  default?: string;
  section?: string;
}

/** A row action the server offers (reset password, approve, login as…). */
export interface RowAction {
  key: string;
  label: string;
  icon: string | null;
  tone: 'primary' | 'danger' | null;
  confirm: string | null;
  fields: FieldDef[];
}

/** A company-defined custom field (Form Fields page). Values come back on rows under `key`. */
export interface CustomField {
  key: string;
  label: string;
  type: FieldDef['type'];
  options: string[];
  required: boolean;
  active: boolean;
  showInTable: boolean;
  help: string | null;
  placeholder: string | null;
  validation: { min?: number; max?: number; pattern?: string; message?: string };
  sortOrder: number;
}

/** Company override of a built-in field. */
export interface FieldSetting {
  label: string | null;
  required: boolean;
  active: boolean;
}

/** GET /api/v1/modules/{module}/meta */
export interface ModuleMeta {
  key: ModuleKey;
  /** field-level security: fields this role may not see */
  hidden?: string[];
  /** visible but never written by this caller (field security, masked sensitive data) */
  locked?: string[];
  customFields?: CustomField[];
  fieldSettings?: Record<string, FieldSetting>;
  configurable?: boolean;
  statuses: string[];
  statusEditable: boolean;
  options: Record<string, string[]>;
  readonly: string[];
  form: ServerField[] | null;
  actions: (Omit<RowAction, 'fields'> & { fields: ServerField[] })[];
  dateFilter: string | null;
  can: Record<Action, boolean>;
}

/** Server field → the SPA's FieldDef. */
export const toFieldDef = (field: ServerField): FieldDef => {
  const choices = (field.options ?? []).map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  return {
    key: field.key,
    label: field.label,
    type: field.type,
    required: field.required === true,
    requiredOn: field.required === 'create' ? 'create' : undefined,
    options: choices.map((c) => c.value),
    choices,
    mode: field.mode,
    showIf: field.showIf,
    help: field.help,
    placeholder: field.placeholder,
    defaultValue: field.default,
    section: field.section,
  };
};

/** Custom field → FieldDef (switch fields keep Yes/No values like server switches). */
export const customToFieldDef = (field: CustomField): FieldDef => ({
  key: field.key,
  label: field.label,
  type: field.type,
  required: field.required,
  options: field.options,
  inTable: field.showInTable,
  help: field.help ?? undefined,
  placeholder: field.placeholder ?? undefined,
  pattern: field.validation?.pattern,
  patternMessage: field.validation?.message,
});

/**
 * Apply the company's form configuration and the role's field security to a field list:
 * hidden and disabled fields go, renamed / required overrides apply, custom fields are appended.
 */
export const applyFormConfig = (fields: FieldDef[], data: ModuleMeta, appendCustom: boolean): FieldDef[] => {
  const hidden = new Set(data.hidden ?? []);
  const settings = data.fieldSettings ?? {};
  const out = fields
    .filter((field) => !hidden.has(field.key) && settings[field.key]?.active !== false)
    .map((field) => {
      const setting = settings[field.key];
      if (!setting) return field;
      return {
        ...field,
        label: setting.label || field.label,
        required: setting.required,
        requiredOn: setting.required ? field.requiredOn : undefined,
      };
    });
  if (!appendCustom) return out;
  const known = new Set(out.map((field) => field.key));
  const custom = (data.customFields ?? []).filter((field) => !known.has(field.key)).map(customToFieldDef);
  // keep status last, as in every registry form
  const statusIndex = out.findIndex((field) => field.key === 'status');
  if (statusIndex === -1) return [...out, ...custom];
  return [...out.slice(0, statusIndex), ...custom, ...out.slice(statusIndex)];
};

export interface ResolvedModule extends ModuleConfig {
  /** server-provided actions for the signed-in user (undefined in mock mode) */
  serverCan?: Record<Action, boolean>;
  statusEditable: boolean;
  /** text fields that get a datalist of known values (free text still allowed) */
  suggestions: Record<string, string[]>;
  /** computed on the server — shown in tables, never sent back */
  readonlyKeys: string[];
  /** server-defined add/edit form (overrides `fields` in the form when present) */
  formFields: FieldDef[] | null;
  rowActions: RowAction[];
  /** label of the server-side date range filter, if the module has one */
  dateFilter: string | null;
}

export const metaKey = (module: ModuleKey) => ['module-meta', module] as const;

export function useModuleMeta(module: ModuleKey) {
  return useQuery<ModuleMeta>({
    queryKey: metaKey(module),
    queryFn: () => http.get<ModuleMeta>(`/modules/${module}/meta`),
    enabled: !USE_MOCKS,
    staleTime: 60_000,
  });
}

/**
 * Static registry config merged with the server's meta: real status values, select options
 * from the database (departments, people, leave types…), and read-only computed fields.
 */
export function useModuleConfig(module: ModuleKey): ResolvedModule {
  const base = MODULES[module];
  const { data } = useModuleMeta(module);
  if (USE_MOCKS || !data) {
    return { ...base, statusEditable: true, suggestions: {}, readonlyKeys: [], formFields: null, rowActions: [], dateFilter: null };
  }

  const suggestions: Record<string, string[]> = {};
  const fields: FieldDef[] = base.fields.map((field) => {
    if (field.key === 'status') {
      return { ...field, type: 'select', options: data.statuses };
    }
    const options = data.options[field.key];
    if (!options) return field;
    if (field.type === 'select' || field.type === 'multiselect') {
      // keep the current value selectable even if the server list is empty
      return { ...field, options: options.length ? options : field.options };
    }
    suggestions[field.key] = options;
    return field;
  });

  return {
    ...base,
    fields: applyFormConfig(fields, data, true),
    statuses: data.statuses.length ? data.statuses : base.statuses,
    serverCan: data.can,
    statusEditable: data.statusEditable,
    suggestions,
    readonlyKeys: data.readonly,
    formFields: data.form
      ? applyFormConfig(data.form.map(toFieldDef), data, true).filter((field) => !(data.locked ?? []).includes(field.key))
      : null,
    rowActions: (data.actions ?? []).map((action) => ({ ...action, fields: action.fields.map(toFieldDef) })),
    dateFilter: data.dateFilter ?? null,
  };
}
