import { useEffect } from 'react';
import { NoticePrompt } from '@/features/privacy/NoticePrompt';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store/auth';
import { Button } from '@/components/ui/button';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { useUiStore } from '@/store/ui';

export function AppShell() {
  const drawer = useUiStore((s) => s.drawer);
  const setDrawer = useUiStore((s) => s.setDrawer);
  const setPaletteOpen = useUiStore((s) => s.setPaletteOpen);
  const rail = useUiStore((s) => s.rail);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const impersonator = useAuthStore((s) => s.impersonator);
  const supportUntil = useAuthStore((s) => s.supportUntil);
  const actingAs = useAuthStore((s) => s.user);
  const stopImpersonation = useAuthStore((s) => s.stopImpersonation);
  const planExpired = useAuthStore((s) => Boolean(s.company?.planExpired) && s.user?.role !== 'Super Admin');
  const tenantState = useAuthStore((s) => (s.user?.role === 'Super Admin' ? 'active' : s.company?.state ?? 'active'));
  const deletionDue = useAuthStore((s) => s.company?.deletionDueAt ?? null);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setPaletteOpen]);

  useEffect(() => {
    setDrawer(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.pathname, setDrawer]);

  return (
    <div className="shell" data-rail={rail ? 'true' : 'false'} data-drawer={drawer ? 'true' : 'false'}>
      <a className="sr-only" href="#main">
        Skip to content
      </a>
      <Sidebar />
      <Topbar />
      <main className="main" id="main" key={location.pathname}>
        {impersonator ? (
          <div className="impersonation-bar" role="status">
            <span>
              {supportUntil ? (
                <>
                  Platform support session in <b>{actingAs?.name}</b> until {new Date(supportUntil).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.
                  Sensitive data is masked, files and exports are blocked, and every action is shown in the client&apos;s audit log.
                </>
              ) : (
                <>
                  Signed in as <b>{actingAs?.name}</b> (company) from the super admin account {impersonator.user?.email}.
                </>
              )}
            </span>
            <Button
              size="sm"
              onClick={() => {
                void stopImpersonation().then(() => {
                  queryClient.clear();
                  navigate('/companies', { replace: true });
                });
              }}
            >
              End session
            </Button>
          </div>
        ) : null}
        {tenantState === 'archived' || tenantState === 'closing' ? (
          <div className="impersonation-bar" role="alert">
            <span>
              {tenantState === 'closing'
                ? `This account is scheduled for deletion${deletionDue ? ` on ${new Date(deletionDue).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}` : ''}. It is read-only until then.`
                : 'This account is archived and read-only.'}
            </span>
            <Button size="sm" onClick={() => navigate('/settings?section=account')}>
              Account & data
            </Button>
          </div>
        ) : null}
        {planExpired ? (
          <div className="impersonation-bar" role="alert">
            <span>The company plan has expired. Most pages are locked until it is renewed.</span>
            <Button size="sm" onClick={() => navigate('/plans')}>
              Go to plans
            </Button>
          </div>
        ) : null}
        <Outlet />
      </main>
      <CommandPalette />
      <NoticePrompt />
      {drawer ? <div className="scrim" onClick={() => setDrawer(false)} aria-hidden="true" /> : null}
    </div>
  );
}
