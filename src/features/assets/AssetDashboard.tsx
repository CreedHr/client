import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';

interface Dashboard {
  total: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  cost: number;
  bookValue: number;
  unacknowledged: number;
  openRequests: number;
  openDamages: number;
  unverified: number;
  overdue: { asset: string; code: string | null; holder: string; due: string; days: number }[];
  expiring: { asset: string; code: string | null; what: string; date: string; expired: boolean }[];
}

const REPORTS: [string, string][] = [
  ['register', 'Asset register'], ['allocations', 'Allocations'], ['overdue', 'Overdue returns'], ['expiring', 'Expiring / due'],
  ['depreciation', 'Depreciation'], ['damages', 'Damage & loss'], ['verification', 'Verification'],
];

const inr = (v: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v);
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

/** Assets page (asset team): inventory, value, overdue returns, expiries and compliance reports. */
export function AssetDashboard() {
  const { push } = useToast();
  const { role } = usePermissions();
  const query = useQuery<Dashboard>({ queryKey: ['asset-dashboard'], queryFn: () => http.get('/assets/dashboard'), enabled: role !== 'Employee', retry: false });
  const d = query.data;
  if (role === 'Employee' || query.error || !d) return null;

  return (
    <>
      <div className="stats-strip" style={{ marginBottom: 12 }}>
        <div><small>Assets</small><b>{d.total}</b></div>
        <div><small>Cost</small><b>{inr(d.cost)}</b></div>
        <div><small>Book value</small><b>{inr(d.bookValue)}</b></div>
        <div><small>Assigned</small><b>{d.byStatus.assigned ?? 0}</b></div>
        <div><small>Available</small><b>{d.byStatus.available ?? 0}</b></div>
        <div><small>Open requests</small><b>{d.openRequests}</b></div>
        <div><small>Open damage reports</small><b>{d.openDamages}</b></div>
        <div><small>Not verified in 12 months</small><b>{d.unverified}</b></div>
      </div>
      <div className="extras two">
        <Card title={`Overdue returns · ${d.overdue.length}`}>
          {d.overdue.length ? (
            <ul style={{ fontSize: 12.5, margin: 0, paddingLeft: 18 }}>
              {d.overdue.slice(0, 8).map((o, i) => (
                <li key={i} className="err">{o.asset}{o.code ? ` (${o.code})` : ''} — {o.holder}, due {day(o.due)} · {o.days} day(s) late</li>
              ))}
            </ul>
          ) : <p className="mut" style={{ fontSize: 12.5 }}>Nothing overdue.</p>}
          {d.unacknowledged ? <p className="mut" style={{ fontSize: 12 }}>{d.unacknowledged} allocation(s) not yet acknowledged by the holder.</p> : null}
        </Card>
        <Card title={`Warranty, AMC, insurance & service · ${d.expiring.length}`}>
          {d.expiring.length ? (
            <ul style={{ fontSize: 12.5, margin: 0, paddingLeft: 18 }}>
              {d.expiring.slice(0, 8).map((x, i) => (
                <li key={i} className={x.expired ? 'err' : ''}>{x.what} — {x.asset}{x.code ? ` (${x.code})` : ''}: {day(x.date)}{x.expired ? ' (expired / overdue)' : ''}</li>
              ))}
            </ul>
          ) : <p className="mut" style={{ fontSize: 12.5 }}>Nothing due in the next 30 days.</p>}
        </Card>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '4px 0 12px' }}>
        {REPORTS.map(([type, label]) => (
          <Button key={type} size="sm" variant="ghost" icon={<Download size={13} />}
            onClick={() => http.download(`/assets/reports/${type}`, `assets-${type}.csv`).catch((error) => push(errorMessage(error), 'error'))}>
            {label}
          </Button>
        ))}
      </div>
    </>
  );
}
