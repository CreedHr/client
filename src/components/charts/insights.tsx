import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ChartOptions, ChartType, ScriptableContext, TooltipItem } from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { Download, ImageDown } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useUiStore } from '@/store/ui';
import { accentColor, mutedColor } from '@/lib/utils';
import { downloadText } from '@/services/insights';
import '@/components/charts';   // registers the Chart.js controllers

export const PALETTE = ['#2b9cf2', '#a78bfa', '#34d399', '#fb923c', '#f472b6', '#22d3ee', '#facc15', '#94a3b8'];

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const font = () => getComputedStyle(document.documentElement).getPropertyValue('--ff').trim() || 'sans-serif';

/** Bars and points grow in one after another (staggered by index), lines draw left to right. */
const stagger = (step = 70) => ({
  duration: reduced() ? 0 : 1100,
  easing: 'easeOutQuart' as const,
  delay: (ctx: { type: string; mode: string; dataIndex: number; datasetIndex: number }) =>
    reduced() || ctx.type !== 'data' || ctx.mode !== 'default' ? 0 : ctx.dataIndex * step + ctx.datasetIndex * 140,
});

const tooltip = (format?: (v: number) => string) => ({
  backgroundColor: 'rgba(10,15,30,.95)',
  borderColor: '#2b9cf255',
  borderWidth: 1,
  titleColor: '#eaf0ff',
  bodyColor: '#c7d3ec',
  padding: 10,
  cornerRadius: 8,
  boxPadding: 4,
  titleFont: { family: font(), size: 12, weight: 600 as const },
  bodyFont: { family: font(), size: 12 },
  callbacks: format
    ? { label: (c: TooltipItem<ChartType>) => {
        const p = c.parsed as unknown;
        const v = typeof p === 'number' ? p : Number((p as { y?: number | null; x?: number | null }).y ?? (p as { x?: number | null }).x ?? 0);
        return `${c.dataset.label ? `${c.dataset.label}: ` : ''}${format(v)}`;
      } }
    : undefined,
});

const axes = (opts: { y?: (v: number) => string; stacked?: boolean; horizontal?: boolean; grid?: boolean; max?: number } = {}) => {
  const tick = { color: mutedColor(), font: { family: font(), size: 11 } };
  const value = {
    stacked: opts.stacked,
    beginAtZero: true,
    max: opts.max,
    border: { display: false },
    grid: { color: 'rgba(139,151,181,.14)', display: opts.grid !== false },
    ticks: { ...tick, maxTicksLimit: 5, callback: opts.y ? (v: string | number) => opts.y!(Number(v)) : undefined },
  };
  const cat = { stacked: opts.stacked, grid: { display: false }, border: { display: false }, ticks: { ...tick, maxRotation: 0, autoSkipPadding: 12 } };
  return opts.horizontal ? { x: value, y: cat } : { x: cat, y: value };
};

const gradient = (hex: string, alpha = 0.32) => (ctx: ScriptableContext<'line'>) => {
  const { ctx: c, chartArea } = ctx.chart;
  if (!chartArea) return 'transparent';
  const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
  g.addColorStop(0, hex + Math.round(alpha * 255).toString(16).padStart(2, '0'));
  g.addColorStop(1, hex + '00');
  return g;
};

