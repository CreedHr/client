import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';

type Access = 'edit' | 'read' | 'hidden';

interface FieldAccessData {
  modules: { module: string; title: string; fields: { key: string; label: string }[] }[];
  access: Record<string, Record<string, Access>>;
}

const LEVELS: { value: Access; label: string }[] = [
  { value: 'edit', label: 'Can edit' },
  { value: 'read', label: 'Read only' },
  { value: 'hidden', label: 'Hidden' },
];

/** Field-level security of one role: per form field, editable / read-only / hidden. */
export function RoleFieldAccess({ roleId, roleLabel, disabled }: { roleId: number; roleLabel: string; disabled?: boolean }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery<FieldAccessData>({ queryKey: ['role-field-access', roleId], queryFn: () => http.get(`/roles/${roleId}/field-access`) });
  const [module, setModule] = useState('');
  const [draft, setDraft] = useState<Record<string, Access>>({});

  useEffect(() => {
    if (!module && query.data?.modules.length) setModule(query.data.modules[0]?.module ?? '');
  }, [query.data, module]);
  useEffect(() => {
    setDraft({ ...(query.data?.access[module] ?? {}) });
  }, [query.data, module]);

  const save = useMutation({
    mutationFn: () => http.put(`/roles/${roleId}/field-access`, { module, fields: draft }),
    onSuccess: () => {
      push(`Field access of ${roleLabel} saved`);
      void queryClient.invalidateQueries({ queryKey: ['role-field-access', roleId] });
      void queryClient.invalidateQueries({ queryKey: ['module-meta'] });
    },
    onError: (error) => push(errorMessage(error), 'error'),
  });

  const current = query.data?.modules.find((item) => item.module === module);

  return (
    <Card
      title="Field access"
      action={
        <Button size="sm" icon={<Save size={13} />} disabled={disabled || !current || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? 'Saving…' : 'Save field access'}
        </Button>
      }
    >
      <p className="mut" style={{ fontSize: 12.5, marginTop: 0 }}>
        Limit what this role sees and edits field by field. Read-only fields stay visible but leave the form; hidden fields are removed everywhere.
      </p>
      {query.isLoading ? <SkeletonRows rows={4} cols={2} /> : null}
      {query.error ? <p className="mut">{errorMessage(query.error)}</p> : null}
      {query.data ? (
        <>
          <div className="toolbar" style={{ paddingLeft: 0 }}>
            <select value={module} onChange={(event) => setModule(event.target.value)} aria-label="Form">
              {query.data.modules.map((item) => (
                <option key={item.module} value={item.module}>
                  {item.title}
                </option>
              ))}
            </select>
          </div>
          <div className="tw">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Access</th>
                </tr>
              </thead>
              <tbody>
                {(current?.fields ?? []).map((field) => (
                  <tr key={field.key}>
                    <td>{field.label}</td>
                    <td>
                      <select
                        value={draft[field.key] ?? 'edit'}
                        disabled={disabled}
                        aria-label={`${field.label} access`}
                        onChange={(event) => setDraft((d) => ({ ...d, [field.key]: event.target.value as Access }))}
                      >
                        {LEVELS.map((level) => (
                          <option key={level.value} value={level.value}>
                            {level.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </Card>
  );
}
