import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Modal } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { http } from '@/lib/http';
import { useAuthStore } from '@/store/auth';
import { NoticeForm, type PrivacyMe } from '@/features/privacy/MyPrivacyPage';

const LATER = 'hrms-privacy-later';

/** Shows the company's privacy notice once a person has not acknowledged its current version. */
export function NoticePrompt() {
  const role = useAuthStore((s) => s.user?.role);
  const support = useAuthStore((s) => Boolean(s.supportUntil));
  const [later, setLater] = useState(() => sessionStorage.getItem(LATER) === '1');
  const q = useQuery<PrivacyMe>({ queryKey: ['privacy', 'me'], queryFn: () => http.get('/privacy/me'), enabled: !!role && role !== 'Super Admin' && !support && !later, staleTime: 300_000, retry: false });
  const me = q.data;
  if (later || !me?.notice || me.accepted) return null;
  const close = () => { sessionStorage.setItem(LATER, '1'); setLater(true); };
  return (
    <Modal open title={me.acceptedVersion ? 'Our privacy notice has changed' : 'How we use your personal data'} subtitle={`Version ${me.notice.version}`} onClose={close}
      footer={<Button variant="ghost" onClick={close}>Remind me later</Button>}>
      <NoticeForm me={me} />
    </Modal>
  );
}
