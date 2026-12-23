import { useState, type FormEvent } from 'react';
import { BrandMark } from '@/components/brand/BrandMark';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Building2, Eye, EyeOff, Gift, KeyRound, Lock, Mail, MailCheck, type LucideIcon } from 'lucide-react';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { useAuthStore } from '@/store/auth';
import { errorMessage, HttpError } from '@/lib/http';

/** Public company sign-up → POST /auth/register. `?ref=CODE` pre-fills a referral code. */
export function RegisterPage() {
  const token = useAuthStore((s) => s.token);
  const register = useAuthStore((s) => s.register);
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '', referral: params.get('ref') ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  if (token) return <Navigate to="/" replace />;

  const set = (key: keyof typeof values) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const local: Record<string, string> = {};
    if (!values.name.trim()) local.name = 'Company name is required.';
    if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) local.email = 'Enter a valid email.';
    if (values.password.length < 8) local.password = 'At least 8 characters.';
    if (values.confirm !== values.password) local.confirm = 'Passwords do not match.';
    setErrors(local);
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      const result = await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        password_confirmation: values.confirm,
        referral_code: values.referral.trim() || undefined,
        plan: params.get('plan') || undefined,
      });
      if (result.verify) setNotice(result.message ?? 'Check your email to verify your account, then sign in.');
      // a paid plan without a free trial goes straight to checkout
      else navigate(result.checkoutPlan ? `/plans?plan=${result.checkoutPlan}` : '/', { replace: true });
    } catch (err) {
      if (err instanceof HttpError && err.errors) {
        const mapped: Record<string, string> = {};
        Object.entries(err.errors).forEach(([key, messages]) => {
          mapped[key === 'password_confirmation' ? 'confirm' : key === 'referral_code' ? 'referral' : key] = messages[0];
        });
        setErrors(mapped);
      } else {
        setErrors({ _: errorMessage(err, 'Sign-up failed') });
      }
    } finally {
      setBusy(false);
    }
  };

  // 0–4: length, mixed case, digit, symbol, 12+ characters
  const pw = values.password;
  const score = pw ? [pw.length >= 8, /[a-z]/.test(pw) && /[A-Z]/.test(pw), /\d/.test(pw), /[^A-Za-z0-9]/.test(pw), pw.length >= 12].filter(Boolean).length : 0;
  const strength = ['', 'Weak', 'Fair', 'Good', 'Strong', 'Excellent'][score];

  const field = (key: keyof typeof values, label: string, type: string, autoComplete: string, Icon: LucideIcon, index: number, placeholder = '') => (
    <div className="field auth-field" style={{ '--i': index } as React.CSSProperties}>
      <label htmlFor={`register-${key}`}>{label}</label>
      <div className="auth-input">
        <Icon size={16} aria-hidden="true" />
        <input
          id={`register-${key}`}
          type={type === 'password' && show ? 'text' : type}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={values[key]}
          onChange={set(key)}
          aria-invalid={Boolean(errors[key])}
        />
        {key === 'password' ? (
          <button type="button" className="auth-eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide typed text' : 'Show typed text'} aria-pressed={show}>
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        ) : null}
      </div>
      {key === 'password' && pw ? (
        <div className="auth-strength" data-score={score}>
          <i>
            <i style={{ width: `${(score / 5) * 100}%` }} />
          </i>
          <small>{strength}</small>
        </div>
      ) : null}
      {errors[key] ? (
        <span className="err" role="alert">
          {errors[key]}
        </span>
      ) : null}
    </div>
  );

  return (
    <AuthLayout mode="register">
      <form className="card auth-card" onSubmit={(event) => void submit(event)} noValidate>
        <BrandMark subtitle="Create your company workspace" style={{ marginBottom: 6 }} />
        <h2 className="auth-title">Start your free trial</h2>
        <p className="auth-sub">Set up your company in under a minute. You can invite your team right after.</p>

        {notice ? (
          <div className="auth-done" role="status">
            <span>
              <MailCheck size={22} />
            </span>
            <p>{notice}</p>
            <Link className="auth-submit" to="/login">
              <span>Go to sign in</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <>
            {field('name', 'Company name', 'text', 'organization', Building2, 0, 'Acme Technologies Pvt. Ltd.')}
            {field('email', 'Work email', 'email', 'email', Mail, 1, 'you@company.com')}
            <div className="auth-two">
              {field('password', 'Password', 'password', 'new-password', Lock, 2)}
              {field('confirm', 'Confirm password', 'password', 'new-password', KeyRound, 3)}
            </div>
            {field('referral', 'Referral code (optional)', 'text', 'off', Gift, 4)}
            {errors._ ? (
              <span className="err" role="alert">
                {errors._}
              </span>
            ) : null}
            <button type="submit" className="auth-submit auth-field" style={{ '--i': 5 } as React.CSSProperties} disabled={busy}>
              {busy ? <span className="auth-spinner" aria-hidden="true" /> : null}
              <span>{busy ? 'Creating your workspace…' : 'Create account'}</span>
              {busy ? null : <ArrowRight size={16} aria-hidden="true" />}
            </button>
            <p className="auth-legal auth-field" style={{ '--i': 6 } as React.CSSProperties}>By creating an account you agree to the terms of service and privacy policy.</p>
          </>
        )}

        <p className="auth-foot">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}

export default RegisterPage;
