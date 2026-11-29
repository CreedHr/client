import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  const [error, setError] = useState('');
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
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-screen">
      <form className="card login-card" onSubmit={(event) => void submit(event)} noValidate>
        <div className="brand" style={{ marginBottom: 18 }}>
          <div className="brand-mark">CC</div>
          <div className="brand-text">
            <b>Career Creed HRMS</b>
            <small>Sign in to your workspace</small>
          </div>
        </div>

        <div className="field">
          <label htmlFor="login-email">Email</label>
          <input
            id="login-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoFocus
          />
        </div>
        <div className="field">
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          {error ? (
            <span className="err" role="alert">
              {error}
            </span>
          ) : null}
        </div>

        <Button type="submit" icon={<LogIn size={15} />} disabled={busy || !email || !password} style={{ width: '100%' }}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>

        <small className="login-foot">
          New company? <Link to="/register">Create an account</Link> · API · {API_BASE_URL}
        </small>
      </form>
    </div>
  );
}

export default LoginPage;
