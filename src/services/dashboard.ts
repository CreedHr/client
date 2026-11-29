import { useQuery } from '@tanstack/react-query';
import { http, USE_MOCKS } from '@/lib/http';
import { DEPARTMENTS, ENGAGEMENT, GROWTH, INSIGHTS, KPIS, LEAVE_BALANCE, PULSE, TENURE } from '@/mocks/dashboard';
import type { Kpi } from '@/types';

export interface DashboardData {
  pulse: { rate: number; checkedIn: number; total: number; late: number; onLeave: number; absent: number };
  kpis: Kpi[];
  growth: { labels: string[]; data: number[] };
  departments: { labels: string[]; data: number[] };
  tenure: { labels: string[]; exits: number[]; risk?: number[] };
  leaveBalance: { type: string; left: number; total: number }[];
  insights: { tag: 'Risk' | 'Cost' | 'Win'; title: string; body: string }[];
  /** engagement has no backend source yet — always sample data */
  engagement: typeof ENGAGEMENT;
  live: boolean;
}

const MOCK: DashboardData = {
  pulse: PULSE,
  kpis: KPIS,
  growth: GROWTH,
  departments: DEPARTMENTS,
  tenure: TENURE,
  leaveBalance: LEAVE_BALANCE,
  insights: INSIGHTS,
  engagement: ENGAGEMENT,
  live: false,
};

type ApiDashboard = Omit<DashboardData, 'insights' | 'engagement' | 'live'>;

/** Rule-based highlights from live numbers (replaces the demo's canned "AI insights"). */
const insightsFrom = (d: ApiDashboard): DashboardData['insights'] => {
  const out: DashboardData['insights'] = [];
  if (d.pulse.total === 0) {
    return [{ tag: 'Win', title: 'Workspace ready', body: 'Add employees to start tracking attendance and leave' }];
  }
  if (d.pulse.late > 0) {
    out.push({ tag: 'Risk', title: `${d.pulse.late} late arrival${d.pulse.late === 1 ? '' : 's'} today`, body: 'Check shifts and grace periods' });
  }
  if (d.pulse.absent > 0) {
    out.push({ tag: 'Cost', title: `${d.pulse.absent} not checked in`, body: `${d.pulse.rate}% check-in rate so far today` });
  }
  const exits = d.tenure.exits.reduce((sum, n) => sum + n, 0);
  if (exits > 0) {
    out.push({ tag: 'Risk', title: `${exits} exit${exits === 1 ? '' : 's'} in 12 months`, body: 'See attrition by tenure below' });
  }
  if (out.length === 0) out.push({ tag: 'Win', title: 'Full attendance', body: 'Everyone has checked in today' });
  return out.slice(0, 3);
};

export function useDashboardData(): { data: DashboardData; isLoading: boolean } {
  const query = useQuery<ApiDashboard>({
    queryKey: ['dashboard'],
    queryFn: () => http.get<ApiDashboard>('/dashboard'),
    enabled: !USE_MOCKS,
    staleTime: 30_000,
  });
  if (USE_MOCKS) return { data: MOCK, isLoading: false };
  if (!query.data) {
    return {
      data: {
        ...MOCK,
        pulse: { rate: 0, checkedIn: 0, total: 0, late: 0, onLeave: 0, absent: 0 },
        kpis: MOCK.kpis.map((kpi) => ({ ...kpi, value: '—', delta: '' })),
        growth: { labels: [], data: [] },
        departments: { labels: [], data: [] },
        tenure: { labels: [], exits: [] },
        leaveBalance: [],
        insights: [],
        live: true,
      },
      isLoading: query.isLoading,
    };
  }
  return {
    data: { ...query.data, insights: insightsFrom(query.data), engagement: ENGAGEMENT, live: true },
    isLoading: false,
  };
}
