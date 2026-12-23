import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronRight, PackagePlus, Rocket, X } from 'lucide-react';
import { useToast } from '@/components/ui/toast';
import { errorMessage } from '@/lib/http';
import { http } from '@/lib/http';
import { MODULES } from '@/features/modules/registry';

interface Step { key: string; label: string; help: string; done: boolean; module?: string; to?: string }
interface Checklist { steps: Step[]; done: number; total: number; complete: boolean }

const HIDE_KEY = 'hrms-setup-checklist-hidden';

/**
 * Getting-started checklist for a new company (GET /setup-checklist). Steps tick themselves off
 * from the company's data; the card disappears once everything is done or it is dismissed.
 */
export function SetupChecklist() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { push } = useToast();
  const defaults = useMutation({
    mutationFn: () => http.post<{ message: string }>('/setup-checklist/defaults'),
    onSuccess: (r) => { push(r.message); void qc.invalidateQueries(); },
    onError: (e) => push(errorMessage(e), 'error'),
  });
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE_KEY) === '1');
  const q = useQuery<{ data: Checklist | null }>({
    queryKey: ['setup-checklist'],
    queryFn: () => http.get('/setup-checklist'),
    enabled: !hidden,
    staleTime: 60_000,
  });
  const c = q.data?.data;
  if (hidden || !c || c.complete) return null;

  const pathOf = (step: Step) => step.to ?? (step.module ? (MODULES as Record<string, { path: string } | undefined>)[step.module]?.path : undefined);
  const pct = Math.round((c.done / c.total) * 100);

  return (
    <section className="card setup-card" aria-label="Set up your company">
      <header className="setup-head">
        <span className="setup-icon"><Rocket size={16} /></span>
        <div>
          <h3>Set up your company</h3>
          <p className="mut">{c.done} of {c.total} done. Finish these to start running attendance, leave and payroll.</p>
        </div>
        <button type="button" className="btn ghost small" disabled={defaults.isPending} onClick={() => defaults.mutate()}
          title="Adds standard departments, designations, leave types, national holidays and allowances you do not have yet">
          <PackagePlus size={14} /> {defaults.isPending ? 'Loading…' : 'Load Indian starter setup'}
        </button>
        <button
          type="button"
          className="btn ghost small"
          aria-label="Hide the setup checklist"
          onClick={() => {
            localStorage.setItem(HIDE_KEY, '1');
            setHidden(true);
          }}
        >
          <X size={14} />
        </button>
      </header>
      <div className="setup-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <ol className="setup-steps">
        {c.steps.map((step) => {
          const to = pathOf(step);
          return (
            <li key={step.key} className={step.done ? 'done' : ''}>
              <button type="button" disabled={!to} onClick={() => to && navigate(to)}>
                <span className="setup-tick">{step.done ? <Check size={12} /> : null}</span>
                <span className="setup-text">
                  <b>{step.label}</b>
                  <small>{step.help}</small>
                </span>
                {!step.done && to ? <ChevronRight size={14} /> : null}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
