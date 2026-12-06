import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Copy, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';

interface Summary {
  total: number;
  pending: number;
  expired: number;
  expiringSoon: number;
  missingMandatory: number;
  missing: { userId: number; name: string; code: string | null; missing: string[] }[];
}

/** Employee documents page: verification queue, expiry and missing mandatory documents. */
export function EmployeeDocumentsSummary() {
  const query = useQuery<Summary>({ queryKey: ['document-summary'], queryFn: () => http.get('/employee-documents/summary') });
  const [showMissing, setShowMissing] = useState(false);
  const data = query.data;
  if (!data) return null;
  const tiles: [string, number, string][] = [
    ['Documents', data.total, 'current versions'],
    ['Pending verification', data.pending, 'uploaded by employees'],
    ['Expiring in 30 days', data.expiringSoon, 'alerts go out at 30, 7 and 0 days'],
    ['Expired', data.expired, 'need a new version'],
    ['Missing mandatory', data.missingMandatory, 'employees'],
  ];
  return (
    <>
      <div className="stats-strip">
        {tiles.map(([label, value, hint]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{value}</b>
            <em>{hint}</em>
          </div>
        ))}
      </div>
      {data.missing.length ? (
        <Card
          title="Employees missing mandatory documents"
          action={
            <Button size="sm" variant="ghost" onClick={() => setShowMissing(!showMissing)}>
              {showMissing ? 'Hide' : `Show ${data.missing.length}`}
            </Button>
          }
        >
          {showMissing ? (
            <div className="tw">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Missing</th>
                  </tr>
                </thead>
                <tbody>
                  {data.missing.map((row) => (
                    <tr key={row.userId}>
                      <td>
                        {row.name} {row.code ? <span className="mut mono">· {row.code}</span> : null}
                      </td>
                      <td>{row.missing.join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mut" style={{ margin: 0, fontSize: 12.5 }}>
              Mandatory document types are set on the Document Types page.
            </p>
          )}
        </Card>
      ) : null}
    </>
  );
}

/** Letter templates page: merge field reference and the built-in templates. */
export function LetterTemplatesHelp() {
  const { can } = usePermissions();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const fields = useQuery<{ fields: { key: string; label: string }[]; custom: string }>({
    queryKey: ['letter-merge-fields'],
    queryFn: () => http.get('/letters/merge-fields'),
  });
  const [busy, setBusy] = useState(false);

  const install = async () => {
    setBusy(true);
    try {
      const result = await http.post<{ message: string }>('/letter-templates/defaults');
      push(result.message);
      void queryClient.invalidateQueries({ queryKey: ['records', 'letterTemplates'] });
    } catch (error) {
      push(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Merge fields"
      action={
        can('letterTemplates', 'create') ? (
          <Button size="sm" icon={<Plus size={13} />} disabled={busy} onClick={() => void install()}>
            Add default templates
          </Button>
        ) : null
      }
    >
      <p className="mut" style={{ marginTop: 0, fontSize: 12.5 }}>
        Click a field to copy it, then paste it into a template body or subject. {fields.data?.custom}
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {(fields.data?.fields ?? []).map((field) => (
          <button
            key={field.key}
            type="button"
            className="pill"
            title={field.label}
            onClick={() => {
              void navigator.clipboard?.writeText(`{{${field.key}}}`);
              push(`Copied {{${field.key}}}`);
            }}
          >
            <Copy size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
            {field.key}
          </button>
        ))}
      </div>
    </Card>
  );
}
