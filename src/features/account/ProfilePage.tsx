import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Save, Upload } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http } from '@/lib/http';
import { useAuthStore } from '@/store/auth';

interface Profile {
  name: string;
  email: string;
  lang: string;
  avatar: string | null;
  type: string;
  created: string | null;
}

/** Old Settings → Profile: personal details, avatar and password (GET/PUT /profile, PATCH /auth/password). */
export default function ProfilePage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const refreshAuth = useAuthStore((s) => s.refresh);
  const fileRef = useRef<HTMLInputElement>(null);
  const { data, isLoading } = useQuery<Profile>({ queryKey: ['profile'], queryFn: () => http.get('/profile') });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [lang, setLang] = useState('en');
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });

  useEffect(() => {
    if (data) {
      setName(data.name);
      setEmail(data.email);
      setLang(data.lang);
    }
  }, [data]);

  const afterChange = (profile: Profile) => {
    queryClient.setQueryData(['profile'], profile);
    useAuthStore.setState((state) => (state.user ? { user: { ...state.user, name: profile.name, email: profile.email, avatar: profile.avatar } } : {}));
    void refreshAuth().catch(() => undefined);
  };

  const save = useMutation({
    mutationFn: () => http.put<Profile>('/profile', { name, email, lang }),
    onSuccess: (profile) => {
      afterChange(profile);
      push('Profile saved');
    },
    onError: (err) => push(errorMessage(err), 'error'),
  });

  const avatar = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('avatar', file);
      return http.upload<Profile>('/profile/avatar', form);
    },
    onSuccess: (profile) => {
      afterChange(profile);
      push('Photo updated');
    },
    onError: (err) => push(errorMessage(err), 'error'),
  });

  const password = useMutation({
    mutationFn: () => http.patch('/auth/password', { current_password: pw.current, password: pw.next, password_confirmation: pw.confirm }),
    onSuccess: () => {
      setPw({ current: '', next: '', confirm: '' });
      push('Password changed');
    },
    onError: (err) => push(errorMessage(err), 'error'),
  });

  const pwError = pw.next && pw.next.length < 8 ? 'At least 8 characters' : pw.confirm && pw.confirm !== pw.next ? 'Passwords do not match' : '';

  return (
    <div>
      <PageHeader title="My profile" subtitle="Your name, email, language, photo and password." />
      <div className="grid12">
        <div style={{ gridColumn: 'span 7' }}>
          <Card title="Personal details">
            {isLoading ? null : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
                  {data?.avatar ? (
                    <img src={data.avatar} alt="" style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <Avatar name={name || '?'} size="lg" />
                  )}
                  <div>
                    <Button variant="ghost" size="sm" icon={<Upload size={13} />} disabled={avatar.isPending} onClick={() => fileRef.current?.click()}>
                      {avatar.isPending ? 'Uploading…' : 'Change photo'}
                    </Button>
                    <small className="mut" style={{ display: 'block', fontSize: 11.5, marginTop: 4 }}>
                      JPG, PNG, WEBP or GIF, up to 2 MB
                    </small>
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    hidden
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) avatar.mutate(file);
                      event.target.value = '';
                    }}
                  />
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    save.mutate();
                  }}
                >
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="profile-name">Name</label>
                      <input id="profile-name" value={name} onChange={(event) => setName(event.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="profile-email">Email</label>
                      <input id="profile-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="profile-lang">Language</label>
                      <select id="profile-lang" value={lang} onChange={(event) => setLang(event.target.value)}>
                        {['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'pl', 'ru', 'ar', 'he', 'ja', 'zh', 'da', 'tr', 'pt-br'].map((code) => (
                          <option key={code} value={code}>
                            {code}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <Button type="submit" icon={<Save size={14} />} disabled={save.isPending || !name.trim() || !email.trim()}>
                    {save.isPending ? 'Saving…' : 'Save details'}
                  </Button>
                </form>
              </>
            )}
          </Card>
        </div>
        <div style={{ gridColumn: 'span 5' }}>
          <Card title="Change password">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!pwError) password.mutate();
              }}
            >
              <div className="field">
                <label htmlFor="pw-current">Current password</label>
                <input id="pw-current" type="password" autoComplete="current-password" value={pw.current} onChange={(event) => setPw({ ...pw, current: event.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="pw-next">New password</label>
                <input id="pw-next" type="password" autoComplete="new-password" value={pw.next} onChange={(event) => setPw({ ...pw, next: event.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="pw-confirm">Confirm new password</label>
                <input id="pw-confirm" type="password" autoComplete="new-password" value={pw.confirm} onChange={(event) => setPw({ ...pw, confirm: event.target.value })} />
                {pwError ? <span className="err">{pwError}</span> : null}
              </div>
              <Button type="submit" icon={<KeyRound size={14} />} disabled={!pw.current || !pw.next || Boolean(pwError) || password.isPending}>
                {password.isPending ? 'Changing…' : 'Change password'}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
