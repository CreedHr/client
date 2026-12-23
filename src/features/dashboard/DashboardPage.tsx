import { useMemo } from 'react';
import { SetupChecklist } from '@/features/dashboard/SetupChecklist';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronLeft, ChevronRight, FileDown, Pencil, Printer, Settings, X } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { ClockCard } from '@/features/attendance/ClockCard';
import { AnnouncementsCard } from '@/features/dashboard/AnnouncementsCard';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { useLayoutStore } from '@/store/layout';
import { useUiStore } from '@/store/ui';
import { usePermissions } from '@/hooks/usePermissions';
import { useCurrentUserName } from '@/store/auth';

const greetingFor = (now: Date): string =>
  now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';
import { CHART_WIDGET_IDS, isSensitiveWidget, MAX_VISIBLE_CHARTS } from '@/lib/utils';
import { strings } from '@/lib/strings';
import type { WidgetId, WidgetState } from '@/types';
import {
  AiWidget,
  AttendanceWidget,
  AttritionWidget,
  DeptBarWidget,
  GrowthWidget,
  KpiStrip,
  LeaveWidget,
  MixWidget,
  PulseWidget,
} from '@/features/dashboard/widgets';
import {
  ApprovalsWidget,
  AssetMixWidget,
  AttendanceTrendWidget,
  DiversityWidget,
  ExpenseWidget,
  FlowWidget,
  HiringWidget,
  INSIGHT_SECTION,
  LeaveTypeWidget,
  PayrollTrendWidget,
  RatingWidget,
} from '@/features/dashboard/insightWidgets';
import { useInsightFilters, useInsights } from '@/services/insights';
import { buildHrReport } from '@/features/dashboard/hrReport';

const TITLES: Record<WidgetId, string> = {
  pulse: 'Workforce pulse',
  ai: 'Highlights',
  kpi: 'Key metrics',
  grow: 'Headcount growth',
  mix: 'Department mix',
  attr: 'Attrition by tenure',
  attendance: 'Attendance today',
  leaveBal: 'Leave balance',
  deptBar: 'Headcount by department',
  attTrend: 'Attendance trend (30 days)',
  approvals: 'Waiting for approval',
  leaveType: 'Leave taken by type',
  payTrend: 'Payroll cost',
  flow: 'Joiners, exits & headcount',
  hiring: 'Hiring funnel',
  expense: 'Expenses by category',
  rating: 'Performance ratings',
  diversity: 'Gender & age mix',
  assetMix: 'Assets by status',
};

const renderWidget = (id: WidgetId) => {
  switch (id) {
    case 'pulse':
      return <PulseWidget />;
    case 'ai':
      return <AiWidget />;
    case 'kpi':
      return <KpiStrip />;
    case 'grow':
      return <GrowthWidget />;
    case 'mix':
      return <MixWidget />;
    case 'attr':
      return <AttritionWidget />;
    case 'attendance':
      return <AttendanceWidget />;
    case 'leaveBal':
      return <LeaveWidget />;
    case 'deptBar':
      return <DeptBarWidget />;
    case 'attTrend':
      return <AttendanceTrendWidget />;
    case 'approvals':
      return <ApprovalsWidget />;
    case 'leaveType':
      return <LeaveTypeWidget />;
    case 'payTrend':
      return <PayrollTrendWidget />;
    case 'flow':
      return <FlowWidget />;
    case 'hiring':
      return <HiringWidget />;
    case 'expense':
      return <ExpenseWidget />;
    case 'rating':
      return <RatingWidget />;
    case 'diversity':
      return <DiversityWidget />;
    case 'assetMix':
      return <AssetMixWidget />;
    default:
      return null;
  }
};

