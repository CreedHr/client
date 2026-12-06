import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { errorMessage, http, HttpError } from '@/lib/http';

/** Set a password from an e-mailed link (password reset and new-employee welcome mails). */
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const email = params.get('email') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await http.post('/auth/reset-password', { token, email, password, password_confirmation: confirm }, { auth: false });
      setDone(true);
    } catch (err) {
      setError(err instanceof HttpError && err.errors ? (Object.values(err.errors)[0]?.[0] ?? errorMessage(err)) : errorMessage(err));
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
            <b>Set your password</b>
            <small>{email}</small>
          </div>
        </div>
        {!token || !email ? (
          <p className="mut">This link is incomplete. Ask for a new one from the sign-in page.</p>
        ) : done ? (
          <p>
            Your password is set. <Link to="/login">Sign in</Link>
          </p>
        ) : (
          <>
            <div className="field">
              <label htmlFor="reset-password">New password</label>
              <input id="reset-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
            </div>
            <div className="field">
              <label htmlFor="reset-confirm">Repeat the password</label>
              <input id="reset-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              {error ? (
                <span className="err" role="alert">
                  {error}
                </span>
              ) : null}
            </div>
            <Button type="submit" icon={<KeyRound size={15} />} disabled={busy || !password || !confirm} style={{ width: '100%' }}>
              {busy ? 'Saving…' : 'Set password'}
            </Button>
          </>
        )}
        <small className="login-foot">
          <Link to="/login">Back to sign in</Link>
        </small>
      </form>
    </div>
  );
}
