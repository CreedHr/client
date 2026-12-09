import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ChevronDown, ChevronRight, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { SkeletonRows } from '@/components/ui/states';
import { errorMessage, http } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';

interface ChartNode {
  id: number;
  name: string;
  code: string | null;
  designation: string | null;
  department: string | null;
  branch?: string | null;
  managerId: number | null;
  functionalManagerId?: number | null;
  status?: string;
  headcount?: number;
  holders?: string[];
  vacancies?: number;
}

type View = 'people' | 'positions';
type Layout = 'chart' | 'list';

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?';

/** Reporting hierarchy (people, with dotted-line managers) or the position hierarchy with vacancies. */
export default function OrgChartPage() {
  const { can } = usePermissions();
  const canPositions = can('positions', 'read');
  const canEmployees = can('employees', 'update');
  const [view, setView] = useState<View>('people');
  const [layout, setLayout] = useState<Layout>('chart');
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const query = useQuery<{ nodes: ChartNode[] }>({
    queryKey: ['org-chart', view],
    queryFn: () => http.get(`/organization/chart?view=${view}`),
  });

  const { roots, children, byId } = useMemo(() => {
    const nodes = query.data?.nodes ?? [];
    const map = new Map(nodes.map((node) => [node.id, node]));
    const kids = new Map<number, ChartNode[]>();
    const top: ChartNode[] = [];
    nodes.forEach((node) => {
      if (node.managerId && map.has(node.managerId)) {
        kids.set(node.managerId, [...(kids.get(node.managerId) ?? []), node]);
      } else {
        top.push(node);
      }
    });
    return { roots: top, children: kids, byId: map };
  }, [query.data]);

  // people view: someone with no manager and nobody reporting to them is not part of any chain
  const trees = view === 'people' ? roots.filter((node) => children.has(node.id)) : roots;
  const loners = view === 'people' ? roots.filter((node) => !children.has(node.id)) : [];

  const term = search.trim().toLowerCase();
  // a node is shown when it or anything below it matches the search
  const matches = useMemo(() => {
    const keep = new Set<number>();
    if (!term) return keep;
    const visit = (node: ChartNode): boolean => {
      const self = [node.name, node.designation, node.department, node.code, ...(node.holders ?? [])].some((v) => v?.toLowerCase().includes(term));
      const below = (children.get(node.id) ?? []).map(visit).some(Boolean);
      if (self || below) keep.add(node.id);
      return self || below;
    };
    roots.forEach(visit);
    return keep;
  }, [term, roots, children]);

  const toggle = (id: number) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderNode = (node: ChartNode, depth: number, path: Set<number>) => {
    if (term && !matches.has(node.id)) return null;
    const kids = path.has(node.id) ? [] : (children.get(node.id) ?? []);
    const open = term ? true : !collapsed.has(node.id);
    const dotted = node.functionalManagerId ? byId.get(node.functionalManagerId)?.name : null;
    const nextPath = new Set(path).add(node.id);
    return (
      <li key={node.id}>
        <div className="org-node">
          {kids.length ? (
            <button type="button" className="org-toggle" onClick={() => toggle(node.id)} aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`}>
              {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          ) : (
            <span className="org-toggle" />
          )}
          <div>
            <b>{node.name}</b>
            {node.code ? <span className="mut mono"> · {node.code}</span> : null}
            <div className="mut" style={{ fontSize: 12 }}>
              {[node.designation, node.department, node.branch].filter(Boolean).join(' · ') || '—'}
            </div>
            {view === 'positions' ? (
              <div style={{ fontSize: 12, marginTop: 2 }}>
                {node.holders?.length ? node.holders.join(', ') : <span className="mut">No holder</span>}
                <span className="mut">
                  {' '}
                  · {node.holders?.length ?? 0}/{node.headcount}
                  {node.vacancies ? ` · ${node.vacancies} vacant` : ''}
                  {node.status && node.status !== 'Active' ? ` · ${node.status}` : ''}
                </span>
              </div>
            ) : null}
            {dotted ? <div className="mut" style={{ fontSize: 12 }}>Dotted line to {dotted}</div> : null}
          </div>
          {kids.length ? <span className="mut mono org-count">{kids.length}</span> : null}
        </div>
        {kids.length && open ? <ul>{kids.map((kid) => renderNode(kid, depth + 1, nextPath))}</ul> : null}
      </li>
    );
  };

  const card = (node: ChartNode, kidCount: number, open: boolean) => {
    const dotted = node.functionalManagerId ? byId.get(node.functionalManagerId)?.name : null;
    return (
      <div className={`oc-card${term && matches.has(node.id) && [node.name, node.designation, node.department, node.code].some((v) => v?.toLowerCase().includes(term)) ? ' hit' : ''}`}>
        <span className="oc-avatar" aria-hidden>{view === 'positions' ? (node.holders?.length ?? 0) : initialsOf(node.name)}</span>
        <div className="oc-body">
          <b title={node.name}>{node.name}</b>
          <span className="mut">{node.designation ?? (view === 'positions' ? node.department : null) ?? '—'}</span>
          <span className="mut oc-sub">{[view === 'people' ? node.department : null, node.branch].filter(Boolean).join(' · ')}</span>
          {view === 'positions' ? (
            <span className="oc-sub">
              {node.holders?.length ? node.holders.join(', ') : <span className="mut">No holder</span>}
              <span className="mut"> · {node.holders?.length ?? 0}/{node.headcount}</span>
              {node.vacancies ? <span className="oc-vacant"> · {node.vacancies} vacant</span> : null}
            </span>
          ) : null}
          {dotted ? <span className="mut oc-sub">Dotted line to {dotted}</span> : null}
        </div>
        {kidCount ? (
          <button type="button" className="oc-toggle" onClick={() => toggle(node.id)} aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`}>
            {kidCount} {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
        ) : null}
      </div>
    );
  };

  const renderChart = (node: ChartNode, path: Set<number>) => {
    if (term && !matches.has(node.id)) return null;
    const kids = path.has(node.id) ? [] : (children.get(node.id) ?? []);
    const open = term ? true : !collapsed.has(node.id);
    const nextPath = new Set(path).add(node.id);
    const shown = open ? kids.filter((kid) => !term || matches.has(kid.id)) : [];
    return (
      <li key={node.id}>
        {card(node, kids.length, open)}
        {shown.length ? <ul>{shown.map((kid) => renderChart(kid, nextPath))}</ul> : null}
      </li>
    );
  };

  return (
    <div>
      <PageHeader title="Org Chart" subtitle="Reporting lines from the employee master, or the position hierarchy with headcount and vacancies." />
      <Card raw>
        <div className="toolbar">
          <div className="input-wrap">
            <Search />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, title or department…" aria-label="Search org chart" />
          </div>
          {canPositions ? (
            <select value={view} onChange={(e) => setView(e.target.value as View)} aria-label="Chart view">
              <option value="people">People (reporting lines)</option>
              <option value="positions">Positions</option>
            </select>
          ) : null}
          <div className="seg" role="group" aria-label="Layout">
            {(['chart', 'list'] as Layout[]).map((value) => (
              <button key={value} type="button" className={`pill${layout === value ? ' on' : ''}`} onClick={() => setLayout(value)}>
                {value === 'chart' ? 'Chart' : 'List'}
              </button>
            ))}
          </div>
          <span className="mut" style={{ fontSize: 12.5 }}>{query.data ? `${query.data.nodes.length} ${view === 'people' ? 'people' : 'positions'}` : ''}</span>
        </div>
        {query.isLoading ? <SkeletonRows rows={6} cols={2} /> : null}
        {query.error ? <p className="mut" style={{ padding: 16 }}>{errorMessage(query.error)}</p> : null}
        {query.data && view === 'people' && loners.length ? (
          <div className="oc-warn" role="note">
            <AlertTriangle size={16} />
            <div>
              <b>
                {loners.length} of {query.data.nodes.length} people have no reporting manager
                {trees.length ? '' : ', so there is no reporting chain to draw yet'}.
              </b>
              <div>
                Their leave, attendance corrections, expense claims and appraisals go to HR instead of a manager. Set{' '}
                <b>Reporting manager</b> on each employee
                {canEmployees ? (
                  <>
                    {' '}
                    in <Link to="/employees">Employees</Link>
                  </>
                ) : null}{' '}
                and the chart builds itself.
              </div>
            </div>
          </div>
        ) : null}
        {query.data ? (
          roots.length ? (
            layout === 'list' ? (
              <ul className="org-tree">{roots.map((node) => renderNode(node, 0, new Set()))}</ul>
            ) : (
              <>
                {trees.length ? (
                  <div className="oc-scroll">
                    <ul className="oc">{trees.map((node) => renderChart(node, new Set()))}</ul>
                  </div>
                ) : null}
                {loners.filter((node) => !term || matches.has(node.id)).length ? (
                  <div className="oc-loners">
                    <h4>No reporting manager</h4>
                    <div className="oc-grid">
                      {loners.filter((node) => !term || matches.has(node.id)).map((node) => (
                        <div key={node.id}>{card(node, 0, false)}</div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            )
          ) : (
            <p className="mut" style={{ padding: 16 }}>
              {view === 'people' ? 'No employees yet. Set reporting managers on the employee form to build the chart.' : 'No positions yet.'}
            </p>
          )
        ) : null}
      </Card>
    </div>
  );
}
