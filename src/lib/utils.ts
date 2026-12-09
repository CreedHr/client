import type { Role, WidgetId, WidgetState } from '@/types';

/** Tiny classname joiner. */
export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export const uid = (prefix = 'r'): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

export const CHART_PALETTE = ['#2b9cf2', '#a78bfa', '#34d399', '#fb923c', '#f472b6', '#facc15'];

export const AVATAR_PALETTE = [
  '#2b9cf2',
  '#a78bfa',
  '#34d399',
  '#fb923c',
  '#f472b6',
  '#facc15',
  '#38bdf8',
  '#c084fc',
];

export const avatarColor = (seed: string): string => {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 9973;
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length] as string;
};

/** Status tone: success = green, danger = red, everything else = amber. */
const SUCCESS = new Set([
  'Active',
  'Present',
  'Paid',
  'Approved',
  'Signed',
  'Published',
  'Assigned',
  'Resolved',
  'Booked',
  'Reviewed',
  'Available',
  'Hired',
]);

const DANGER = new Set([
  'Absent',
  'Rejected',
  'Repair',
  'Closed',
  'Not Started',
  'Open',
  'Over limit',
]);

export type Tone = 'g' | 'y' | 'r';

export const toneFor = (status: string): Tone => {
  if (SUCCESS.has(status)) return 'g';
  if (DANGER.has(status)) return 'r';
  return 'y';
};

/** Indian rupees with Indian digit grouping (₹12,34,567); compact: ₹9.2k, ₹4.5L (lakh), ₹1.2Cr (crore). */
export const money = (value: number, compact = false): string => {
  if (compact) {
    const short = (n: number, unit: string) => `₹${n.toFixed(1).replace(/\.0$/, '')}${unit}`;
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (abs >= 10000000) return sign + short(abs / 10000000, 'Cr');
    if (abs >= 100000) return sign + short(abs / 100000, 'L');
    if (abs >= 1000) return sign + short(abs / 1000, 'k');
    return `${sign}₹${abs}`;
  }
  return value.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
};

export const num = (value: number): string => value.toLocaleString('en-IN');

/** Readable text colour for an accent background. */
export const contrastText = (hex: string): string => {
  const clean = hex.replace('#', '');
  const expand =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(expand.slice(0, 2), 16) / 255;
  const g = parseInt(expand.slice(2, 4), 16) / 255;
  const b = parseInt(expand.slice(4, 6), 16) / 255;
  const lin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminance > 0.6 ? '#111111' : '#ffffff';
};

export const todayISO = (): string => new Date().toISOString().slice(0, 10);

export const shortDate = (value: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export const monthLabel = (value: string): string => {
  const date = new Date(`${value}-01`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

export const DEFAULT_WIDGETS: WidgetState[] = [
  { id: 'kpi', span: 12, hidden: false },
  { id: 'pulse', span: 8, hidden: false },
  { id: 'approvals', span: 4, hidden: false },
  { id: 'attTrend', span: 8, hidden: false },
  { id: 'leaveType', span: 4, hidden: false },
  { id: 'payTrend', span: 8, hidden: false },
  { id: 'mix', span: 4, hidden: false },
  { id: 'flow', span: 6, hidden: false },
  { id: 'hiring', span: 6, hidden: false },
  { id: 'expense', span: 4, hidden: false },
  { id: 'rating', span: 4, hidden: false },
  { id: 'diversity', span: 4, hidden: false },
  { id: 'ai', span: 6, hidden: false },
  { id: 'assetMix', span: 6, hidden: false },
  { id: 'grow', span: 4, hidden: true },
  // extra charts ship switched off so the overview stays tidy until they are chosen
  { id: 'attr', span: 6, hidden: true },
  { id: 'attendance', span: 6, hidden: true },
  { id: 'leaveBal', span: 6, hidden: true },
  { id: 'deptBar', span: 6, hidden: true },
];

/** Widgets that draw a Chart.js canvas — these are capped so the grid never turns into a wall of charts. */
export const CHART_WIDGET_IDS: WidgetId[] = [
  'attTrend', 'leaveType', 'payTrend', 'flow', 'hiring', 'expense', 'rating', 'diversity', 'assetMix',
  'grow', 'mix', 'attr', 'attendance', 'leaveBal', 'deptBar',
];

export const MAX_VISIBLE_CHARTS = 12;

/** Chart.js runtime defaults — fonts and ticks follow the tokens. */
export const chartFont = (): string => {
  if (typeof window === 'undefined') return 'Plus Jakarta Sans, sans-serif';
  return getComputedStyle(document.documentElement).getPropertyValue('--ff').trim() || 'sans-serif';
};

export const mutedColor = (): string => {
  if (typeof window === 'undefined') return '#8b97b5';
  return getComputedStyle(document.documentElement).getPropertyValue('--mut').trim() || '#8b97b5';
};

export const accentColor = (): string => {
  if (typeof window === 'undefined') return '#2b9cf2';
  return getComputedStyle(document.documentElement).getPropertyValue('--ac').trim() || '#2b9cf2';
};

export const isSensitiveWidget = (id: string, role: Role): boolean =>
  role === 'Employee' && (id === 'mix' || id === 'attr');
