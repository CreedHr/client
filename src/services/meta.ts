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

/** GET /api/v1/modules/{module}/meta */
export interface ModuleMeta {
  key: ModuleKey;
  statuses: string[];
  statusEditable: boolean;
  options: Record<string, string[]>;
  readonly: string[];
  form: ServerField[] | null;
  /** every field the server reads, with an inferred input type (QA C7) */
  fields?: Record<string, { type: FieldDef['type'] | 'time'; label: string }>;
  /** fields the server shows nowhere and cannot store */
  unstored?: string[];
  /** keys required on create */
  required?: string[];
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
  };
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
  // QA C7: keep the static registry in step with the server — drop fields the server doesn't
  // have (they'd show empty and be ignored or rejected), add server fields the registry lacks.
  const server = data.fields;
  const required = new Set(data.required ?? []);
  const known = server
    ? base.fields.filter((field) => field.key === 'status' || field.key in server)
    : base.fields.filter((field) => !(data.unstored ?? []).includes(field.key));
  const missing: FieldDef[] = server
    ? Object.entries(server)
        .filter(([key]) => key !== 'status' && !base.fields.some((field) => field.key === key))
        .map(([key, spec]) => ({ key, label: spec.label, type: spec.type === 'time' ? 'text' : spec.type, placeholder: spec.type === 'time' ? 'HH:MM' : undefined }))
    : [];
  const fields: FieldDef[] = [...known, ...missing].map((field) => {
    if (required.has(field.key) && !field.required) field = { ...field, required: true };
    // the server decides the input type for numbers and dates (e.g. candidate experience was free text)
    const serverType = server?.[field.key]?.type;
    if ((serverType === 'number' || serverType === 'date') && field.type === 'text') field = { ...field, type: serverType };
    if (field.key === 'status') {
      return { ...field, type: 'select', options: data.statuses };
    }
    const options = data.options[field.key];
    if (!options) return field;
    if (field.type === 'select') {
      // keep the current value selectable even if the server list is empty
      return { ...field, options: options.length ? options : field.options };
    }
    suggestions[field.key] = options;
    return field;
  });

  return {
    ...base,
    fields,
    statuses: data.statuses.length ? data.statuses : base.statuses,
    serverCan: data.can,
    statusEditable: data.statusEditable,
    suggestions,
    readonlyKeys: data.readonly,
    formFields: data.form ? data.form.map(toFieldDef) : null,
    rowActions: (data.actions ?? []).map((action) => ({ ...action, fields: action.fields.map(toFieldDef) })),
    dateFilter: data.dateFilter ?? null,
  };
}
