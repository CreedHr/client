import { buildXlsx, type Cell, type Sheet } from '@/lib/xlsx';
import type { Insights } from '@/services/insights';

const RATING_LABEL: Record<string, string> = { '1': 'Needs improvement', '2': 'Below expectations', '3': 'Meets expectations', '4': 'Exceeds expectations', '5': 'Outstanding' };
const sum = (a: (number | null | undefined)[]) => a.reduce<number>((s, v) => s + (v ?? 0), 0);
const share = (v: number, total: number) => (total ? v / total : 0);
const h = (v: string): Cell => ({ v, s: 'header' });
const money = (v: number | null | undefined): Cell => ({ v: v ?? 0, s: 'money' });
const pct = (v: number | null | undefined): Cell => (v === null || v === undefined ? '' : { v, s: 'pct' });
const int = (v: number | null | undefined): Cell => ({ v: v ?? 0, s: 'int' });
const fmtDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const weekday = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long' });

/** Title block every sheet starts with: sheet title, one-line explanation, blank row. */
const head = (title: string, about: string, cols: number): { rows: Cell[][]; merges: string[] } => ({
  rows: [[{ v: title, s: 'title' }], [{ v: about, s: 'note' }], []],
  merges: [`A2:${String.fromCharCode(64 + Math.max(cols, 2))}2`],
});

/** A sheet with a title, an explanation, one table (header + rows) and an optional total row. */
function tableSheet(name: string, about: string, header: string[], body: Cell[][], opts: { widths?: number[]; total?: Cell[]; notes?: string[] } = {}): Sheet {
  const top = head(name, about, header.length);
  const rows: Cell[][] = [...top.rows, header.map(h), ...body];
  if (opts.total) rows.push(opts.total);
  const lastCol = String.fromCharCode(64 + Math.max(header.length, 2));
  const noteMerges: string[] = [];
  if (opts.notes?.length) {
    rows.push([]);
    for (const n of opts.notes) {
      rows.push([{ v: n, s: 'muted' }]);
      noteMerges.push(`A${rows.length}:${lastCol}${rows.length}`);
    }
  }
  return {
    name,
    rows,
    widths: opts.widths ?? header.map((c) => Math.max(14, c.length + 4)),
    freezeRows: 4,
    filter: body.length ? { header: 3, last: 3 + body.length, cols: header.length } : undefined,
    merges: [...top.merges, ...noteMerges],
  };
}

export interface ReportContext {
  department?: string;
  branch?: string;
}