/** Count from 0 to the target when the value first appears or changes. */
export function useCountUp(target: number, duration = 1200): number {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (reduced() || !Number.isFinite(target)) {
      setValue(target);
      return;
    }
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      setValue(begin + (target - begin) * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = target;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

export function CountUp({ value, format = (v) => Math.round(v).toLocaleString('en-IN') }: { value: number; format?: (v: number) => string }) {
  return <>{format(useCountUp(value))}</>;
}

/**
 * Card for a report chart: title, optional headline figure, the chart, a legend line, and
 * export buttons (PNG of the canvas, CSV of the rows behind it).
 */
export function ReportCard({
  title,
  figure,
  caption,
  rows,
  height = 220,
  legend,
  children,
  empty,
}: {
  title: string;
  figure?: ReactNode;
  caption?: ReactNode;
  rows?: (string | number | null)[][];
  height?: number;
  legend?: { label: string; color: string }[];
  children: ReactNode;
  empty?: string | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const png = () => {
    const canvas = box.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${slug}.png`;
    a.click();
  };
  const csv = () => rows && downloadText(`${slug}.csv`, rows.map((r) => r.map((c) => (c === null ? '' : /[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c))).join(',')).join('\n'));
  return (
    <Card
      title={title}
      className="report-card"
      action={
        <span className="rc-tools no-print">
          {rows && !empty ? (
            <button type="button" onClick={csv} title="Download CSV" aria-label={`Download ${title} as CSV`}>
              <Download size={13} />
            </button>
          ) : null}
          {!empty ? (
            <button type="button" onClick={png} title="Download image" aria-label={`Download ${title} as image`}>
              <ImageDown size={13} />
            </button>
          ) : null}
        </span>
      }
    >
      {figure !== undefined ? (
        <div className="rc-figure">
          <b>{figure}</b>
          {caption ? <small>{caption}</small> : null}
        </div>
      ) : null}
      <div className="chart-box" ref={box} style={{ height }}>
        {empty ? <p className="rc-empty">{empty}</p> : children}
      </div>
      {legend && !empty ? (
        <div className="chart-legend">
          {legend.map((l) => (
            <span key={l.label}>
              <i style={{ background: l.color }} /> {l.label}
            </span>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

/** Area line(s) with a gradient fill; optional bar series on a second axis. */
export function TrendChart({
  labels,
  series,
  bars,
  y,
  y2,
  max,
}: {
  labels: string[];
  series: { label: string; data: (number | null)[]; color?: string; dashed?: boolean }[];
  bars?: { label: string; data: number[]; color: string }[];
  y?: (v: number) => string;
  y2?: boolean;
  max?: number;
}) {
  useUiStore((s) => s.mode);
  const accent = accentColor();
  const options: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    animation: stagger(25),
    interaction: { intersect: false, mode: 'index' },
    plugins: { legend: { display: false }, tooltip: tooltip(y) },
    scales: {
      ...axes({ y, max }),
      ...(y2 ? { y1: { position: 'right' as const, beginAtZero: true, grid: { display: false }, border: { display: false }, ticks: { color: mutedColor(), maxTicksLimit: 4 } } } : {}),
    },
  };
  return (
    <Line
      options={options}
      data={{
        labels,
        datasets: [
          ...series.map((s, i) => {
            const color = s.color ?? (i === 0 ? accent : PALETTE[i % PALETTE.length]!);
            return {
              type: 'line' as const,
              label: s.label,
              data: s.data,
              borderColor: color,
              borderWidth: 2.4,
              borderDash: s.dashed ? [5, 4] : undefined,
              tension: 0.4,
              spanGaps: true,
              pointRadius: 0,
              pointHoverRadius: 5,
              pointHoverBackgroundColor: color,
              pointHoverBorderColor: '#fff',
              fill: i === 0,
              backgroundColor: gradient(color.startsWith('#') && color.length === 7 ? color : '#2b9cf2'),
              order: 1,
            };
          }),
          ...(bars ?? []).map((b) => ({ type: 'bar' as const, label: b.label, data: b.data, backgroundColor: b.color, borderRadius: 4, barPercentage: 0.6, maxBarThickness: labels.length > 14 ? 5 : 18, yAxisID: y2 ? 'y1' : 'y', order: 2 })),
        ] as never,
      }}
    />
  );
}

/** Grouped or stacked bars. */
export function BarsChart({
  labels,
  series,
  y,
  stacked,
  horizontal,
}: {
  labels: (string | number)[];
  series: { label: string; data: number[]; color?: string }[];
  y?: (v: number) => string;
  stacked?: boolean;
  horizontal?: boolean;
}) {
  useUiStore((s) => s.mode);
  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: horizontal ? 'y' : 'x',
    animation: stagger(),
    interaction: { intersect: false, mode: 'index' },
    plugins: { legend: { display: false }, tooltip: tooltip(y) },
    scales: axes({ y, stacked, horizontal }),
  };
  return (
    <Bar
      options={options}
      data={{
        labels: labels.map(String),
        datasets: series.map((s, i) => ({
          label: s.label,
          data: s.data,
          backgroundColor: s.color ?? PALETTE[i % PALETTE.length],
          hoverBackgroundColor: s.color ?? PALETTE[i % PALETTE.length],
          borderRadius: 6,
          borderSkipped: false,
          barPercentage: 0.72,
          categoryPercentage: 0.7,
          maxBarThickness: 34,
        })),
      }}
    />
  );
}

/** Funnel: horizontal bars, each one a different colour, with the conversion from the stage before. */
export function FunnelChart({ labels, data }: { labels: (string | number)[]; data: number[] }) {
  useUiStore((s) => s.mode);
  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y',
    animation: stagger(120),
    plugins: {
      legend: { display: false },
      tooltip: {
        ...tooltip(),
        callbacks: {
          label: (c) => {
            const prev = c.dataIndex > 0 ? data[c.dataIndex - 1] : null;
            const pct = prev ? ` · ${Math.round((Number(c.parsed.x) / prev) * 100)}% of ${labels[c.dataIndex - 1]}` : '';
            return `${c.parsed.x} candidates${pct}`;
          },
        },
      },
    },
    scales: axes({ horizontal: true, grid: false }),
  };
  return (
    <Bar
      options={options}
      data={{
        labels: labels.map(String),
        datasets: [{ label: 'Candidates', data, backgroundColor: data.map((_, i) => PALETTE[i % PALETTE.length]), borderRadius: 8, borderSkipped: false, barPercentage: 0.82 }],
      }}
    />
  );
}

/** Doughnut that spins in, with the total in the middle. */
export function DonutChart({ labels, data, center, format }: { labels: (string | number)[]; data: number[]; center?: ReactNode; format?: (v: number) => string }) {
  useUiStore((s) => s.mode);
  const options: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '70%',
    animation: { animateRotate: !reduced(), animateScale: !reduced(), duration: reduced() ? 0 : 1300, easing: 'easeOutQuart' },
    plugins: { legend: { display: false }, tooltip: tooltip(format) },
  };
  return (
    <div className="donut-fill">
      <Doughnut
        options={options}
        data={{
          labels: labels.map(String),
          datasets: [{ data, backgroundColor: data.map((_, i) => PALETTE[i % PALETTE.length]), borderWidth: 0, spacing: 2, borderRadius: 4, hoverOffset: 8 }],
        }}
      />
      {center ? <div className="donut-center">{center}</div> : null}
    </div>
  );
}
