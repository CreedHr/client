import { useEffect, useState, type ReactNode } from 'react';
import { CalendarCheck, CheckCircle2, Clock3, IndianRupee, ShieldCheck, Sparkle, Users } from 'lucide-react';
import { useBranding, DEFAULT_TITLE } from '@/services/branding';

const WORDS = ['attendance', 'payroll', 'leave', 'appraisals', 'expenses', 'compliance'];

const FEATURES = [
  { icon: Clock3, text: 'Attendance from web, mobile and biometric machines' },
  { icon: IndianRupee, text: 'Payroll with PF, ESIC, PT and TDS built in' },
  { icon: CalendarCheck, text: 'Leave, approvals and policies your way' },
  { icon: ShieldCheck, text: 'Your company data stays private' },
];

/** Cycles through WORDS; each change re-mounts the span so the CSS entrance animation plays again. */
function RotatingWord() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % WORDS.length), 2200);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <span className="auth-word" key={WORDS[index]}>
      {WORDS[index]}
    </span>
  );
}

/**
 * Sign-in / sign-up frame: animated showcase on the left (desktop), the form card on the right.
 * The background lights drift slowly; every animation stops when the system asks for reduced motion.
 */
export function AuthLayout({ children, mode }: { children: ReactNode; mode: 'login' | 'register' }) {
  const brand = useBranding();
  const name = brand.title || DEFAULT_TITLE;
  return (
    <div className="auth-screen">
      <div className="auth-bg" aria-hidden="true">
        <i className="orb o1" />
        <i className="orb o2" />
        <i className="orb o3" />
        <i className="auth-grid" />
      </div>

      <aside className="auth-showcase" aria-hidden="true">
        <div className="auth-showcase-inner">
          <span className="auth-chip">
            <Sparkle size={13} /> {mode === 'login' ? `Welcome back to ${name}` : 'Start in minutes — no card needed'}
          </span>
          <h1>
            One place for your people,
            <br />
            from hiring to <RotatingWord />
          </h1>
          <p>Built for Indian companies: statutory payroll, attendance, leave, performance and assets in one HRMS.</p>

          <ul className="auth-features">
            {FEATURES.map(({ icon: Icon, text }, i) => (
              <li key={text} style={{ '--i': i } as React.CSSProperties}>
                <span>
                  <Icon size={15} />
                </span>
                {text}
              </li>
            ))}
          </ul>

          <div className="auth-cards">
            <div className="auth-float f1">
              <small>Present today</small>
              <b>94.6%</b>
              <i className="auth-bar">
                <i style={{ width: '94.6%' }} />
              </i>
            </div>
            <div className="auth-float f2">
              <span className="auth-ico green">
                <CheckCircle2 size={16} />
              </span>
              <div>
                <b>Payroll processed</b>
                <small>₹42.8L · 312 employees</small>
              </div>
            </div>
            <div className="auth-float f3">
              <span className="auth-ico violet">
                <Users size={16} />
              </span>
              <div>
                <b>Leave approved</b>
                <small>Priya · 2 days casual</small>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <main className="auth-main">{children}</main>
    </div>
  );
}
