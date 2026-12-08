import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/overlay';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';
import { useModuleConfig } from '@/services/meta';
import { useRecords, useRemoveRecord } from '@/services/queries';
import { ModuleForm } from '@/features/modules/ModuleForm';
import { actionIcon, actionsFor, useRowActions } from '@/features/modules/RowActions';
import { UploadDocumentDialog } from '@/features/employees/UploadDocumentDialog';
import { EmployeeAttendanceCalendar } from '@/features/attendance/AttendanceTools';
import type { HrRecord, ModuleKey } from '@/types';

interface TimelineEvent {
  date: string;
  type: string;
  title: string;
  detail: string | null;
  upcoming: boolean;
}

const TABS: { key: 'timeline' | 'attendanceCal' | ModuleKey; label: string }[] = [
  { key: 'timeline', label: 'Timeline' },
  { key: 'attendanceCal', label: 'Attendance' },
  { key: 'jobChanges', label: 'Job changes' },
  { key: 'salaryRevisions', label: 'Salary' },
  { key: 'performance', label: 'Performance' },
  { key: 'employeeDocuments', label: 'Documents' },
  { key: 'letters', label: 'Letters' },
  { key: 'employeeFamily', label: 'Family' },
  { key: 'emergencyContacts', label: 'Emergency contacts' },
  { key: 'employeeEducation', label: 'Education' },
  { key: 'employeeExperience', label: 'Experience' },
  { key: 'employeeCertifications', label: 'Certifications' },
  { key: 'employeeSkills', label: 'Skills' },
];

const shortDate = (value: string) => {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

/** Employee drawer: timeline, job changes and the repeatable profile sections of one employee. */
export function EmployeeProfile({ row }: { row: HrRecord }) {
  const { can } = usePermissions();
  const userId = String(row.userId ?? '');
  const tabs = TABS.filter((tab) => tab.key === 'timeline' || tab.key === 'attendanceCal' || can(tab.key as ModuleKey, 'read'));
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('timeline');
  if (!userId) return null;

  return (
    <section>
      <div className="profile-tabs" role="tablist">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={`pill${tab === item.key ? ' on' : ''}`}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'timeline' ? <Timeline employeeId={row.id} /> : tab === 'attendanceCal' ? <EmployeeAttendanceCalendar userId={userId} /> : <SectionTable module={tab} userId={userId} />}
    </section>
  );
}

function Timeline({ employeeId }: { employeeId: string }) {
  const query = useQuery<{ events: TimelineEvent[] }>({
    queryKey: ['employee-timeline', employeeId],
    queryFn: () => http.get(`/employees/${employeeId}/timeline`),
  });
  if (query.isLoading) return <SkeletonRows rows={4} cols={2} />;
  if (query.error) return <p className="mut">{errorMessage(query.error)}</p>;
  const events = query.data?.events ?? [];
  if (!events.length) return <p className="mut">No history yet.</p>;
  return (
    <ul className="timeline">
      {events.map((event, index) => (
        <li key={`${event.date}-${event.type}-${index}`} className={event.upcoming ? 'upcoming' : undefined}>
          <small>
            {shortDate(event.date)}
            {event.upcoming ? ' · upcoming' : ''}
          </small>
          <div>
            <b>{event.title}</b>
          </div>
          {event.detail ? <div className="mut" style={{ fontSize: 12.5 }}>{event.detail}</div> : null}
        </li>
      ))}
    </ul>
  );
}

function SectionTable({ module, userId }: { module: ModuleKey; userId: string }) {
  const config = useModuleConfig(module);
  const { can } = usePermissions();
  const { push } = useToast();
  const records = useRecords(module, { employeeUserId: userId, pageSize: 100 });
  const remove = useRemoveRecord(module);
  const [editing, setEditing] = useState<HrRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<HrRecord | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const rowActions = useRowActions(module);
  const columns = config.fields.filter((field) => field.inTable && field.key !== 'employee');
  const rows = records.data?.items ?? [];
  // job changes, documents and letters have their own life cycle (row actions instead of edit / delete)
  const editable = !['jobChanges', 'employeeDocuments', 'letters'].includes(module);
  const withActions = config.rowActions.length > 0;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span className="mut" style={{ fontSize: 12.5 }}>{config.description}</span>
        {can(module, 'create') ? (
          <Button
            size="sm"
            icon={<Plus size={13} />}
            onClick={() => {
              setEditing(null);
              if (module === 'employeeDocuments') setUploadOpen(true);
              else setFormOpen(true);
            }}
          >
            {module === 'employeeDocuments' ? 'Upload' : module === 'letters' ? 'Generate letter' : 'Add'}
          </Button>
        ) : null}
      </div>
      {records.isLoading ? <SkeletonRows rows={3} cols={3} /> : null}
      {records.error ? <p className="mut">{errorMessage(records.error)}</p> : null}
      {records.data && !rows.length ? <p className="mut">Nothing recorded yet.</p> : null}
      {rows.length ? (
        <div className="tw">
          <table className="tbl">
            <thead>
              <tr>
                {columns.map((field) => (
                  <th key={field.key}>{field.label}</th>
                ))}
                <th>Status</th>
                {editable || withActions ? <th aria-label="Actions" /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((record) => (
                <tr key={record.id}>
                  {columns.map((field) => (
                    <td key={field.key}>{String(record[field.key] ?? '—')}</td>
                  ))}
                  <td>{String(record.status ?? '')}</td>
                  {!editable && withActions ? (
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {actionsFor(record, config.rowActions).map((action) => {
                        const Icon = actionIcon(action.icon);
                        return (
                          <button key={action.key} type="button" className="icon-btn" title={action.label} aria-label={action.label} onClick={() => rowActions.run(action, record)}>
                            <Icon size={13} />
                          </button>
                        );
                      })}
                    </td>
                  ) : null}
                  {editable ? (
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {can(module, 'update') ? (
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label="Edit"
                          onClick={() => {
                            setEditing(record);
                            setFormOpen(true);
                          }}
                        >
                          <Pencil size={13} />
                        </button>
                      ) : null}
                      {can(module, 'delete') ? (
                        <button type="button" className="icon-btn" aria-label="Delete" onClick={() => setDeleting(record)}>
                          <Trash2 size={13} />
                        </button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {rowActions.dialog}
      {module === 'employeeDocuments' ? <UploadDocumentDialog open={uploadOpen} onClose={() => setUploadOpen(false)} employeeUserId={userId} /> : null}
      <ModuleForm
        module={module}
        open={formOpen}
        record={editing}
        defaults={{ employee: userId }}
        onClose={() => setFormOpen(false)}
        onSaved={() => setFormOpen(false)}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        body="Delete this entry? This cannot be undone."
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          remove.mutate(deleting.id, {
            onSuccess: () => push('Entry deleted'),
            onError: (error) => push(errorMessage(error), 'error'),
          });
          setDeleting(null);
        }}
      />
    </div>
  );
}
