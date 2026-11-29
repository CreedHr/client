import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/store/auth';
import { errorMessage, HttpError } from '@/lib/http';

/** Public company sign-up (QA M1-B1) → POST /auth/register. `?ref=CODE` pre-fills a referral code. */
export function RegisterPage() {
  const token = useAuthStore((s) => s.token);
  const register = useAuthStore((s) => s.register);
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '', referral: params.get('ref') ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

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
      });
      if (result.verify) setNotice(result.message ?? 'Check your email to verify your account, then sign in.');
      else navigate('/', { replace: true });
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

  const field = (key: keyof typeof values, label: string, type: string, autoComplete: string) => (
    <div className="field">
      <label htmlFor={`register-${key}`}>{label}</label>
      <input id={`register-${key}`} type={type} autoComplete={autoComplete} value={values[key]} onChange={set(key)} />
      {errors[key] ? (
        <span className="err" role="alert">
          {errors[key]}
        </span>
      ) : null}
    </div>
  );

  return (
    <div className="login-screen">
      <form className="card login-card" onSubmit={(event) => void submit(event)} noValidate>
        <div className="brand" style={{ marginBottom: 18 }}>
          <div className="brand-mark">CC</div>
          <div className="brand-text">
            <b>Career Creed HRMS</b>
            <small>Create your company workspace</small>
          </div>
        </div>

        {notice ? (
          <p role="status">{notice}</p>
        ) : (
          <>
            {field('name', 'Company name', 'text', 'organization')}
            {field('email', 'Work email', 'email', 'email')}
            {field('password', 'Password', 'password', 'new-password')}
            {field('confirm', 'Confirm password', 'password', 'new-password')}
            {field('referral', 'Referral code (optional)', 'text', 'off')}
            {errors._ ? (
              <span className="err" role="alert">
                {errors._}
              </span>
            ) : null}
            <Button type="submit" icon={<UserPlus size={15} />} disabled={busy} style={{ width: '100%' }}>
              {busy ? 'Creating…' : 'Create account'}
            </Button>
          </>
        )}

        <small className="login-foot">
          Already have an account? <Link to="/login">Sign in</Link>
        </small>
      </form>
    </div>
  );
}

export default RegisterPage;
