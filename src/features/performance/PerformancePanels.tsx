import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SkeletonRows } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';
import type { HrRecord } from '@/types';

type Role = 'self' | 'manager' | 'skip' | 'hod';
type Ratings = Partial<Record<Role, { rating: number; comment: string | null }>>;

interface Appraisal {
  id: number;
  employee: string;
  stage: string;
  cycle: { name: string; phase: string; scale: number; labels: Record<string, string>; goalsWeight: number; competencyWeight: number };
  reviewers: { manager: string | null; skip: string | null; hod: string | null };
  canSubmit: Role[];
  goals: { id: number; title: string; kra: string | null; weight: number; metric: string | null; target: number | string | null; actual: number | null; unit: string | null; progress: number; ratings: Ratings }[];
  competencies: { id: number; name: string; kind: string; description: string | null; ratings: Ratings }[];
  feedback: { requested: number; submitted: number; average: number | null; comments: { from: string; strengths: string; improvements: string; rating: number | null }[] };
  comments: Partial<Record<Role, string | null>>;
  scores: { goal: number | null; competency: number | null; feedback: number | null; overall: number | null; manager: number | null; final: number | null } | null;
  potential: string | null;
  recommendation: { type: string | null; increment: number | null } | null;
  calibrationNote: string | null;
  employeeComment: string | null;
}

const ROLE_LABEL: Record<Role, string> = { self: 'Self', manager: 'Manager', skip: 'Skip level', hod: 'HOD' };
const key = (type: string, id: number) => `${type}:${id}`;

