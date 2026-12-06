import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Circle, FileUp, PenLine, Send, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { errorMessage, http, HttpError } from '@/lib/http';

interface PortalField {
  key: string;
  label: string;
  type: string;
  required: boolean;
  options: string[] | null;
}

interface PortalTask {
  id: string;
  title: string;
  description: string | null;
  type: string;
  required: boolean;
  status: string;
  note: string | null;
  dueDate: string | null;
  fileName: string | null;
  documentType: string | null;
}

interface Portal {
  company: string;
  candidate: { name: string; email: string };
  joining: { date: string; designation: string | null; department: string | null; location: string | null; manager: string | null };
  status: string;
  sentBackNote: string | null;
  offer: { designation: string | null; annualCtc: number | null; joiningDate: string | null; expires: string | null; benefits: string | null; status: string; acceptedAs: string | null } | null;
  tasks: PortalTask[];
  form: { sections: { key: string; title: string; fields: PortalField[] }[]; values: Record<string, string> };
  completion: number;
  maxMb: number;
  extensions: string[];
}

const inr = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
const done = (status: string) => ['submitted', 'verified', 'done', 'waived'].includes(status);
const firstError = (error: unknown) => (error instanceof HttpError && error.errors ? Object.values(error.errors)[0]?.[0] : null) ?? errorMessage(error);

/**
 * Candidate pre-boarding portal (public, opened from the personal link in the invitation mail):
 * accept the offer, fill in personal / statutory / bank details, upload documents, acknowledge
 * policies and hand everything to HR.
 */
