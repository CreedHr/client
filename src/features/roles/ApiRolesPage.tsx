import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Search, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';

interface ApiRole {
  id: number;
  name: string;
  label: string;
  description: string | null;
  system: boolean;
  /** the Employee role: decides what every employee login can see and do; can't be renamed/deleted */
  employee?: boolean;
  users: number;
  permissions: string[];
}

interface PermissionGroup {
  module: string;
  label: string;
  permissions: { name: string; label: string }[];
}

const NEW = 0;

/**
 * API mode Roles & Permissions: the company's real spatie roles. Create a role, tick the
 * permissions it grants (only modules the company plan/tier allows), assign it to users on
 * the Users page. Mirrors the old RoleController screens.
 */
export default function ApiRolesPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const roles = useQuery<{ roles: ApiRole[] }>({ queryKey: ['roles'], queryFn: () => http.get('/roles') });
  const groups = useQuery<{ groups: PermissionGroup[] }>({ queryKey: ['role-permissions'], queryFn: () => http.get('/roles/permissions') });

  const [selected, setSelected] = useState<number | null>(null);
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [granted, setGranted] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');

  const list = useMemo(() => roles.data?.roles ?? [], [roles.data]);
  const current = list.find((role) => role.id === selected) ?? null;

  useEffect(() => {
    if (selected === null && list.length) setSelected(list[0]?.id ?? NEW);
  }, [list, selected]);

  useEffect(() => {
    if (selected === NEW) {
      setLabel('');
      setDescription('');
      setGranted(new Set());
    } else if (current) {
      setLabel(current.label);
      setDescription(current.description ?? '');
      setGranted(new Set(current.permissions));
    }
  }, [selected, current]);

  const visibleGroups = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return (groups.data?.groups ?? []).filter(
      (group) => !needle || group.label.toLowerCase().includes(needle) || group.permissions.some((p) => p.name.includes(needle)),
    );
  }, [groups.data, filter]);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['roles'] });

  const save = useMutation({
    mutationFn: () => {
      const body = { label, description, permissions: [...granted] };
      return selected === NEW ? http.post<ApiRole>('/roles', body) : http.put<ApiRole>(`/roles/${selected}`, body);
    },
    onSuccess: (role) => {
      push(`Role ${role.label} saved · ${role.permissions.length} permissions`);
      setSelected(role.id);
      refresh();
    },
    onError: (err) => push(errorMessage(err), 'error'),
  });

  const remove = useMutation({
    mutationFn: () => http.delete(`/roles/${selected}`),
    onSuccess: () => {
      push('Role deleted');
      setSelected(null);
      refresh();
    },
    onError: (err) => push(errorMessage(err), 'error'),
  });

  const toggle = (name: string) =>
    setGranted((currentSet) => {
      const next = new Set(currentSet);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  const toggleGroup = (group: PermissionGroup, on: boolean) =>
    setGranted((currentSet) => {
      const next = new Set(currentSet);
      group.permissions.forEach((p) => (on ? next.add(p.name) : next.delete(p.name)));
      return next;
    });

  const readOnly = Boolean(current?.system);
  const isEmployeeRole = selected !== NEW && Boolean(current?.employee);

  return (
    <div>
      <PageHeader
        title="Roles & Permissions"
        subtitle="Company roles and what they can do. Assign roles to people on the Users page."
        actions={
          <Button icon={<Plus size={14} />} onClick={() => setSelected(NEW)}>
            New role
          </Button>
        }
      />

      {roles.isLoading || groups.isLoading ? (
        <Card>
          <SkeletonRows rows={6} cols={3} />
        </Card>
      ) : roles.error || groups.error ? (
        <Card>{errorMessage(roles.error ?? groups.error, 'Could not load roles')}</Card>
      ) : (
        <div className="settings-layout">
          <Card style={{ padding: 8 }}>
            <nav aria-label="Roles">
              {selected === NEW ? (
                <button type="button" className="nav-link active" style={{ width: '100%' }}>
                  <span>New role</span>
                </button>
              ) : null}
              {list.map((role) => (
                <button
                  key={role.id}
                  type="button"
                  className={`nav-link${role.id === selected ? ' active' : ''}`}
                  onClick={() => setSelected(role.id)}
                  style={{ width: '100%' }}
                >
                  <span>{role.label}</span>
                  <small className="mut" style={{ marginLeft: 'auto' }}>
                    {role.users} user{role.users === 1 ? '' : 's'}
                  </small>
                </button>
              ))}
              {list.length === 0 && selected !== NEW ? <p className="mut" style={{ padding: 8, fontSize: 12.5 }}>No roles yet.</p> : null}
            </nav>
          </Card>

          <Card
            title={selected === NEW ? 'New role' : (current?.label ?? 'Role')}
            action={
              <div style={{ display: 'flex', gap: 6 }}>
                {selected !== NEW && current && !readOnly && !isEmployeeRole ? (
                  <Button
                    variant="danger"
                    size="sm"
                    icon={<Trash2 size={13} />}
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm(`Delete the role ${current.label}?`)) remove.mutate();
                    }}
                  >
                    Delete
                  </Button>
                ) : null}
                <Button size="sm" icon={<Save size={13} />} disabled={readOnly || !label.trim() || save.isPending} onClick={() => save.mutate()}>
                  {save.isPending ? 'Saving…' : 'Save role'}
                </Button>
              </div>
            }
          >
            <div className="form-grid">
              <div className="field">
                <label htmlFor="role-label">Role name*</label>
                <input id="role-label" value={label} disabled={readOnly || isEmployeeRole} onChange={(event) => setLabel(event.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="role-description">Description</label>
                <input id="role-description" value={description} disabled={readOnly} onChange={(event) => setDescription(event.target.value)} />
              </div>
            </div>

            {isEmployeeRole ? (
              <p className="mut" style={{ fontSize: 12.5, margin: '0 0 10px' }}>
                This role controls what every employee can see and do: menu items, the records they can add or edit, clock in / out
                (Attendance Records → Clock In Out), the calendar and the media library. Employees only see their own records unless
                you tick a &quot;Manage Any …&quot; permission. Changes apply the next time an employee signs in or refreshes.
              </p>
            ) : null}

            <div className="toolbar" style={{ marginTop: 4 }}>
              <div className="input-wrap">
                <Search />
                <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Filter modules…" aria-label="Filter permission modules" />
              </div>
              <span className="mut" style={{ fontSize: 12.5 }}>
                {granted.size} permission{granted.size === 1 ? '' : 's'} selected
              </span>
            </div>

            <div className="perm-groups">
              {visibleGroups.map((group) => {
                const all = group.permissions.every((p) => granted.has(p.name));
                return (
                  <div className="perm-group" key={group.module}>
                    <label className="perm-head">
                      <input type="checkbox" checked={all} disabled={readOnly} onChange={() => toggleGroup(group, !all)} />
                      <b>{group.label}</b>
                    </label>
                    <div className="multi">
                      {group.permissions.map((p) => (
                        <label key={p.name} className={`chip${granted.has(p.name) ? ' on' : ''}`} title={p.name}>
                          <input type="checkbox" checked={granted.has(p.name)} disabled={readOnly} onChange={() => toggle(p.name)} />
                          {p.label}
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