/** Appraisal drawer: the review form for whoever's step it is, other reviewers' ratings, scores and 360° summary. */
export function AppraisalPanel({ row }: { row: HrRecord }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery<Appraisal>({ queryKey: ['appraisal', row.id, row.stage], queryFn: () => http.get(`/performance/appraisals/${row.id}`), retry: false });
  const a = query.data;
  const role = a?.canSubmit[0] ?? null;
  const [values, setValues] = useState<Record<string, { rating: string; comment: string }>>({});
  const [extra, setExtra] = useState({ comments: '', overallRating: '', potential: '', recommendation: '', incrementPercent: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!a || !role) return;
    const next: Record<string, { rating: string; comment: string }> = {};
    a.goals.forEach((g) => { const r = g.ratings[role]; next[key('goal', g.id)] = { rating: r ? String(r.rating) : '', comment: r?.comment ?? '' }; });
    a.competencies.forEach((c) => { const r = c.ratings[role]; next[key('competency', c.id)] = { rating: r ? String(r.rating) : '', comment: r?.comment ?? '' }; });
    setValues(next);
    setExtra((e) => ({ ...e, comments: a.comments[role] ?? '' }));
  }, [a, role]);

  const scale = a?.cycle.scale ?? 5;
  const options = useMemo(() => {
    const out: string[] = [];
    for (let v = 1; v <= scale; v += 0.5) out.push(String(v));
    return out;
  }, [scale]);

  if (query.error) return null;
  if (!a) return <SkeletonRows rows={4} cols={3} />;

  const submit = async (draft: boolean) => {
    if (!role) return;
    setBusy(true);
    try {
      const ratings = Object.entries(values).map(([k, v]) => {
        const [type, id] = k.split(':');
        return { type, id: Number(id), rating: v.rating, comment: v.comment };
      });
      const result = await http.post<{ message: string }>(`/performance/appraisals/${a.id}/review`, {
        role, ratings, draft, comments: extra.comments,
        ...(role === 'manager' ? { overallRating: extra.overallRating, potential: extra.potential, recommendation: extra.recommendation, incrementPercent: extra.incrementPercent } : {}),
      });
      push(result.message);
      void queryClient.invalidateQueries({ queryKey: ['appraisal'] });
      void queryClient.invalidateQueries({ queryKey: ['records', 'performance'] });
    } catch (error) {
      push(errorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const others = (ratings: Ratings) =>
    (Object.keys(ratings) as Role[]).filter((r) => r !== role).map((r) => (
      <span key={r} className="mut" style={{ fontSize: 11.5, marginRight: 8 }} title={ratings[r]?.comment ?? ''}>
        {ROLE_LABEL[r]}: {ratings[r]?.rating}
      </span>
    ));

  const rater = (type: 'goal' | 'competency', id: number) => {
    const v = values[key(type, id)] ?? { rating: '', comment: '' };
    return role ? (
      <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
        <select value={v.rating} onChange={(e) => setValues({ ...values, [key(type, id)]: { ...v, rating: e.target.value } })} aria-label="Rating">
          <option value="">Rate…</option>
          {options.map((o) => (
            <option key={o} value={o}>{o}{a.cycle.labels[o] ? ` — ${a.cycle.labels[o]}` : ''}</option>
          ))}
        </select>
        <input value={v.comment} onChange={(e) => setValues({ ...values, [key(type, id)]: { ...v, comment: e.target.value } })} placeholder="Comment" style={{ flex: 1 }} aria-label="Comment" />
      </div>
    ) : null;
  };

  return (
    <section>
      <h4 style={{ margin: '16px 0 6px' }}>{a.cycle.name} · {a.stage.replace('_', ' ')}</h4>
      <p className="mut" style={{ fontSize: 12.5, margin: '0 0 8px' }}>
        Manager: {a.reviewers.manager ?? 'HR'}{a.reviewers.skip ? ` · Skip level: ${a.reviewers.skip}` : ''}{a.reviewers.hod ? ` · HOD: ${a.reviewers.hod}` : ''}
        {' · '}Goals {a.cycle.goalsWeight}% / competencies {a.cycle.competencyWeight}%
      </p>
      {role ? <p style={{ fontSize: 12.5 }}><b>Your step: {ROLE_LABEL[role]} review.</b> Rate every goal and competency (1–{scale}).</p> : null}

      <h4 style={{ margin: '12px 0 6px' }}>Goals</h4>
      {a.goals.length ? a.goals.map((g) => (
        <div key={g.id} style={{ borderTop: '1px solid var(--bd)', padding: '6px 0' }}>
          <div><b>{g.title}</b> <span className="mut">· {g.weight}%{g.metric ? ` · ${g.metric}` : ''}{g.target !== null ? ` · target ${g.target}${g.unit ?? ''}` : ''} · {g.progress}% done</span></div>
          <div>{others(g.ratings)}</div>
          {rater('goal', g.id)}
        </div>
      )) : <p className="mut" style={{ fontSize: 12.5 }}>No approved goals in this cycle.</p>}

      <h4 style={{ margin: '12px 0 6px' }}>Competencies</h4>
      {a.competencies.map((c) => (
        <div key={c.id} style={{ borderTop: '1px solid var(--bd)', padding: '6px 0' }}>
          <div><b>{c.name}</b> <span className="mut">· {c.kind}</span></div>
          <div>{others(c.ratings)}</div>
          {rater('competency', c.id)}
        </div>
      ))}

      {role ? (
        <div className="field" style={{ marginTop: 10 }}>
          <label htmlFor="appraisal-comments">Overall comments</label>
          <textarea id="appraisal-comments" value={extra.comments} onChange={(e) => setExtra({ ...extra, comments: e.target.value })} />
          {role === 'manager' ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              <select value={extra.overallRating} onChange={(e) => setExtra({ ...extra, overallRating: e.target.value })} aria-label="Overall rating">
                <option value="">Overall rating (optional)</option>
                {options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
              <select value={extra.potential} onChange={(e) => setExtra({ ...extra, potential: e.target.value })} aria-label="Potential">
                <option value="">Potential…</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <select value={extra.recommendation} onChange={(e) => setExtra({ ...extra, recommendation: e.target.value })} aria-label="Recommendation">
                <option value="">Recommendation…</option>
                <option value="none">None</option>
                <option value="increment">Increment</option>
                <option value="promotion">Promotion</option>
                <option value="pip">Improvement plan</option>
              </select>
              <input value={extra.incrementPercent} onChange={(e) => setExtra({ ...extra, incrementPercent: e.target.value })} placeholder="Increment %" style={{ width: 100 }} aria-label="Increment %" />
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <Button size="sm" disabled={busy} onClick={() => void submit(false)}>Submit review</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void submit(true)}>Save draft</Button>
          </div>
        </div>
      ) : null}

      {(Object.keys(a.comments) as Role[]).filter((r) => a.comments[r] && r !== role).map((r) => (
        <p key={r} style={{ fontSize: 12.5 }}><b>{ROLE_LABEL[r]}:</b> {a.comments[r]}</p>
      ))}
      {a.scores ? (
        <div className="stats-strip" style={{ marginTop: 8 }}>
          <div><small>Goals</small><b>{a.scores.goal ?? '—'}</b></div>
          <div><small>Competencies</small><b>{a.scores.competency ?? '—'}</b></div>
          <div><small>Overall</small><b>{a.scores.overall ?? '—'}</b></div>
          <div><small>Final</small><b>{a.scores.final ?? '—'}</b></div>
        </div>
      ) : null}
      {a.potential || a.recommendation?.type ? (
        <p className="mut" style={{ fontSize: 12.5 }}>
          Potential: {a.potential ?? '—'} · Recommendation: {a.recommendation?.type ?? '—'}{a.recommendation?.increment ? ` (${a.recommendation.increment}%)` : ''}
        </p>
      ) : null}
      {a.calibrationNote ? <p className="mut" style={{ fontSize: 12.5 }}>Calibration: {a.calibrationNote}</p> : null}
      <p className="mut" style={{ fontSize: 12.5 }}>
        360° feedback: {a.feedback.submitted} of {a.feedback.requested} received{a.feedback.average !== null ? ` · average ${a.feedback.average}` : ''}
      </p>
      {a.feedback.comments.map((c, i) => (
        <p key={i} style={{ fontSize: 12.5, margin: '2px 0' }}>
          <b>{c.from}:</b> + {c.strengths} · Δ {c.improvements}{c.rating !== null ? ` (${c.rating})` : ''}
        </p>
      ))}
      {a.employeeComment ? <p style={{ fontSize: 12.5 }}><b>Employee:</b> {a.employeeComment}</p> : null}
    </section>
  );
}

interface Calibration {
  cycle: { id: number; name: string; phase: string; scale: number } | null;
  stages?: Record<string, number>;
  distribution?: { rating: number; label: string; target: number; count: number; actual: number }[];
  grid?: { potential: string; performance: string; people: string[] }[];
  departments?: { department: string; count: number; average: number }[];
}

const BOX: Record<string, string> = {
  'high|high': 'Star', 'high|medium': 'High potential', 'high|low': 'Enigma',
  'medium|high': 'High performer', 'medium|medium': 'Core player', 'medium|low': 'Dilemma',
  'low|high': 'Solid performer', 'low|medium': 'Average', 'low|low': 'Under-performer',
};

/** Review cycles page (HR): bell curve vs actual, 9-box talent grid, averages by department. */
export function CalibrationBoard() {
  const { role } = usePermissions();
  const query = useQuery<Calibration>({ queryKey: ['calibration'], queryFn: () => http.get('/performance/calibration'), enabled: role !== 'Employee', retry: false });
  const d = query.data;
  if (role === 'Employee' || query.error || !d?.cycle) return null;
  const max = Math.max(1, ...(d.distribution ?? []).map((x) => Math.max(x.actual, x.target)));

  return (
    <div className="extras two">
      <Card title={`Calibration · ${d.cycle.name} (${d.cycle.phase.replace('_', ' ')})`}>
        {(d.distribution ?? []).map((x) => (
          <div key={x.rating} style={{ fontSize: 12.5, marginBottom: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{x.rating} · {x.label}</span>
              <span className="mut">{x.count} · {x.actual}% (target {x.target}%)</span>
            </div>
            <div className="meter" title="actual"><i style={{ width: `${(x.actual / max) * 100}%` }} /></div>
            <div className="meter" title="target" style={{ opacity: 0.4 }}><i style={{ width: `${(x.target / max) * 100}%` }} /></div>
          </div>
        ))}
        <p className="mut" style={{ fontSize: 12 }}>
          {Object.entries(d.stages ?? {}).map(([s, n]) => `${s.replace('_', ' ')}: ${n}`).join(' · ')}
        </p>
      </Card>
      <Card title="Talent grid (9-box)">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, fontSize: 11.5 }}>
          {(d.grid ?? []).map((c) => (
            <div key={`${c.potential}|${c.performance}`} style={{ border: '1px solid var(--bd)', borderRadius: 6, padding: 6, minHeight: 60 }}>
              <b>{BOX[`${c.potential}|${c.performance}`]}</b>
              <div className="mut">{c.people.length ? c.people.join(', ') : '—'}</div>
            </div>
          ))}
        </div>
        <p className="mut" style={{ fontSize: 11.5 }}>Rows: potential high → low · columns: performance low → high</p>
        {(d.departments ?? []).length ? (
          <p className="mut" style={{ fontSize: 12 }}>{(d.departments ?? []).map((x) => `${x.department} ${x.average} (${x.count})`).join(' · ')}</p>
        ) : null}
      </Card>
    </div>
  );
}