function SortableWidget({
  id,
  span,
  index,
  editing,
}: {
  id: WidgetId;
  span: number;
  index: number;
  editing: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const { moveWidget, cycleSpan, toggleWidget } = useLayoutStore();

  return (
    <div
      ref={setNodeRef}
      className={`widget${editing ? ' editing' : ''} stagger`}
      style={
        {
          gridColumn: `span ${span}`,
          transform: CSS.Transform.toString(transform),
          transition,
          opacity: isDragging ? 0.6 : 1,
          zIndex: isDragging ? 5 : undefined,
          '--i': index,
        } as React.CSSProperties
      }
      {...(editing ? attributes : {})}
      {...(editing ? listeners : {})}
    >
      {editing ? (
        <div className="wt" onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" aria-label="Move widget left" onClick={() => moveWidget(id, -1)}>
            <ChevronLeft size={12} />
          </button>
          <button type="button" aria-label="Move widget right" onClick={() => moveWidget(id, 1)}>
            <ChevronRight size={12} />
          </button>
          <button type="button" aria-label="Change widget width" onClick={() => cycleSpan(id)}>
            ⇔ {span}
          </button>
          <button type="button" aria-label="Hide widget" onClick={() => toggleWidget(id)}>
            <X size={12} />
          </button>
        </div>
      ) : null}
      {renderWidget(id)}
    </div>
  );
}

const PANEL_WIDGET_IDS: WidgetId[] = ['pulse', 'approvals', 'ai', 'kpi'];

function WidgetDrawer() {
  const open = useUiStore((s) => s.widgetsOpen);
  const setOpen = useUiStore((s) => s.setWidgetsOpen);
  const { widgets, toggleWidget, resetLayout, save } = useLayoutStore();
  const { push } = useToast();

  const shownCharts = widgets.filter((widget) => !widget.hidden && CHART_WIDGET_IDS.includes(widget.id)).length;
  const chartsFull = shownCharts >= MAX_VISIBLE_CHARTS;

  const row = (widget: WidgetState) => {
    const isChart = CHART_WIDGET_IDS.includes(widget.id);
    const blocked = isChart && widget.hidden && chartsFull;
    return (
      <label
        key={widget.id}
        className="checkbox"
        style={{
          padding: '9px 0',
          borderBottom: '1px solid var(--bd)',
          cursor: blocked ? 'not-allowed' : 'pointer',
          opacity: blocked ? 0.5 : 1,
        }}
        title={blocked ? `Hide one of the ${MAX_VISIBLE_CHARTS} charts to add another` : undefined}
      >
        <input type="checkbox" checked={!widget.hidden} disabled={blocked} onChange={() => toggleWidget(widget.id)} />
        {TITLES[widget.id]}
      </label>
    );
  };

  return (
    <Drawer open={open} title="Widgets" subtitle="Choose what appears on your overview" onClose={() => setOpen(false)}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="wd-group">Panels</div>
        {widgets.filter((widget) => PANEL_WIDGET_IDS.includes(widget.id)).map(row)}
        <div className="wd-group">
          <span>Charts &amp; graphs</span>
          <span>
            {shownCharts}/{MAX_VISIBLE_CHARTS}
          </span>
        </div>
        {widgets.filter((widget) => CHART_WIDGET_IDS.includes(widget.id)).map(row)}
      </div>
      <div className="form-actions" style={{ justifyContent: 'space-between' }}>
        <Button
          variant="ghost"
          onClick={() => {
            resetLayout();
            push(strings.layoutReset);
            setOpen(false);
          }}
        >
          Reset
        </Button>
        <Button
          onClick={() => {
            save();
            push(strings.layoutSaved);
            setOpen(false);
          }}
        >
          Save
        </Button>
      </div>
    </Drawer>
  );
}

/** Period / department / branch filters for the report charts, plus CSV export and print. */
function ReportToolbar() {
  const filters = useInsightFilters();
  const insights = useInsights();
  const { push } = useToast();
  const opts = insights.data?.filters;
  return (
    <div className="report-bar no-print">
      <div className="seg" role="group" aria-label="Period">
        {([3, 6, 12] as const).map((m) => (
          <button key={m} type="button" className={`pill${filters.months === m ? ' on' : ''}`} onClick={() => filters.set({ months: m })}>
            {m === 12 ? '12 months' : `${m} months`}
          </button>
        ))}
      </div>
      {opts?.departments.length ? (
        <select value={filters.department} onChange={(e) => filters.set({ department: e.target.value })} aria-label="Department">
          <option value="">All departments</option>
          {opts.departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
      ) : null}
      {opts?.branches.length ? (
        <select value={filters.branch} onChange={(e) => filters.set({ branch: e.target.value })} aria-label="Branch">
          <option value="">All branches</option>
          {opts.branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
      ) : null}
      <span className="mut report-scope">
        {insights.isFetching ? 'Updating…' : insights.data ? `${insights.data.people} ${insights.data.people === 1 ? 'person' : 'people'} in view` : ''}
      </span>
      <span style={{ flex: 1 }} />
      <Button
        variant="ghost"
        icon={<FileDown size={14} />}
        disabled={!insights.data}
        onClick={() => {
          if (!insights.data) return;
          const department = opts?.departments.find((x) => String(x.id) === filters.department)?.name;
          const branch = opts?.branches.find((x) => String(x.id) === filters.branch)?.name;
          const { blob, fileName } = buildHrReport(insights.data, { department, branch });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName;
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          push('Excel report downloaded');
        }}
      >
        Export Excel
      </Button>
      <Button variant="ghost" icon={<Printer size={14} />} onClick={() => window.print()}>
        Print / PDF
      </Button>
    </div>
  );
}

export default function DashboardPage() {
  const { role } = usePermissions();
  const userName = useCurrentUserName();
  const setWidgetsOpen = useUiStore((s) => s.setWidgetsOpen);
  const { widgets, editing, setEditing, reorder } = useLayoutStore();
  const { push } = useToast();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const insights = useInsights().data;
  // report widgets need their data section; a section is missing when the caller may not see it
  const visible = useMemo(
    () =>
      widgets.filter((widget) => {
        if (widget.hidden || isSensitiveWidget(widget.id, role)) return false;
        const section = INSIGHT_SECTION[widget.id];
        return !section || Boolean(insights?.[section]);
      }),
    [widgets, role, insights],
  );

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = widgets.findIndex((widget) => widget.id === active.id);
    const to = widgets.findIndex((widget) => widget.id === over.id);
    if (from >= 0 && to >= 0) reorder(from, to);
  };

  return (
    <div>
      <PageHeader
        title={`${greetingFor(new Date())}, ${userName.split(' ')[0]}`}
        subtitle={
          editing
            ? `${strings.greetingSub} ${strings.customizeHint}.`
            : strings.greetingSub
        }
        actions={
          <>
            <Button
              variant="ghost"
              icon={<Pencil size={14} />}
              onClick={() => {
                const next = !editing;
                setEditing(next);
                if (!next) push(strings.layoutSaved);
              }}
            >
              {editing ? strings.done : strings.customize}
            </Button>
            <Button variant="ghost" icon={<Settings size={14} />} onClick={() => setWidgetsOpen(true)}>
              {strings.widgets}
            </Button>
          </>
        }
      />

      <ClockCard />

<<<<<<< HEAD
      <SetupChecklist />
=======
      {/* Phase 2 #0011: announcements aimed at this person, right after login */}
      <AnnouncementsCard />
>>>>>>> f1923bf959c0d3f4c70096fe37b613477ff97dec

      <ReportToolbar />

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={visible.map((widget) => widget.id)} strategy={rectSortingStrategy}>
          <div className="grid12">
            {visible.map((widget, index) => (
              <SortableWidget
                key={widget.id}
                id={widget.id}
                span={widget.span}
                index={index}
                editing={editing}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <WidgetDrawer />
    </div>
  );
}