export default function OnboardingPortalPage() {
  const { token = '' } = useParams();
  const [data, setData] = useState<Portal | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [signature, setSignature] = useState('');

  const load = async () => {
    try {
      const portal = await http.get<Portal>(`/public/onboarding/${token}`);
      setData(portal);
      setValues(portal.form.values ?? {});
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const run = async (key: string, action: () => Promise<{ message?: string }>) => {
    setBusy(key);
    setMessage(null);
    try {
      const result = await action();
      setMessage({ text: result.message ?? 'Saved', tone: 'ok' });
      await load();
    } catch (error) {
      setMessage({ text: firstError(error), tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const saveForm = () =>
    run('form', async () => {
      setFieldErrors({});
      try {
        return await http.post<{ message: string }>(`/public/onboarding/${token}/form`, { values }, { auth: false });
      } catch (error) {
        if (error instanceof HttpError && error.errors) {
          const next: Record<string, string> = {};
          Object.entries(error.errors).forEach(([key, list]) => {
            next[key] = list[0] ?? 'Invalid';
          });
          setFieldErrors(next);
        }
        throw error;
      }
    });

  if (loadError) {
    return (
      <div className="login-screen">
        <div className="card login-card">
          <b>Joining formalities</b>
          <p className="mut">{loadError}</p>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="login-screen">
        <div className="card login-card">Loading…</div>
      </div>
    );
  }

  const locked = data.status === 'submitted';
  const offerTask = data.tasks.find((task) => task.type === 'offer');
  const formTask = data.tasks.find((task) => task.type === 'form');
  const otherTasks = data.tasks.filter((task) => !['offer', 'form'].includes(task.type));
  const canSubmit = !locked && data.tasks.filter((task) => task.required).every((task) => done(task.status));

  return (
    <div className="portal">
      <header className="portal-head">
        <div>
          <small className="mut">{data.company}</small>
          <h1>Welcome, {data.candidate.name.split(' ')[0]}!</h1>
          <p className="mut">
            {[data.joining.designation, data.joining.department, data.joining.location].filter(Boolean).join(' · ')}
            {data.joining.date ? ` · joining on ${new Date(`${data.joining.date}T00:00:00`).toLocaleDateString('en-IN', { dateStyle: 'long' })}` : ''}
            {data.joining.manager ? ` · reporting to ${data.joining.manager}` : ''}
          </p>
        </div>
        <div className="portal-progress" aria-label={`${data.completion}% complete`}>
          <b>{data.completion}%</b>
          <div className="meter">
            <i style={{ width: `${data.completion}%` }} />
          </div>
          <small className="mut">complete</small>
        </div>
      </header>

      {message ? <div className={`portal-msg ${message.tone}`}>{message.text}</div> : null}
      {data.status === 'sent_back' && data.sentBackNote ? (
        <div className="portal-msg error">
          <b>HR asked you to correct something:</b> {data.sentBackNote}
        </div>
      ) : null}
      {locked ? <div className="portal-msg ok">Thank you! Your details are with HR for verification. We will e-mail you if anything needs changing.</div> : null}

      {data.offer ? (
        <section className="card portal-step">
          <h3>
            {offerTask && done(offerTask.status) ? <CheckCircle2 size={16} /> : <Circle size={16} />} Your offer
          </h3>
          <p>
            {data.offer.designation}
            {data.offer.annualCtc ? ` · ${inr(data.offer.annualCtc)} per year` : ''}
            {data.offer.joiningDate ? ` · joining ${data.offer.joiningDate}` : ''}
          </p>
          {data.offer.benefits ? <p className="mut">{data.offer.benefits}</p> : null}
          {data.offer.status === 'Awaiting your response' ? (
            <div className="portal-sign">
              <label htmlFor="offer-sign">Type your full name to accept ({data.candidate.name})</label>
              <input id="offer-sign" value={signature} onChange={(e) => setSignature(e.target.value)} placeholder={data.candidate.name} />
              <div style={{ display: 'flex', gap: 8 }}>
                <Button icon={<PenLine size={14} />} disabled={!signature.trim() || busy !== null}
                  onClick={() => void run('offer', () => http.post(`/public/onboarding/${token}/offer`, { decision: 'accept', name: signature }, { auth: false }))}>
                  Accept & sign
                </Button>
                <Button variant="ghost" icon={<XCircle size={14} />} disabled={busy !== null}
                  onClick={() => {
                    const reason = window.prompt('Sorry to hear that. Would you like to tell us why? (optional)') ?? '';
                    void run('offer', () => http.post(`/public/onboarding/${token}/offer`, { decision: 'decline', reason }, { auth: false }));
                  }}>
                  Decline
                </Button>
              </div>
            </div>
          ) : (
            <p className="mut">
              {data.offer.status}
              {data.offer.acceptedAs ? ` — signed as ${data.offer.acceptedAs}` : ''}
            </p>
          )}
        </section>
      ) : null}

      {formTask ? (
        <section className="card portal-step">
          <h3>
            {done(formTask.status) ? <CheckCircle2 size={16} /> : <Circle size={16} />} {formTask.title}
          </h3>
          {data.form.sections.map((section) => (
            <fieldset key={section.key} disabled={locked}>
              <legend>{section.title}</legend>
              <div className="form-grid">
                {section.fields.map((field) => (
                  <div className="field" key={field.key} style={field.type === 'textarea' ? { gridColumn: '1 / -1' } : undefined}>
                    <label htmlFor={`f-${field.key}`}>
                      {field.label}
                      {field.required ? ' *' : ''}
                    </label>
                    {field.options ? (
                      <select id={`f-${field.key}`} value={values[field.key] ?? ''} onChange={(e) => setValues({ ...values, [field.key]: e.target.value })}>
                        <option value="">Select…</option>
                        {field.options.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : field.type === 'textarea' ? (
                      <textarea id={`f-${field.key}`} value={values[field.key] ?? ''} onChange={(e) => setValues({ ...values, [field.key]: e.target.value })} />
                    ) : (
                      <input
                        id={`f-${field.key}`}
                        type={['date', 'email', 'tel', 'number'].includes(field.type) ? field.type : 'text'}
                        value={values[field.key] ?? ''}
                        onChange={(e) => setValues({ ...values, [field.key]: e.target.value })}
                      />
                    )}
                    {fieldErrors[field.key] ? <span className="err">{fieldErrors[field.key]}</span> : null}
                  </div>
                ))}
              </div>
            </fieldset>
          ))}
          {locked ? null : (
            <Button disabled={busy !== null} onClick={() => void saveForm()}>
              {busy === 'form' ? 'Saving…' : 'Save details'}
            </Button>
          )}
        </section>
      ) : null}

      <section className="card portal-step">
        <h3>Documents & acknowledgements</h3>
        <p className="mut" style={{ marginTop: 0 }}>
          {data.extensions.map((e) => e.toUpperCase()).join(', ')} · up to {data.maxMb} MB each. Your files are stored securely and seen only by HR.
        </p>
        <ul className="portal-tasks">
          {otherTasks.map((task) => (
            <li key={task.id}>
              <span className={`portal-dot ${task.status}`}>{done(task.status) ? <CheckCircle2 size={15} /> : <Circle size={15} />}</span>
              <div style={{ flex: 1 }}>
                <b>{task.title}</b>
                {task.required ? null : <span className="mut"> (optional)</span>}
                <div className="mut" style={{ fontSize: 12 }}>
                  {task.status === 'verified' ? 'Verified by HR' : task.status === 'submitted' ? `Uploaded${task.fileName ? `: ${task.fileName}` : ''} — waiting for HR` : task.status === 'done' ? 'Done' : task.dueDate ? `Due ${task.dueDate}` : ''}
                </div>
                {task.status === 'rejected' && task.note ? <div className="err">HR: {task.note} — please upload again.</div> : null}
              </div>
              {locked || ['verified', 'done', 'waived'].includes(task.status) ? null : task.type === 'document' ? (
                <label className="btn ghost small portal-upload">
                  <FileUp size={13} /> {task.status === 'submitted' ? 'Replace' : 'Upload'}
                  <input
                    type="file"
                    hidden
                    accept={data.extensions.map((e) => `.${e}`).join(',')}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      const form = new FormData();
                      form.append('file', file);
                      void run(task.id, () => http.upload(`/public/onboarding/${token}/tasks/${task.id}/upload`, form));
                      event.target.value = '';
                    }}
                  />
                </label>
              ) : task.type === 'acknowledgement' ? (
                <Button size="sm" variant="ghost" icon={<PenLine size={13} />} disabled={busy !== null}
                  onClick={() => {
                    const name = window.prompt(`Type your full name (${data.candidate.name}) to acknowledge`);
                    if (name) void run(task.id, () => http.post(`/public/onboarding/${token}/tasks/${task.id}/acknowledge`, { name }, { auth: false }));
                  }}>
                  Acknowledge
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {locked ? null : (
        <div className="portal-submit">
          <Button icon={<Send size={14} />} disabled={!canSubmit || busy !== null} onClick={() => void run('submit', () => http.post(`/public/onboarding/${token}/submit`, {}, { auth: false }))}>
            Submit to HR
          </Button>
          {canSubmit ? null : <small className="mut">Finish the required steps above to submit.</small>}
        </div>
      )}
    </div>
  );
}
