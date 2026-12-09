import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  Calendar,
  Cog,
  Lightbulb,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  IndianRupee,
  Laptop,
  Layers,
  Lock,
  Mail,
  Menu,
  Plane,
  Send,
  Shield,
  Sparkles,
  Star,
  TrendingUp,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { http, errorMessage } from '@/lib/http';
import { useBranding } from '@/services/branding';
import { AwsS3Logo, GmailLogo, GoogleCalendarLogo, GoogleLogo, MicrosoftLogo, OutlookLogo, RazorpayLogo, StripeLogo, TwilioLogo, WhatsAppLogo } from '@/features/landing/brandLogos';
import './landing.css';

/* ------------------------------------------------------------------ data (GET /public/site) */

type Item = { title?: string; description?: string; icon?: string };
type Section = {
  key: string;
  title?: string;
  subtitle?: string;
  description?: string;
  badge?: string;
  primary_button_text?: string;
  secondary_button_text?: string;
  cta_text?: string;
  features?: Item[];
  reasons?: Item[];
  steps?: Item[];
  stats?: { value: string; label: string }[];
  faqs?: { question: string; answer: string }[];
  testimonials?: { name: string; role?: string; company?: string; content: string; rating?: number }[];
};
type Plan = { id: number; name: string; price: number; yearlyPrice: number | null; duration: string; description: string | null; limits: { employees: number; users: number; storage: number }; trialDays: number };
type Site = {
  enabled: boolean;
  settings: { company_name: string | null; contact_email: string | null; contact_phone: string | null; contact_address: string | null; sections: { sections?: Section[]; section_visibility?: Record<string, boolean> } | null };
  plans: Plan[];
  pages: { title: string; slug: string }[];
};

const ICONS: Record<string, LucideIcon> = {
  clock: Clock, calendar: Calendar, 'indian-rupee': IndianRupee, 'dollar-sign': IndianRupee, 'trending-up': TrendingUp, award: TrendingUp,
  plane: Plane, laptop: Laptop, shield: Shield, layers: Layers, lock: Lock, 'bar-chart': BarChart3, 'bar-chart-2': BarChart3, users: Users, 'user-plus': UserPlus,
};
const iconOf = (name?: string): LucideIcon => (name && ICONS[name]) || Sparkles;
const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/* ------------------------------------------------------------------ motion helpers */

/** Adds `.in` to elements with `.rv` when they scroll into view (once). */
function useReveal() {
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.lp .rv'));
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      nodes.forEach((n) => n.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      }),
      { threshold: 0.15, rootMargin: '0px 0px -40px 0px' },
    );
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  });
}

function Reveal({ children, className = '', delay = 0, as: Tag = 'div' }: { children: ReactNode; className?: string; delay?: number; as?: 'div' | 'section' | 'li' }) {
  return (
    <Tag className={`rv ${className}`} style={{ '--d': `${delay}ms` } as React.CSSProperties}>
      {children}
    </Tag>
  );
}

/* ------------------------------------------------------------------ product cards (hero bento) */

function AttendanceCard() {
  const bars = [[62, 38], [74, 30], [92, 22], [58, 44], [81, 26], [70, 34]];
  return (
    <div className="lp-mock">
      <div className="lp-mock-head">
        <b>Attendance report</b>
        <span className="lp-pill-sm">Weekly</span>
      </div>
      <div className="lp-bars">
        {bars.map(([a, b], i) => (
          <div key={i} className="lp-bar" style={{ '--i': i } as React.CSSProperties}>
            {i === 2 ? <em>92%</em> : null}
            <i style={{ height: `${a}%` }} />
            <i className="alt" style={{ height: `${b}%` }} />
          </div>
        ))}
      </div>
      <div className="lp-days">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}</div>
    </div>
  );
}

const NOTES = [
  { icon: CheckCircle2, tone: 'green', title: 'Payroll processed', sub: '₹42.8L · 312 employees' },
  { icon: Calendar, tone: 'violet', title: 'Leave approved', sub: 'Priya · 2 days casual' },
  { icon: UserPlus, tone: 'orange', title: 'New joiner onboarded', sub: 'Documents verified' },
  { icon: BarChart3, tone: 'blue', title: 'Real-time insights', sub: 'Attendance 94.6% today' },
];

