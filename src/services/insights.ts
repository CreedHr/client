import { useQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { http, USE_MOCKS } from '@/lib/http';

type Series = { labels: (string | number)[]; data: number[] };

/** GET /dashboard/insights — each section is present only when the caller may see it. */
export interface Insights {
  months: number;
  labels: string[];
  /** YYYY-MM for each label */
  monthKeys?: string[];
  company?: string | null;
  generatedAt?: string;
  people: number;
  filters: { departments: { id: number; name: string }[]; branches: { id: number; name: string }[] };
  attendance?: { labels: string[]; dates?: string[]; offDay?: boolean[]; presentRate: (number | null)[]; late: number[]; avgHours: (number | null)[]; average: number | null };
  leave?: { byType: Series; byMonth: number[]; total: number };
  workforce?: { joiners: number[]; exits: number[]; headcount: number[]; attrition: number; gender: Series; age: Series };
  payroll?: { gross: number[]; net: number[]; employerCost: number[]; statutory: Series; total: number };
  expenses?: { byCategory: Series; byMonth: number[]; total: number };
  hiring?: Series & { rejected: number };
  ratings?: Series & { reviews: number };
  assets?: Series & { value: number };
  pending?: { key: string; label: string; count: number; path: string }[];
}

export interface InsightFilters {
  months: 3 | 6 | 12;
  department: string;
  branch: string;
}

export const useInsightFilters = create<InsightFilters & { set: (patch: Partial<InsightFilters>) => void }>((set) => ({
  months: 6,
  department: '',
  branch: '',
  set: (patch) => set(patch),
}));

const monthLabels = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (n - 1 - i));
    return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
  });

/** Demo numbers for the mock (no backend) mode. */
const mock = (months: number): Insights => {
  const wave = (base: number, amp: number, n = months) => Array.from({ length: n }, (_, i) => Math.round(base + amp * Math.sin(i / 1.6) + i * amp * 0.15));
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (29 - i));
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  });
  const isoDays = Array.from({ length: 30 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (29 - i));
    return d.toISOString().slice(0, 10);
  });
  const monthKeys = Array.from({ length: months }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (months - 1 - i));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  return {
    months,
    labels: monthLabels(months),
    monthKeys,
    company: 'Demo Company',
    generatedAt: new Date().toISOString(),
    people: 248,
    filters: { departments: [{ id: 1, name: 'Engineering' }, { id: 2, name: 'Sales' }], branches: [{ id: 1, name: 'Bengaluru' }] },
    attendance: { labels: days, dates: isoDays, offDay: isoDays.map((d) => [0, 6].includes(new Date(d).getDay())), presentRate: wave(91, 4, 30), late: wave(6, 3, 30), avgHours: wave(8, 1, 30), average: 91.4 },
    leave: { byType: { labels: ['Casual', 'Sick', 'Earned', 'Comp-off'], data: [64, 41, 88, 12] }, byMonth: wave(30, 10), total: 205 },
    workforce: {
      joiners: wave(9, 4), exits: wave(4, 2), headcount: wave(230, 8), attrition: 11.8,
      gender: { labels: ['Female', 'Male', 'Not stated'], data: [104, 138, 6] },
      age: { labels: ['< 25', '25–34', '35–44', '45+'], data: [38, 121, 63, 26] },
    },
    payroll: {
      gross: wave(15400000, 600000), net: wave(12900000, 500000), employerCost: wave(17100000, 650000),
      statutory: { labels: ['PF', 'ESIC', 'PT', 'TDS'], data: [1820000, 210000, 49600, 2650000] }, total: 102600000,
    },
    expenses: { byCategory: { labels: ['Hotel', 'Flights', 'Meals', 'Local conveyance', 'Other'], data: [420000, 610000, 98000, 76000, 41000] }, byMonth: wave(200000, 60000), total: 1245000 },
    hiring: { labels: ['New', 'Screening', 'Interview', 'Offer', 'Hired'], data: [420, 188, 74, 22, 17], rejected: 96 },
    ratings: { labels: ['1', '2', '3', '4', '5'], data: [4, 19, 112, 81, 21], reviews: 237 },
    assets: { labels: ['Assigned', 'Available', 'Under Maintenance'], data: [214, 37, 9], value: 18400000 },
    pending: [
      { key: 'leave', label: 'Leave requests', count: 12, path: '/leave' },
      { key: 'attendanceRegularizations', label: 'Attendance corrections', count: 5, path: '/attendance-regularizations' },
      { key: 'expenseClaims', label: 'Expense claims', count: 8, path: '/expense-claims' },
    ],
  };
};

export function useInsights() {
  const { months, department, branch } = useInsightFilters();
  return useQuery<Insights>({
    queryKey: ['dashboard', 'insights', months, department, branch],
    queryFn: () => {
      if (USE_MOCKS) return Promise.resolve(mock(months));
      const q = new URLSearchParams({ months: String(months) });
      if (department) q.set('department', department);
      if (branch) q.set('branch', branch);
      return http.get<Insights>(`/dashboard/insights?${q.toString()}`);
    },
    staleTime: 60_000,
    placeholderData: (previous) => previous,
  });
}

export function downloadText(name: string, text: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
