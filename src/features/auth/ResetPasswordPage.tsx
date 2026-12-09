import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, MailCheck } from 'lucide-react';
import { BrandMark } from '@/components/brand/BrandMark';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { errorMessage, http, HttpError } from '@/lib/http';

/**
 * Without a token: "Forgot password" — e-mails a reset link (POST /auth/forgot-password).
 * With ?token=&email= (reset and new-employee welcome mails): set a new password.
 */
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const linkEmail = params.get('email') ?? '';
  const [email, setEmail] = useState(linkEmail);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setting = Boolean(token && linkEmail);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (setting && password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    if (!setting && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter the email you sign in with.');
      return;
    }
    setBusy(true);
    try {
      if (setting) {
        await http.post('/auth/reset-password', { token, email: linkEmail, password, password_confirmation: confirm }, { auth: false });
        setDone('Your password is set. You can sign in now.');
      } else {
        await http.post('/auth/forgot-password', { email: email.trim() }, { auth: false });
        // same answer whether or not the address exists, so accounts cannot be discovered from here
        setDone(`If ${email.trim()} has an account, a reset link is on its way. It expires in 60 minutes.`);
      }
    } catch (err) {
      setError(err instanceof HttpError && err.errors ? (Object.values(err.errors)[0]?.[0] ?? errorMessage(err)) : errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const strong = password.length >= 12 && /[A-Z]/.test(password) && /\d/.test(password);

  return (
    <AuthLayout mode="login">
      <form className="card auth-card" onSubmit={(event) => void submit(event)} noValidate>
        <BrandMark subtitle={setting ? linkEmail : 'Account recovery'} style={{ marginBottom: 6 }} />
        <h2 className="auth-title">{setting ? 'Set a new password' : 'Forgot your password?'}</h2>
        <p className="auth-sub">
          {setting ? 'Choose a password you have not used here before.' : 'Enter your work email and we will send you a link to reset it.'}
        </p>

        {done ? (
          <div className="auth-done" role="status">
            <span>
              <MailCheck size={22} />
            </span>
            <p>{done}</p>
            <Link className="auth-submit" to="/login">
              <span>Back to sign in</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        ) : setting ? (
          <>
            <div className="field auth-field" style={{ '--i': 0 } as React.CSSProperties}>
              <label htmlFor="reset-password">New password</label>
              <div className="auth-input">
                <Lock size={16} aria-hidden="true" />
                <input id="reset-password" type={show ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
                <button type="button" className="auth-eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide typed text' : 'Show typed text'} aria-pressed={show}>
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {password ? <span className="auth-hint">{strong ? 'Strong password' : 'Tip: 12+ characters with a capital letter and a number'}</span> : null}
            </div>
            <div className="field auth-field" style={{ '--i': 1 } as React.CSSProperties}>
              <label htmlFor="reset-confirm">Repeat the password</label>
              <div className="auth-input">
                <KeyRound size={16} aria-hidden="true" />
                <input id="reset-confirm" type={show ? 'text' : 'password'} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </div>
              {error ? (
                <span className="err" role="alert">
                  {error}
                </span>
              ) : null}
            </div>
            <button type="submit" className="auth-submit auth-field" style={{ '--i': 2 } as React.CSSProperties} disabled={busy || !password || !confirm}>
              {busy ? <span className="auth-spinner" aria-hidden="true" /> : null}
              <span>{busy ? 'Saving…' : 'Set password'}</span>
            </button>
          </>
        ) : (
          <>
            <div className="field auth-field" style={{ '--i': 0 } as React.CSSProperties}>
              <label htmlFor="forgot-email">Email</label>
              <div className="auth-input">
                <Mail size={16} aria-hidden="true" />
                <input id="forgot-email" type="email" autoComplete="username" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
              </div>
              {error ? (
                <span className="err" role="alert">
                  {error}
                </span>
              ) : null}
            </div>
            <button type="submit" className="auth-submit auth-field" style={{ '--i': 1 } as React.CSSProperties} disabled={busy || !email}>
              {busy ? <span className="auth-spinner" aria-hidden="true" /> : null}
              <span>{busy ? 'Sending…' : 'Send reset link'}</span>
              {busy ? null : <ArrowRight size={16} aria-hidden="true" />}
            </button>
          </>
        )}

        {done ? null : (
          <p className="auth-foot">
            <Link to="/login">
              <ArrowLeft size={13} style={{ verticalAlign: '-2px' }} /> Back to sign in
            </Link>
          </p>
        )}
      </form>
    </AuthLayout>
  );
}