function PulseCard() {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => setN((v) => (v + 1) % NOTES.length), 2600);
    return () => window.clearInterval(t);
  }, []);
  const note = NOTES[n]!;
  const Icon = note.icon;
  return (
    <div className="lp-pulse">
      <i className="ring r1" />
      <i className="ring r2" />
      <i className="ring r3" />
      <div className="lp-note" key={n}>
        <span className={`lp-ico ${note.tone}`}>
          <Icon size={16} />
        </span>
        <div>
          <b>{note.title}</b>
          <small>{note.sub}</small>
        </div>
      </div>
      <div className="lp-note ghost">
        <span className="lp-ico" />
        <div>
          <b>&nbsp;</b>
          <small>&nbsp;</small>
        </div>
      </div>
    </div>
  );
}

function ComplianceCard() {
  return (
    <div className="lp-tiles">
      {Array.from({ length: 9 }).map((_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} />)}
      <div className="lp-app">
        <Shield size={22} />
      </div>
      <div className="lp-checks">
        {['PF', 'ESIC', 'PT', 'TDS'].map((c, i) => (
          <span key={c} style={{ '--i': i } as React.CSSProperties}>
            <Check size={11} /> {c}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ sections */

function Nav({ logo, name, cta, links }: { logo: string | null; name: string; cta: string; links: { name: string; href: string }[] }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={`lp-nav${scrolled ? ' scrolled' : ''}${open ? ' open' : ''}`}>
      <a className="lp-logo" href="#top" aria-label={name}>
        {logo ? <img src={logo} alt={name} /> : <><span className="lp-mark">CC</span><b>{name}</b></>}
      </a>
      <nav aria-label="Sections">
        {links.map((l) => (
          <a key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.name}</a>
        ))}
        <Link to="/login" className="lp-only-mobile">Sign in</Link>
      </nav>
      <div className="lp-nav-cta">
        <Link to="/login" className="lp-btn ghost sm">Sign in</Link>
        <Link to="/register" className="lp-btn dark sm">{cta}</Link>
        <button type="button" className="lp-burger" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen((v) => !v)}>
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
    </header>
  );
}

/** Simple illustrated person for the avatar tiles (replace with real team photos if you like). */
const Person = ({ hair, skin, shirt }: { hair: string; skin: string; shirt: string }) => (
  <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
    <rect width="64" height="64" fill="url(#bgp)" />
    <defs>
      <linearGradient id="bgp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e9f3ff" /><stop offset="1" stopColor="#cfe3f7" /></linearGradient>
    </defs>
    <path d="M10 64c2-13 11-19 22-19s20 6 22 19z" fill={shirt} />
    <circle cx="32" cy="28" r="12" fill={skin} />
    <path d="M19 27c0-9 6-15 13-15s14 5 13 15c-3-5-8-7-13-7s-10 2-13 7z" fill={hair} />
  </svg>
);

const Eyes = () => (
  <svg viewBox="0 0 48 32" width="62%" aria-hidden="true">
    <ellipse cx="14" cy="16" rx="10" ry="13" fill="#fff" stroke="#111" strokeWidth="2.6" />
    <ellipse cx="34" cy="16" rx="10" ry="13" fill="#fff" stroke="#111" strokeWidth="2.6" />
    <circle className="lp-pupil" cx="16" cy="18" r="4.6" fill="#111" />
    <circle className="lp-pupil" cx="36" cy="18" r="4.6" fill="#111" />
  </svg>
);

const Balloons = () => (
  <svg viewBox="0 0 48 48" width="56%" aria-hidden="true" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round">
    <ellipse cx="18" cy="17" rx="8" ry="10" />
    <ellipse cx="31" cy="20" rx="7" ry="9" />
    <path d="M18 27c0 5-2 8 2 14M31 29c0 4 2 7-3 12" />
  </svg>
);

const ShieldBolt = () => (
  <svg viewBox="0 0 48 48" width="56%" aria-hidden="true" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinejoin="round">
    <path d="M24 5 9 11v11c0 10 6.5 17.5 15 21 8.5-3.5 15-11 15-21V11z" />
    <path d="M26 15l-7 11h6l-2 8 7-11h-6z" fill="#fff" stroke="none" />
  </svg>
);

/** Hero graphic: a central check tile wired by branching lines to floating tiles and people; dots run along the wires. */
function HeroGraph() {
  const wires = [
    'M 140 150 L 432 150', // left person → hub
    'M 568 150 L 862 150', // hub → eyes
    'M 248 46 L 292 46 L 350 150 L 432 150', // bulb
    'M 268 242 L 318 242 L 372 150 L 432 150', // balloons
    'M 752 48 L 706 48 L 650 150 L 568 150', // shield
    'M 738 240 L 688 240 L 630 150 L 568 150', // small person
  ];
  const joints = [[292, 46], [318, 242], [706, 48], [688, 240]];
  return (
    <div className="lp-graph" aria-hidden="true">
      <svg viewBox="0 0 1000 300" preserveAspectRatio="none">
        {wires.map((d, i) => (
          <g key={i}>
            <path d={d} className="lp-wire" />
            <circle r="3.4" className="lp-spark">
              <animateMotion dur={`${2.8 + (i % 3) * 0.7}s`} repeatCount="indefinite" begin={`${1.6 + i * 0.4}s`} path={d} keyPoints={i === 1 ? '1;0' : '0;1'} keyTimes="0;1" calcMode="linear" />
            </circle>
          </g>
        ))}
        {joints.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" className="lp-joint" />)}
      </svg>
      <span className="lp-node avatar big" style={{ left: '8.6%', top: '50%', '--i': 0 } as React.CSSProperties}>
        <Person hair="#6b3f24" skin="#f1c9a5" shirt="#2f6fb3" />
      </span>
      <span className="lp-node tile yellow" style={{ left: '21%', top: '15.3%', '--i': 1 } as React.CSSProperties}><Lightbulb size={28} /></span>
      <span className="lp-node tile sky" style={{ left: '23.2%', top: '80.6%', '--i': 2 } as React.CSSProperties}><Balloons /></span>
      <span className="lp-node tile orange" style={{ left: '78.8%', top: '16%', '--i': 3 } as React.CSSProperties}><ShieldBolt /></span>
      <span className="lp-node tile white eyes" style={{ left: '91.6%', top: '50%', '--i': 4 } as React.CSSProperties}><Eyes /></span>
      <span className="lp-node avatar small" style={{ left: '77.2%', top: '80%', '--i': 5 } as React.CSSProperties}>
        <Person hair="#2b1d16" skin="#e0ac84" shirt="#e76f51" />
      </span>
      <span className="lp-node hub">
        <CheckCircle2 size={50} strokeWidth={1.5} />
      </span>
    </div>
  );
}

function Hero({ s }: { s: Section }) {
  const words = (s.title || '').split(' ');
  return (
    <section className="lp-hero" id="top">
      <HeroGraph />
      <h1 aria-label={s.title}>
        {words.map((w, i) => (
          <span key={i} className="lp-word" style={{ '--i': i } as React.CSSProperties} aria-hidden="true">
            {w}&nbsp;
          </span>
        ))}
      </h1>
      <Reveal as="div" className="lp-lead" delay={250}>
        <p>{s.subtitle}</p>
      </Reveal>
      <Reveal className="lp-hero-cta" delay={350}>
        <a href="#contact" className="lp-btn orange lg">
          {s.primary_button_text || 'Request a demo'} <ArrowRight size={16} />
        </a>
        <Link to="/register" className="lp-btn light lg">{s.secondary_button_text || 'Start free trial'}</Link>
      </Reveal>
      {s.stats?.length ? (
        <Reveal className="lp-stats" delay={450}>
          {s.stats.map((st) => (
            <div key={st.label}>
              <b>{st.value}</b>
              <span>{st.label}</span>
            </div>
          ))}
        </Reveal>
      ) : null}
    </section>
  );
}

function TrendCard() {
  const [range, setRange] = useState<'Daily' | 'Weekly' | 'Monthly'>('Monthly');
  const data = { Daily: [40, 62, 55, 78, 66, 84, 72], Weekly: [58, 70, 64, 88, 74, 92, 81], Monthly: [64, 76, 70, 90, 82, 95, 88] }[range];
  return (
    <div className="lp-trend">
      <div className="lp-mock-head">
        <b>Attendance &amp; leave trend</b>
        <div className="lp-tabs">
          {(['Daily', 'Weekly', 'Monthly'] as const).map((r) => (
            <button key={r} type="button" className={r === range ? 'on' : ''} onClick={() => setRange(r)}>{r}</button>
          ))}
        </div>
      </div>
      <div className="lp-trend-bars">
        {data.map((v, i) => (
          <i key={`${range}-${i}`} style={{ height: `${v}%`, '--i': i } as React.CSSProperties}>{i === 5 ? <em>{v}%</em> : null}</i>
        ))}
      </div>
    </div>
  );
}

function TeamCard() {
  const people = ['AK', 'PR', 'SN', 'VR', 'MD', 'RJ', 'NG', 'TS'];
  return (
    <div className="lp-team">
      <div className="lp-orbit">
        {people.map((p, i) => (
          <span key={p} className={`lp-orb t${i % 4}`} style={{ '--a': `${(360 / people.length) * i}deg` } as React.CSSProperties}>{p}</span>
        ))}
      </div>
      <span className="lp-team-core"><Users size={26} /></span>
    </div>
  );
}

function Product() {
  return (
    <section className="lp-section lp-product" id="product">
      <SectionHead eyebrow="Built for everyone" title="One platform, every role" subtitle="From a 20-person startup to a multi-branch enterprise, everyone works from the same live data." />
      <div className="lp-bento">
        <Reveal className="lp-card" delay={100}>
          <AttendanceCard />
          <h3>For HR professionals</h3>
          <p>One system for employees, attendance, leave, documents and payroll.</p>
        </Reveal>
        <Reveal className="lp-card feature" delay={200}>
          <PulseCard />
          <h3>For managers &amp; leaders</h3>
          <p>Approve on the go and see up-to-date numbers for your team.</p>
        </Reveal>
        <Reveal className="lp-card" delay={300}>
          <ComplianceCard />
          <h3>For finance &amp; compliance</h3>
          <p>PF, ESIC, PT, LWF and TDS calculated for every state, with challans.</p>
        </Reveal>
      </div>
      <div className="lp-bento two">
        <Reveal className="lp-card wide" delay={100}>
          <TrendCard />
          <h3>Reports that answer questions</h3>
          <p>Live charts and a formatted Excel report for management, every month.</p>
        </Reveal>
        <Reveal className="lp-card" delay={200}>
          <TeamCard />
          <h3>For every employee</h3>
          <p>Self-service on web and mobile: punch in, leave, payslips, claims and goals.</p>
        </Reveal>
      </div>
    </section>
  );
}

/** Services from the integration catalog, shown with their own logos (trademarks of their owners). */
const TOOLS = [
  { name: 'Gmail', desc: 'Payslips, approvals and alerts sent from your Google Workspace domain', logo: GmailLogo },
  { name: 'Google Calendar', desc: 'Interviews and meetings synced to your team calendar', logo: GoogleCalendarLogo },
  { name: 'Google Workspace', desc: 'Employees sign in with their Google account', logo: GoogleLogo },
  { name: 'Microsoft 365', desc: 'Single sign-on with Microsoft Entra ID', logo: MicrosoftLogo },
  { name: 'Outlook', desc: 'Send HR mail through your Microsoft 365 mailbox', logo: OutlookLogo },
  { name: 'WhatsApp', desc: 'Leave, payslip and approval alerts on WhatsApp', logo: WhatsAppLogo },
  { name: 'Razorpay', desc: 'Pay your subscription with UPI, cards or net banking', logo: RazorpayLogo },
  { name: 'Stripe', desc: 'International card payments for your subscription', logo: StripeLogo },
  { name: 'Amazon S3', desc: 'Keep documents and receipts in your own private bucket', logo: AwsS3Logo },
  { name: 'Twilio', desc: 'SMS and WhatsApp messages for OTPs and reminders', logo: TwilioLogo },
];

function Integrations() {
  const [active, setActive] = useState(1);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => setActive((a) => (a + 1) % TOOLS.length), 2400);
    return () => window.clearInterval(t);
  }, [paused]);
  const tool = TOOLS[active]!;
  return (
    <section className="lp-section">
      <div className="lp-integrate" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        <Reveal className="lp-head">
          <span className="lp-gear"><Cog size={22} /><Cog size={14} className="small" /></span>
          <h2>Integrate with your existing tools in seconds</h2>
        </Reveal>
        <div className="lp-arc" role="listbox" aria-label="Integrations">
          {TOOLS.map((t, i) => {
            let off = i - active;
            if (off > TOOLS.length / 2) off -= TOOLS.length;
            if (off < -TOOLS.length / 2) off += TOOLS.length;
            const Logo = t.logo;
            const far = Math.abs(off) > 2;
            return (
              <button
                key={t.name}
                type="button"
                role="option"
                aria-selected={off === 0}
                aria-label={t.name}
                className={`lp-arc-tile${off === 0 ? ' on' : ''}`}
                style={{ '--o': off, opacity: far ? 0 : 1, pointerEvents: far ? 'none' : undefined } as React.CSSProperties}
                onClick={() => setActive(i)}
              >
                <span><Logo size={70} /></span>
              </button>
            );
          })}
        </div>
        <div className="lp-arc-caption" key={tool.name}>
          <b>{tool.name}</b>
          <small>{tool.desc}</small>
        </div>
      </div>
    </section>
  );
}

