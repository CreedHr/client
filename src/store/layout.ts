import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CHART_WIDGET_IDS, DEFAULT_WIDGETS, MAX_VISIBLE_CHARTS } from '@/lib/utils';
import type { WidgetState } from '@/types';

interface LayoutState {
  widgets: WidgetState[];
  editing: boolean;
  setEditing: (editing: boolean) => void;
  toggleWidget: (id: WidgetState['id']) => void;
  cycleSpan: (id: WidgetState['id']) => void;
  moveWidget: (id: WidgetState['id'], direction: -1 | 1) => void;
  reorder: (from: number, to: number) => void;
  save: () => void;
  resetLayout: () => void;
}

const SPANS = [3, 4, 6, 8, 12];

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set, get) => ({
      widgets: DEFAULT_WIDGETS,
      editing: false,
      setEditing: (editing) => set({ editing }),
      toggleWidget: (id) =>
        set(() => {
          const widgets = get().widgets;
          const target = widgets.find((w) => w.id === id);
          if (!target) return { widgets };
          const shownCharts = widgets.filter((w) => !w.hidden && CHART_WIDGET_IDS.includes(w.id)).length;
          if (target.hidden && CHART_WIDGET_IDS.includes(id) && shownCharts >= MAX_VISIBLE_CHARTS) return { widgets };
          return { widgets: widgets.map((w) => (w.id === id ? { ...w, hidden: !w.hidden } : w)) };
        }),
      cycleSpan: (id) =>
        set({
          widgets: get().widgets.map((w) => {
            if (w.id !== id) return w;
            const index = SPANS.indexOf(w.span);
            const span = SPANS[(index + 1) % SPANS.length] ?? 4;
            return { ...w, span };
          }),
        }),
      moveWidget: (id, direction) =>
        set(() => {
          const widgets = [...get().widgets];
          const index = widgets.findIndex((w) => w.id === id);
          const target = index + direction;
          if (index < 0 || target < 0 || target >= widgets.length) return { widgets };
          const [item] = widgets.splice(index, 1);
          if (item) widgets.splice(target, 0, item);
          return { widgets };
        }),
      reorder: (from, to) =>
        set(() => {
          const widgets = [...get().widgets];
          const [item] = widgets.splice(from, 1);
          if (item) widgets.splice(to, 0, item);
          return { widgets };
        }),
      save: () => set({ editing: false }),
      resetLayout: () => set({ widgets: DEFAULT_WIDGETS, editing: false }),
    }),
    {
      // v2: dashboard redesign (report charts) — everyone starts from the new default once
      name: 'hrms-layout-v2',
      /** Keep saved layouts, add widgets that were introduced after the layout was stored. */
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<LayoutState>;
        // nothing saved yet: the default layout as it is (otherwise every widget would count as "new" and start hidden)
        if (!Array.isArray(saved.widgets) || saved.widgets.length === 0) return { ...current, ...saved, widgets: DEFAULT_WIDGETS };
        const stored = Array.isArray(saved.widgets)
          ? saved.widgets.filter((w) => DEFAULT_WIDGETS.some((def) => def.id === w.id))
          : [];
        const missing = DEFAULT_WIDGETS.filter((def) => !stored.some((w) => w.id === def.id)).map((def) => ({
          ...def,
          hidden: true,
        }));
        return { ...current, ...saved, widgets: [...stored, ...missing] };
      },
    },
  ),
);
