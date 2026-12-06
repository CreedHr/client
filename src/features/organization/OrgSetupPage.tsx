import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { SkeletonRows } from '@/components/ui/states';
import { errorMessage, http } from '@/lib/http';
import { MODULES } from '@/features/modules/registry';
import type { ModuleKey } from '@/types';

interface Overview {
  masters: { key: ModuleKey; title: string; total: number; active: number | null }[];
  checks: { key: string; label: string; done: number; total: number | null }[];
}

/** Single dashboard for every company master: counts, links and a setup checklist. */
export default function OrgSetupPage() {
  const query = useQuery<Overview>({ queryKey: ['organization-overview'], queryFn: () => http.get('/organization/overview') });
  const data = query.data;

  return (
    <div>
      <PageHeader title="Organization Setup" subtitle="Legal entities, locations, structure, job architecture and employment rules in one place." />
      {query.isLoading ? <SkeletonRows rows={6} cols={4} /> : null}
      {query.error ? <p className="mut">{errorMessage(query.error)}</p> : null}
      {data ? (
        <>
          {data.checks.length ? (
            <div className="stats-strip">
              {data.checks.map((check) => {
                const pct = check.total ? Math.round((check.done / check.total) * 100) : null;
                return (
                  <div key={check.key}>
                    <small>{check.label}</small>
                    <b>{check.total === null ? check.done : `${check.done} / ${check.total}`}</b>
                    {pct !== null ? (
                      <div className={`meter${pct < 50 ? ' over' : pct < 100 ? ' warn' : ''}`} aria-label={`${pct}%`}>
                        <i style={{ width: `${pct}%` }} />
                      </div>
                    ) : (
                      <em>across active positions</em>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
          <div className="org-masters">
            {data.masters.map((master) => {
              const config = MODULES[master.key];
              if (!config) return null;
              const Icon = config.icon;
              return (
                <Card key={master.key} className="org-master">
                  <div className="org-master-head">
                    <span className="org-master-icon">
                      <Icon size={16} />
                    </span>
                    <div>
                      <b>{master.title}</b>
                      <p className="mut">{config.description}</p>
                    </div>
                  </div>
                  <div className="org-master-foot">
                    <span className="mono">
                      {master.total}
                      {master.active !== null && master.active !== master.total ? <span className="mut"> · {master.active} active</span> : null}
                    </span>
                    <Link to={config.path}>
                      Open <ArrowRight size={13} />
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