/** Workbook for "Export Excel": a summary of key figures, then one readable sheet per topic. */
export function buildHrReport(d: Insights, ctx: ReportContext = {}): { blob: Blob; fileName: string } {
  const sheets: Sheet[] = [];
  const generated = new Date(d.generatedAt ?? Date.now());
  const first = d.monthKeys?.[0];
  const last = d.monthKeys?.[d.monthKeys.length - 1];
  const period = first && last
    ? `${new Date(`${first}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} – ${new Date(`${last}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}`
    : `Last ${d.months} months`;

  // ---------------------------------------------------------------- Summary
  const kf: Cell[][] = [];
  const add = (metric: string, value: Cell, meaning: string) => kf.push([{ v: metric, s: 'label' }, value, { v: meaning, s: 'wrap' }]);
  const w = d.workforce;
  const a = d.attendance;
  if (w) {
    add('Headcount (end of period)', int(w.headcount[w.headcount.length - 1]), 'Active employees on the last day of the period.');
    add('New joiners', int(sum(w.joiners)), `Employees who joined during the ${d.months} months.`);
    add('Exits', int(sum(w.exits)), 'Employees whose last working day fell in the period (resignations, terminations, retirements).');
    add('Attrition rate (annualised)', pct(w.attrition / 100), 'Exits ÷ average headcount, scaled to a full year. Under 10–12 % is generally healthy.');
  }
  if (a) {
    const working = a.presentRate.filter((v, i) => v !== null && !a.offDay?.[i]);
    add('Average attendance (working days, last 30 days)', pct(working.length ? sum(working) / working.length / 100 : null), 'Share of employees present on an average working day. Weekends and holidays are left out.');
    add('Late arrivals (last 30 days)', int(sum(a.late)), 'Check-ins after shift start + grace time.');
  }
  if (d.leave) add('Leave days taken', { v: d.leave.total, s: 'dec' }, 'Approved leave days that started in the period, all leave types.');
  if (d.payroll) {
    add('Gross salary paid', money(sum(d.payroll.gross)), 'Total earnings before deductions, all processed payroll runs in the period.');
    add('Net salary paid', money(sum(d.payroll.net)), 'Take-home pay credited to employees.');
    add('Total employer cost', money(d.payroll.total), 'Gross pay plus employer PF, ESIC and LWF contributions: what payroll actually costs the company.');
  }
  if (d.expenses) add('Expenses claimed', money(d.expenses.total), 'Submitted and approved expense claims (drafts and rejected claims excluded).');
  if (d.hiring) {
    const top = d.hiring.data[0] ?? 0;
    const hired = d.hiring.data[d.hiring.data.length - 1] ?? 0;
    add('Candidates in pipeline', int(top), 'Candidates who applied in the period.');
    add('Applicant-to-hire rate', pct(top ? hired / top : null), 'Share of applicants who were hired.');
  }
  if (d.ratings && d.ratings.reviews) {
    const avg = d.ratings.data.reduce((s, n, i) => s + n * (i + 1), 0) / d.ratings.reviews;
    add('Average performance rating', { v: Math.round(avg * 100) / 100, s: 'dec' }, `Average final rating (1–5) across ${d.ratings.reviews} completed appraisals.`);
  }
  if (d.assets) add('Company assets', int(sum(d.assets.data)), `Registered assets, purchase value ₹${Math.round(d.assets.value).toLocaleString('en-IN')}.`);
  if (d.pending) add('Requests waiting for approval', int(sum(d.pending.map((p) => p.count))), 'Leave, attendance corrections, claims, trips and asset requests not yet decided. See the "Pending approvals" sheet.');

  const summaryRows: Cell[][] = [
    [{ v: `HR Report — ${d.company ?? 'Company'}`, s: 'title' }],
    [{ v: 'Period', s: 'label' }, period],
    [{ v: 'Department', s: 'label' }, ctx.department || 'All departments'],
    [{ v: 'Branch', s: 'label' }, ctx.branch || 'All branches'],
    [{ v: 'Employees covered', s: 'label' }, int(d.people)],
    [{ v: 'Generated on', s: 'label' }, generated.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })],
    [],
    [h('Key figure'), h('Value'), h('What it means')],
    ...kf,
    [],
    [{ v: 'Each topic has its own sheet (tabs at the bottom). Amounts are in Indian rupees. Figures only include what your role is allowed to see.', s: 'muted' }],
  ];
  sheets.push({ name: 'Summary', rows: summaryRows, widths: [44, 22, 80], merges: ['A1:C1', `A${summaryRows.length}:C${summaryRows.length}`] });

  // ---------------------------------------------------------------- Monthly trend (one row per month)
  if (d.monthKeys?.length && (w || d.leave || d.payroll || d.expenses)) {
    const cols: { title: string; values: (number | null)[]; cell: (v: number | null) => Cell; total?: 'sum' | 'last' }[] = [];
    if (w) {
      cols.push({ title: 'Headcount', values: w.headcount, cell: int, total: 'last' });
      cols.push({ title: 'Joiners', values: w.joiners, cell: int, total: 'sum' });
      cols.push({ title: 'Exits', values: w.exits, cell: int, total: 'sum' });
    }
    if (d.leave) cols.push({ title: 'Leave days', values: d.leave.byMonth, cell: (v) => ({ v: v ?? 0, s: 'dec' }), total: 'sum' });
    if (d.payroll) {
      cols.push({ title: 'Gross pay (₹)', values: d.payroll.gross, cell: money, total: 'sum' });
      cols.push({ title: 'Net pay (₹)', values: d.payroll.net, cell: money, total: 'sum' });
      cols.push({ title: 'Employer cost (₹)', values: d.payroll.employerCost, cell: money, total: 'sum' });
    }
    if (d.expenses) cols.push({ title: 'Expenses (₹)', values: d.expenses.byMonth, cell: money, total: 'sum' });
    const body = d.monthKeys.map((k, i) => [
      new Date(`${k}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) as Cell,
      ...cols.map((c) => c.cell(c.values[i] ?? 0)),
    ]);
    const total: Cell[] = [{ v: 'Total / latest', s: 'bold' }, ...cols.map((c) => {
      const v = c.total === 'last' ? (c.values[c.values.length - 1] ?? 0) : sum(c.values);
      return { v, s: c.title.includes('₹') ? 'boldMoney' : 'boldInt' } as Cell;
    })];
    sheets.push(tableSheet('Monthly trend', 'One row per month. Headcount is the number of employees at month end; the total row shows the latest headcount and the sum of everything else.',
      ['Month', ...cols.map((c) => c.title)], body, { total, widths: [20, ...cols.map((c) => (c.title.includes('₹') ? 18 : 13))] }));
  }

  // ---------------------------------------------------------------- Attendance, day by day
  if (a) {
    const body = a.labels.map((label, i) => {
      const iso = a.dates?.[i];
      const off = a.offDay?.[i];
      const rate = a.presentRate[i];
      const note = off ? 'Weekend / holiday' : rate === null ? 'No attendance recorded' : rate < 75 ? 'Low attendance — check absences' : '';
      return [iso ? fmtDate(iso) : label, iso ? weekday(iso) : '', off ? '' : pct(rate === null ? null : rate / 100), int(a.late[i]), a.avgHours[i] === null ? '' : { v: a.avgHours[i], s: 'dec' }, note] as Cell[];
    });
    sheets.push(tableSheet('Attendance (30 days)', 'Daily attendance for the last 30 days. Present % = employees who checked in ÷ employees expected to work that day.',
      ['Date', 'Day', 'Present %', 'Late arrivals', 'Average hours worked', 'Note'], body,
      { widths: [14, 12, 12, 14, 20, 34], total: [{ v: 'Total late arrivals', s: 'bold' }, { v: '', s: 'bold' }, { v: '', s: 'bold' }, { v: sum(a.late), s: 'boldInt' }, { v: '', s: 'bold' }, { v: '', s: 'bold' }] }));
  }

  // ---------------------------------------------------------------- Leave by type
  if (d.leave) {
    const t = d.leave.byType;
    const total = sum(t.data);
    sheets.push(tableSheet('Leave by type', `Approved leave days by leave type for ${period}.`, ['Leave type', 'Days taken', 'Share of all leave'],
      t.labels.map((l, i) => [String(l), { v: t.data[i] ?? 0, s: 'dec' }, pct(share(t.data[i] ?? 0, total))]),
      { widths: [28, 14, 18], total: [{ v: 'Total', s: 'bold' }, { v: total, s: 'boldInt' }, { v: total ? 1 : 0, s: 'boldPct' }] }));
  }

  // ---------------------------------------------------------------- Payroll & statutory
  if (d.payroll) {
    const s = d.payroll.statutory;
    const meaning: Record<string, string> = {
      PF: 'Provident Fund — employee + employer share (EPF + EPS)',
      ESIC: 'Employees’ State Insurance — employee + employer share',
      PT: 'Professional Tax deducted (state law)',
      TDS: 'Income tax deducted at source',
    };
    sheets.push(tableSheet('Statutory dues', `Statutory amounts from payroll processed in ${period}. Use these figures to cross-check challans and returns.`,
      ['Item', 'What it is', 'Amount (₹)'],
      s.labels.map((l, i) => [String(l), { v: meaning[String(l)] ?? '', s: 'wrap' }, money(s.data[i])]),
      { widths: [10, 56, 18], total: [{ v: 'Total', s: 'bold' }, { v: '', s: 'bold' }, { v: sum(s.data), s: 'boldMoney' }],
        notes: sum(s.data) ? [] : ['No statutory split is available — payroll in this period was processed with the older payroll engine.'] }));
  }

  // ---------------------------------------------------------------- Expenses by category
  if (d.expenses) {
    const c = d.expenses.byCategory;
    const total = sum(c.data);
    sheets.push(tableSheet('Expenses by category', `Expense claims by category for ${period} (approved amount where approved, otherwise the claimed amount).`,
      ['Category', 'Amount (₹)', 'Share of total'],
      c.labels.map((l, i) => [String(l), money(c.data[i]), pct(share(c.data[i] ?? 0, total))]),
      { widths: [30, 18, 16], total: [{ v: 'Total', s: 'bold' }, { v: total, s: 'boldMoney' }, { v: total ? 1 : 0, s: 'boldPct' }] }));
  }

  // ---------------------------------------------------------------- Hiring funnel
  if (d.hiring) {
    const top = d.hiring.data[0] ?? 0;
    sheets.push(tableSheet('Hiring funnel', 'Candidates who reached each stage (someone at Offer has also passed Screening and Interview).',
      ['Stage', 'Candidates', '% of all applicants', 'Moved on from previous stage'],
      d.hiring.labels.map((l, i) => {
        const prev = i > 0 ? (d.hiring!.data[i - 1] ?? 0) : null;
        return [String(l), int(d.hiring!.data[i]), pct(share(d.hiring!.data[i] ?? 0, top)), prev === null ? '—' : pct(share(d.hiring!.data[i] ?? 0, prev))];
      }),
      { widths: [16, 14, 20, 30], notes: [`${d.hiring.rejected} candidate(s) were rejected in this period.`] }));
  }

  // ---------------------------------------------------------------- Workforce mix
  if (w) {
    const gt = sum(w.gender.data);
    const at = sum(w.age.data);
    const top = head('Workforce mix', 'Gender and age profile of the employees covered by this report.', 3);
    const rows: Cell[][] = [
      ...top.rows,
      [h('Gender'), h('Employees'), h('Share')],
      ...w.gender.labels.map((l, i) => [String(l), int(w.gender.data[i]), pct(share(w.gender.data[i] ?? 0, gt))] as Cell[]),
      [{ v: 'Total', s: 'bold' }, { v: gt, s: 'boldInt' }, { v: gt ? 1 : 0, s: 'boldPct' }],
      [],
      [h('Age band'), h('Employees'), h('Share')],
      ...w.age.labels.map((l, i) => [String(l), int(w.age.data[i]), pct(share(w.age.data[i] ?? 0, at))] as Cell[]),
      [{ v: 'Total with date of birth', s: 'bold' }, { v: at, s: 'boldInt' }, { v: at ? 1 : 0, s: 'boldPct' }],
    ];
    sheets.push({ name: 'Workforce mix', rows, widths: [26, 14, 12], merges: top.merges });
  }

  // ---------------------------------------------------------------- Performance ratings
  if (d.ratings) {
    const r = d.ratings;
    sheets.push(tableSheet('Performance ratings', 'How completed appraisals are spread across the 1–5 rating scale.',
      ['Rating', 'Meaning', 'Employees', 'Share'],
      r.labels.map((l, i) => [{ v: Number(l), s: 'int' }, RATING_LABEL[String(l)] ?? '', int(r.data[i]), pct(share(r.data[i] ?? 0, r.reviews))]),
      { widths: [10, 26, 12, 10], total: [{ v: 'Total', s: 'bold' }, { v: '', s: 'bold' }, { v: r.reviews, s: 'boldInt' }, { v: r.reviews ? 1 : 0, s: 'boldPct' }] }));
  }

  // ---------------------------------------------------------------- Assets
  if (d.assets) {
    const t = sum(d.assets.data);
    sheets.push(tableSheet('Assets', `Company assets by status. Total purchase value ₹${Math.round(d.assets.value).toLocaleString('en-IN')}.`,
      ['Status', 'Assets', 'Share'],
      d.assets.labels.map((l, i) => [String(l), int(d.assets!.data[i]), pct(share(d.assets!.data[i] ?? 0, t))]),
      { widths: [24, 12, 10], total: [{ v: 'Total', s: 'bold' }, { v: t, s: 'boldInt' }, { v: t ? 1 : 0, s: 'boldPct' }] }));
  }

  // ---------------------------------------------------------------- Pending approvals
  if (d.pending) {
    const where = (path: string) => `${window.location.origin}${path}`;
    sheets.push(tableSheet('Pending approvals', `Requests waiting for a decision on ${fmtDate(generated.toISOString().slice(0, 10))}.`,
      ['Request type', 'Waiting', 'Where to act'],
      d.pending.map((p) => [p.label, int(p.count), where(p.path)]),
      { widths: [28, 10, 50], total: [{ v: 'Total', s: 'bold' }, { v: sum(d.pending.map((p) => p.count)), s: 'boldInt' }, { v: '', s: 'bold' }] }));
  }

  const slug = (d.company ?? 'company').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return {
    blob: buildXlsx(sheets, { title: `HR Report — ${d.company ?? ''} — ${period}`, author: d.company ?? 'HRMS' }),
    fileName: `hr-report-${slug || 'company'}-${generated.toISOString().slice(0, 10)}.xlsx`,
  };
}
