import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SkeletonRows } from '@/components/ui/states';
import { errorMessage } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';
import { useModuleConfig } from '@/services/meta';
import { useRecords } from '@/services/queries';
import { ModuleForm } from '@/features/modules/ModuleForm';
import { actionIcon, actionsFor, useRowActions } from '@/features/modules/RowActions';
import type { HrRecord } from '@/types';

const OWNER_ORDER = ['Candidate', 'Hr', 'HR', 'It', 'IT', 'Manager', 'Buddy'];

/** Onboarding drawer: the joiner's checklist grouped by owner, with verify / reject / done / waive. */
export function OnboardingTasksPanel({ row }: { row: HrRecord }) {
  const config = useModuleConfig('onboardingTasks');
  const { can } = usePermissions();
  const records = useRecords('onboardingTasks', { parentId: row.id, pageSize: 100 });
  const rowActions = useRowActions('onboardingTasks');
  const [formOpen, setFormOpen] = useState(false);
  const items = [...(records.data?.items ?? [])].sort(
    (a, b) => OWNER_ORDER.indexOf(String(a.owner)) - OWNER_ORDER.indexOf(String(b.owner)),
  );
  const groups = items.reduce<Record<string, HrRecord[]>>((acc, item) => {
    const key = String(item.owner ?? 'HR');
    (acc[key] ??= []).push(item);
    return acc;
  }, {});

  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '16px 0 8px' }}>
        <h4 style={{ margin: 0 }}>Checklist · {String(row.progress ?? 0)}% done</h4>
        {can('onboardingTasks', 'create') && !['Converted', 'Cancelled'].includes(String(row.status)) ? (
          <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => setFormOpen(true)}>
            Add task
          </Button>
        ) : null}
      </div>
      {row.status === 'Sent Back' && row.sentBackNote ? <p className="mut">Sent back: {String(row.sentBackNote)}</p> : null}
      {records.isLoading ? <SkeletonRows rows={4} cols={3} /> : null}
      {records.error ? <p className="mut">{errorMessage(records.error)}</p> : null}
      {Object.entries(groups).map(([owner, tasks]) => (
        <div key={owner} style={{ marginBottom: 12 }}>
          <div className="mut" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>
            {owner === 'Candidate' ? 'Candidate (pre-boarding portal)' : owner.toUpperCase() === 'IT' ? 'IT' : owner.toUpperCase() === 'HR' ? 'HR' : owner}
          </div>
          <div className="tw">
            <table className="tbl">
              <tbody>
                {tasks.map((task) => (
                  <tr key={task.id}>
                    <td style={{ width: '45%' }}>
                      {String(task.title)}
                      {task.required === 'No' ? <span className="mut"> (optional)</span> : null}
                      {task.note ? <div className="mut" style={{ fontSize: 12 }}>{String(task.note)}</div> : null}
                    </td>
                    <td className="mut" style={{ whiteSpace: 'nowrap' }}>
                      {task.dueDate ? String(task.dueDate) : ''}
                      {task.overdue === 'Yes' ? <span className="err"> overdue</span> : null}
                    </td>
                    <td>{String(task.status)}</td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      {actionsFor(task, config.rowActions).map((action) => {
                        const Icon = actionIcon(action.icon);
                        return (
                          <button key={action.key} type="button" className="icon-btn" title={action.label} aria-label={action.label} onClick={() => rowActions.run(action, task)}>
                            <Icon size={13} />
                          </button>
                        );
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      {rowActions.dialog}
      <ModuleForm module="onboardingTasks" open={formOpen} record={null} defaults={{ joiner: row.id }} onClose={() => setFormOpen(false)} onSaved={() => setFormOpen(false)} />
    </section>
  );
}