function Marquee() {
  const items = ['IT services', 'Manufacturing', 'Retail', 'Healthcare', 'Education', 'Logistics', 'BFSI', 'Hospitality', 'Startups', 'Agencies'];
  return (
    <div className="lp-marquee" aria-label="Built for every industry">
      <span className="lp-marquee-label">Built for every Indian workplace</span>
      <div className="lp-marquee-view">
        <div className="lp-marquee-track">
          {[...items, ...items].map((t, i) => (
            <span key={i} aria-hidden={i >= items.length}>{t}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function SectionHead({ eyebrow, title, subtitle }: { eyebrow: string; title?: string; subtitle?: string }) {
  return (
    <Reveal className="lp-head">
      <span className="lp-eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
      {subtitle ? <p>{subtitle}</p> : null}
    </Reveal>
  );
}

function Features({ s }: { s: Section }) {
  return (
    <section className="lp-section" id="features">
      <SectionHead eyebrow="Platform" title={s.title} subtitle={s.description || s.subtitle} />
      <div className="lp-grid3">
        {(s.features ?? []).map((f, i) => {
          const Icon = iconOf(f.icon);
          return (
            <Reveal key={f.title} className="lp-feature" delay={i * 70}>
              <span className="lp-feature-ico"><Icon size={20} /></span>
              <h3>{f.title}</h3>
              <p>{f.description}</p>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

function Why({ s }: { s: Section }) {
  return (
    <section className="lp-section lp-why">
      <div className="lp-why-grid">
        <Reveal className="lp-why-intro">
          <span className="lp-eyebrow">Why Career Creed</span>
          <h2>{s.title}</h2>
          <p>{s.subtitle}</p>
          <Link to="/register" className="lp-btn dark">Try it free <ArrowRight size={15} /></Link>
        </Reveal>
        <div className="lp-why-list">
          {(s.reasons ?? []).map((r, i) => {
            const Icon = iconOf(r.icon);
            return (
              <Reveal key={r.title} className="lp-reason" delay={i * 80}>
                <span><Icon size={18} /></span>
                <div>
                  <h3>{r.title}</h3>
                  <p>{r.description}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Steps({ s }: { s: Section }) {
  return (
    <section className="lp-section">
      <SectionHead eyebrow="Getting started" title={s.title} />
      <ol className="lp-steps">
        {(s.steps ?? []).map((st, i) => (
          <Reveal as="li" key={st.title} delay={i * 120}>
            <span className="lp-step-n">{i + 1}</span>
            <h3>{st.title}</h3>
            <p>{st.description}</p>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}

function Testimonials({ s }: { s: Section }) {
  const list = s.testimonials ?? [];
  const [i, setI] = useState(0);
  if (!list.length) return null;
  const t = list[i % list.length]!;
  return (
    <section className="lp-section lp-quotes">
      <SectionHead eyebrow="Customers" title={s.title} />
      <Reveal className="lp-quote-wrap">
        <div className="lp-quote-ghost l" aria-hidden="true" />
        <figure className="lp-quote" key={i}>
          <span className="lp-avatar">{t.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</span>
          <figcaption>
            <b>{t.name}</b>
            <small>{[t.role, t.company].filter(Boolean).join(' at ')}</small>
          </figcaption>
          <div className="lp-stars" aria-label={`${t.rating ?? 5} out of 5`}>
            {Array.from({ length: 5 }).map((_, k) => <Star key={k} size={14} className={k < (t.rating ?? 5) ? 'on' : ''} />)}
            <span>{(t.rating ?? 5).toFixed(1)}</span>
          </div>
          <blockquote>“{t.content}”</blockquote>
        </figure>
        <div className="lp-quote-ghost r" aria-hidden="true" />
      </Reveal>
      {list.length > 1 ? (
        <div className="lp-quote-nav">
          <button type="button" aria-label="Previous" onClick={() => setI((v) => (v - 1 + list.length) % list.length)}><ChevronLeft size={16} /></button>
          <button type="button" aria-label="Next" onClick={() => setI((v) => (v + 1) % list.length)}><ChevronRight size={16} /></button>
        </div>
      ) : null}
    </section>
  );
}

function Pricing({ s, plans }: { s: Section; plans: Plan[] }) {
  const [yearly, setYearly] = useState(false);
  const hasYearly = plans.some((p) => p.yearlyPrice);
  const featured = plans.length >= 3 ? plans[1]?.id : plans.find((p) => p.price > 0)?.id;
  if (!plans.length) return null;
  return (
    <section className="lp-section" id="pricing">
      <SectionHead eyebrow="Pricing" title={s.title} subtitle={s.subtitle} />
      {hasYearly ? (
        <Reveal className="lp-toggle">
          <button type="button" className={!yearly ? 'on' : ''} onClick={() => setYearly(false)}>Monthly</button>
          <button type="button" className={yearly ? 'on' : ''} onClick={() => setYearly(true)}>Yearly</button>
        </Reveal>
      ) : null}
      <div className={`lp-plans n${Math.min(plans.length, 4)}`}>
        {plans.map((p, i) => {
          const price = yearly && p.yearlyPrice ? p.yearlyPrice : p.price;
          return (
            <Reveal key={p.id} className={`lp-plan${p.id === featured ? ' featured' : ''}`} delay={i * 90}>
              {p.id === featured ? <span className="lp-plan-tag">Most popular</span> : null}
              <h3>{p.name}</h3>
              <p className="lp-plan-desc">{p.description || 'Everything you need to run HR.'}</p>
              <div className="lp-price">
                <b>{price > 0 ? rupees(price) : 'Free'}</b>
                {price > 0 ? <span>/{yearly && p.yearlyPrice ? 'year' : p.duration?.toLowerCase().startsWith('year') ? 'year' : 'month'}</span> : null}
              </div>
              <ul>
                <li><Check size={14} /> {p.limits.employees > 0 ? `Up to ${p.limits.employees} employees` : 'Unlimited employees'}</li>
                <li><Check size={14} /> {p.limits.users > 0 ? `${p.limits.users} admin users` : 'Unlimited admin users'}</li>
                {p.limits.storage > 0 ? <li><Check size={14} /> {p.limits.storage} GB storage</li> : null}
                <li><Check size={14} /> Statutory payroll &amp; payslips</li>
                {p.trialDays > 0 ? <li><Check size={14} /> {p.trialDays}-day free trial</li> : null}
              </ul>
              <Link to={`/register?plan=${p.id}`} className={`lp-btn ${p.id === featured ? 'dark' : 'light'} block`}>
                {p.trialDays > 0 || p.price === 0 ? 'Start free' : 'Get started'}
              </Link>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

function Faq({ s }: { s: Section }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="lp-section lp-faq" id="faq">
      <SectionHead eyebrow="FAQ" title={s.title} subtitle={s.subtitle} />
      <div className="lp-faq-list">
        {(s.faqs ?? []).map((f, i) => (
          <Reveal key={f.question} className={`lp-qa${open === i ? ' open' : ''}`} delay={i * 50}>
            <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              {f.question}
              <ChevronDown size={18} />
            </button>
            <div className="lp-qa-body">
              <p>{f.answer}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function CtaBand() {
  return (
    <section className="lp-section">
      <Reveal className="lp-cta">
        <i className="lp-cta-glow" aria-hidden="true" />
        <h2>Ready to run HR on autopilot?</h2>
        <p>Set up your company today. Free to start, no card needed.</p>
        <div>
          <Link to="/register" className="lp-btn white lg">Start free trial <ArrowRight size={16} /></Link>
          <a href="#contact" className="lp-btn outline lg">Book a demo</a>
        </div>
      </Reveal>
    </section>
  );
}

function Contact({ s, n, email, phone, address }: { s?: Section; n?: Section; email: string | null; phone: string | null; address: string | null }) {
  const [form, setForm] = useState({ name: '', email: '', subject: 'Product demo', message: '' });
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sub, setSub] = useState('');
  const [subDone, setSubDone] = useState<string | null>(null);
  const [subErr, setSubErr] = useState<string | null>(null);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!form.name.trim() || !/^\S+@\S+\.\S+$/.test(form.email) || !form.message.trim()) {
      setErr('Please fill in your name, a valid email and a message.');
      return;
    }
    setBusy(true);
    try {
      const r = await http.post<{ message: string }>('/public/contact', form, { auth: false });
      setSent(r.message);
    } catch (x) {
      setErr(errorMessage(x));
    } finally {
      setBusy(false);
    }
  };
  const subscribe = async (e: FormEvent) => {
    e.preventDefault();
    setSubErr(null);
    try {
      const r = await http.post<{ message: string }>('/public/subscribe', { email: sub }, { auth: false });
      setSubDone(r.message);
    } catch (x) {
      setSubErr(errorMessage(x));
    }
  };

  return (
    <section className="lp-section" id="contact">
      <div className="lp-contact">
        {s ? (
          <Reveal className="lp-contact-info">
            <span className="lp-eyebrow">Contact</span>
            <h2>{s.title}</h2>
            <p>{s.subtitle}</p>
            <ul>
              {email ? <li><Mail size={16} /> <a href={`mailto:${email}`}>{email}</a></li> : null}
              {phone ? <li><Clock size={16} /> {phone}</li> : null}
              {address ? <li><Layers size={16} /> {address}</li> : null}
            </ul>
            {n ? (
              <div className="lp-news">
                <b>{n.title}</b>
                <small>{n.subtitle}</small>
                {subDone ? (
                  <p className="lp-ok"><CheckCircle2 size={15} /> {subDone}</p>
                ) : (
                  <form onSubmit={(e) => void subscribe(e)}>
                    <input type="email" required placeholder="you@company.com" value={sub} onChange={(e) => setSub(e.target.value)} aria-label="Email for newsletter" />
                    <button type="submit" className="lp-btn dark sm" aria-label="Subscribe"><Send size={14} /></button>
                  </form>
                )}
                {subErr ? <small className="lp-err">{subErr}</small> : null}
              </div>
            ) : null}
          </Reveal>
        ) : null}
        {s ? (
          <Reveal className="lp-form" delay={120}>
            {sent ? (
              <div className="lp-sent">
                <span><CheckCircle2 size={26} /></span>
                <h3>Message sent</h3>
                <p>{sent}</p>
              </div>
            ) : (
              <form onSubmit={(e) => void send(e)} noValidate>
                <div className="lp-two">
                  <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" /></label>
                  <label>Work email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" /></label>
                </div>
                <label>Topic
                  <select value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}>
                    {['Product demo', 'Pricing', 'Payroll & compliance', 'Biometric integration', 'Support', 'Other'].map((o) => <option key={o}>{o}</option>)}
                  </select>
                </label>
                <label>Message<textarea rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Tell us about your company and team size" /></label>
                {err ? <p className="lp-err" role="alert">{err}</p> : null}
                <button type="submit" className="lp-btn dark block" disabled={busy}>{busy ? 'Sending…' : 'Send message'} <Send size={15} /></button>
              </form>
            )}
          </Reveal>
        ) : null}
      </div>
    </section>
  );
}

function Footer({ logo, name, description, pages, links }: { logo: string | null; name: string; description?: string; pages: { title: string; slug: string }[]; links: { name: string; href: string }[] }) {
  return (
    <footer className="lp-footer">
      <div className="lp-footer-top">
        <div>
          <a className="lp-logo" href="#top">{logo ? <img src={logo} alt={name} /> : <><span className="lp-mark">CC</span><b>{name}</b></>}</a>
          <p>{description}</p>
        </div>
        <div>
          <b>Product</b>
          {links.map((l) => <a key={l.href} href={l.href}>{l.name}</a>)}
        </div>
        <div>
          <b>Account</b>
          <Link to="/login">Sign in</Link>
          <Link to="/register">Start free trial</Link>
          <Link to="/reset-password">Forgot password</Link>
        </div>
        {pages.length ? (
          <div>
            <b>Company</b>
            {pages.map((p) => <Link key={p.slug} to={`/page/${p.slug}`}>{p.title}</Link>)}
          </div>
        ) : null}
      </div>
      <div className="lp-footer-bottom">
        <span>© {new Date().getFullYear()} {name}. All rights reserved.</span>
        <span className="lp-legal-note">Google, Microsoft, WhatsApp, Razorpay, Stripe, Amazon and Twilio logos are trademarks of their owners.</span>
        <span>Made in India</span>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ page */

const FALLBACK_LINKS = [{ name: 'Product', href: '#product' }, { name: 'Features', href: '#features' }, { name: 'Pricing', href: '#pricing' }, { name: 'FAQ', href: '#faq' }];

export function usePublicSite() {
  return useQuery<Site>({ queryKey: ['public-site'], queryFn: () => http.get<Site>('/public/site', undefined), staleTime: 5 * 60_000, retry: 1 });
}

/** Public landing page at `/` for signed-out visitors (content: Settings → Landing page; prices: plans). */
export default function LandingPage() {
  const site = usePublicSite();
  const brand = useBranding();
  const ref = useRef<HTMLDivElement>(null);
  useReveal();

  const sections = useMemo(() => {
    const list = site.data?.settings.sections?.sections ?? [];
    const vis = site.data?.settings.sections?.section_visibility ?? {};
    const map: Record<string, Section> = {};
    list.forEach((s) => {
      if (vis[s.key] !== false) map[s.key] = s;
    });
    return map;
  }, [site.data]);

  useEffect(() => {
    const prev = document.title;
    document.title = `${brand.title || 'Career Creed HRMS'} — HR, payroll & attendance for India`;
    return () => {
      document.title = prev;
    };
  }, [brand.title]);

  if (site.isLoading) return <div className="lp lp-loading"><span className="lp-mark">CC</span></div>;
  if (site.isError || !site.data) return <Navigate to="/login" replace />;
  if (!site.data.enabled) return <Navigate to="/login" replace />;

  const name = brand.title || site.data.settings.company_name || 'Career Creed HRMS';
  const logo = brand.logoLight;
  const header = sections.header as (Section & { links?: { name: string; href: string }[] }) | undefined;
  const links = header?.links?.length ? header.links : FALLBACK_LINKS;
  const s = site.data.settings;

  return (
    <div className="lp" ref={ref}>
      <div className="lp-canvas">
        <Nav logo={logo} name={name} cta={header?.cta_text || 'Start free trial'} links={links} />
        {sections.hero ? <Hero s={sections.hero} /> : null}
      </div>
      <Product />
      <Integrations />
      <Marquee />
      {sections.features ? <Features s={sections.features} /> : null}
      {sections.why_choose_us ? <Why s={sections.why_choose_us} /> : null}
      {sections.how_it_works ? <Steps s={sections.how_it_works} /> : null}
      {sections.testimonials ? <Testimonials s={sections.testimonials} /> : null}
      {sections.plans ? <Pricing s={sections.plans} plans={site.data.plans} /> : null}
      {sections.faq ? <Faq s={sections.faq} /> : null}
      <CtaBand />
      {sections.contact ? <Contact s={sections.contact} n={sections.newsletter} email={s.contact_email} phone={s.contact_phone} address={s.contact_address} /> : null}
      <Footer logo={logo} name={name} description={sections.footer?.description} pages={site.data.pages} links={links} />
    </div>
  );
}
