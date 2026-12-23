import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { SkeletonRows } from '@/components/ui/states';
import { errorMessage, http } from '@/lib/http';

export interface Change { field: string; from: string | null; to: string | null }
interface Entry { at: string; type: 'created' | 'changed' | 'deleted' | 'action'; by: string; ip: string | null; via: string | null; note?: string; fields: Change[] }

export const when = (v: string) => new Date(v.replace(' ', 'T')).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function ChangeList({ fields, created }: { fields: Change[]; created?: boolean }) {
  return (
    <ul className="hx-fields">
      {fields.map((f, i) => (
        <li key={i}>
          <b>{f.field}</b>
          {created ? <span className="hx-to">{f.to ?? '—'}</span> : (
            <>
              <span className="hx-from">{f.from ?? '(empty)'}</span>
              <span className="hx-arrow">→</span>
              <span className="hx-to">{f.to ?? '(empty)'}</span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Timeline of one record: who changed which field from what to what, when, from where. */
export function RecordHistory({ module, id }: { module: string; id: string | number }) {
  const [open, setOpen] = useState(false);
  const recordId = String(id).replace(/\D/g, '');
  const q = useQuery<{ items: Entry[] }>({ queryKey: ['history', module, recordId], queryFn: () => http.get(`/modules/${module}/${recordId}/history`), enabled: open && !!recordId });
  return (
    <section className="hx">
      <button type="button" className="hx-toggle" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <History size={14} /> {open ? 'Hide history' : 'History of changes'}
      </button>
      {open ? (
        q.isLoading ? <SkeletonRows rows={3} cols={2} /> : q.error ? <p className="mut">{errorMessage(q.error, 'Could not load the history')}</p> : !q.data?.items.length ? <p className="mut">No changes recorded yet.</p> : (
          <ol className="hx-list">
            {q.data.items.map((e, i) => (
              <li key={i} className={`hx-${e.type}`}>
                <div className="hx-head">
                  <span className="hx-badge">{e.type === 'created' ? 'Created' : e.type === 'changed' ? 'Changed' : e.type === 'deleted' ? 'Deleted' : 'Action'}</span>
                  <b>{e.by}</b>
                  <span className="mut">{when(e.at)}</span>
                </div>
                {e.note ? <p className="hx-note">{e.note}</p> : null}
                {e.fields.length ? <ChangeList fields={e.fields} created={e.type === 'created'} /> : null}
                {e.via || e.ip ? <small className="mut">{[e.via, e.ip ? `IP ${e.ip}` : null].filter(Boolean).join(' · ')}</small> : null}
              </li>
            ))}
          </ol>
        )
      ) : null}
    </section>
  );
}
