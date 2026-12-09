import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { BrandMark } from '@/components/brand/BrandMark';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { useAuthStore } from '@/store/auth';
import { API_BASE_URL, errorMessage } from '@/lib/http';

export function LoginPage() {
  const token = useAuthStore((s) => s.token);
  const login = useAuthStore((s) => s.login);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);

  if (token) return <Navigate to={from} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Sign-in failed'));
      setShake((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const capsCheck = (event: KeyboardEvent<HTMLInputElement>) => setCaps(event.getModifierState?.('CapsLock') ?? false);

  return (
    <AuthLayout mode="login">
      <form key={shake} className={`card auth-card${shake ? ' shake' : ''}`} onSubmit={(event) => void submit(event)} noValidate>
        <BrandMark subtitle="Sign in to your workspace" style={{ marginBottom: 6 }} />
        <h2 className="auth-title">Welcome back</h2>
        <p className="auth-sub">Enter your work email and password to continue.</p>

        <div className="field auth-field" style={{ '--i': 0 } as React.CSSProperties}>
          <label htmlFor="login-email">Email</label>
          <div className="auth-input">
            <Mail size={16} aria-hidden="true" />
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              placeholder="you@company.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoFocus
            />
          </div>
        </div>
        <div className="field auth-field" style={{ '--i': 1 } as React.CSSProperties}>
          <label htmlFor="login-password">Password</label>
          <div className="auth-input">
            <Lock size={16} aria-hidden="true" />
            <input
              id="login-password"
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              onKeyUp={capsCheck}
              onKeyDown={capsCheck}
              required
            />
            <button type="button" className="auth-eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide typed text' : 'Show typed text'} aria-pressed={show}>
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {caps ? <span className="auth-hint">Caps Lock is on</span> : null}
          {error ? (
            <span className="err" role="alert">
              {error}
            </span>
          ) : null}
        </div>

        <div className="auth-row auth-field" style={{ '--i': 2 } as React.CSSProperties}>
          <span />
          <Link to="/reset-password">Forgot password?</Link>
        </div>

        <button type="submit" className="auth-submit auth-field" style={{ '--i': 3 } as React.CSSProperties} disabled={busy || !email || !password}>
          {busy ? <span className="auth-spinner" aria-hidden="true" /> : null}
          <span>{busy ? 'Signing in…' : 'Sign in'}</span>
          {busy ? null : <ArrowRight size={16} aria-hidden="true" />}
        </button>

        <p className="auth-foot auth-field" style={{ '--i': 4 } as React.CSSProperties}>
          New company? <Link to="/register">Create an account</Link>
        </p>
        {import.meta.env.DEV ? <small className="auth-api">API · {API_BASE_URL}</small> : null}
      </form>
    </AuthLayout>
  );
}

export default LoginPage;
