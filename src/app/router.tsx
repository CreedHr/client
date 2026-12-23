import { Suspense, lazy, useEffect, type ComponentType, type ReactNode } from 'react';
import { Navigate, createBrowserRouter, useLocation } from 'react-router-dom';
import { API_MODE, useAuthStore } from '@/store/auth';
import { AppShell } from '@/app/AppShell';
import { usePermissions } from '@/hooks/usePermissions';
import { SkeletonRows } from '@/components/ui/states';
import { MODULE_LIST } from '@/features/modules/registry';
import type { AnyModuleKey } from '@/types';

const RELOAD_KEY = 'cc.chunk-reload';

/**
 * lazy() that survives a missing chunk: after a deploy (or a dev-server restart) the old file names
 * are gone and the import fails with "Failed to fetch dynamically imported module". Reload the page
 * once to pick up the new build instead of showing the router's crash screen; a second failure
 * within a minute is a real error and is rethrown.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- same constraint as React.lazy
function lazyPage<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const module = await factory();
      sessionStorage.removeItem(RELOAD_KEY);
      return module;
    } catch (error) {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
      if (Date.now() - last > 60_000) {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
        window.location.reload();
        return new Promise<{ default: T }>(() => undefined);   // keep the fallback up while reloading
      }
      throw error;
    }
  });
}

const DashboardPage = lazyPage(() => import('@/features/dashboard/DashboardPage'));
const ModulePage = lazyPage(async () => {
  const module = await import('@/features/modules/ModulePage');
  return { default: module.ModulePage };
});
const RolesPage = lazyPage(() => import('@/features/roles/RolesPage'));
const PlansPage = lazyPage(() => import('@/features/plans/PlansPage'));
const SettingsPage = lazyPage(() => import('@/features/settings/SettingsPage'));
const SuperAdminPage = lazyPage(() => import('@/features/admin/SuperAdminPage'));
const MediaLibraryPage = lazyPage(() => import('@/features/media/MediaLibraryPage'));
const IntegrationsPage = lazyPage(() => import('@/features/integrations/IntegrationsPage'));
const CalendarPage = lazyPage(() => import('@/features/calendar/CalendarPage'));
const WorkforcePage = lazyPage(() => import('@/features/analytics/WorkforcePage'));
const ReportsPage = lazyPage(() => import('@/features/reports/ReportsPage'));
const MigrationPage = lazyPage(() => import('@/features/migration/MigrationPage'));
const PrivacyAdminPage = lazyPage(() => import('@/features/privacy/PrivacyAdminPage'));
const MyPrivacyPage = lazyPage(() => import('@/features/privacy/MyPrivacyPage'));
const LoginPage = lazyPage(() => import('@/features/auth/LoginPage'));
const RegisterPage = lazyPage(() => import('@/features/auth/RegisterPage'));
const ResetPasswordPage = lazyPage(() => import('@/features/auth/ResetPasswordPage'));
const OnboardingPortalPage = lazyPage(() => import('@/features/onboarding/OnboardingPortalPage'));
const ProfilePage = lazyPage(() => import('@/features/account/ProfilePage'));
const FormFieldsPage = lazyPage(() => import('@/features/userAdmin/FormFieldsPage'));
const SecurityPage = lazyPage(() => import('@/features/userAdmin/SecurityPage'));
const AuditLogsPage = lazyPage(() => import('@/features/userAdmin/AuditLogsPage'));
const SupportAccessPage = lazyPage(() => import('@/features/userAdmin/SupportAccessPage'));
const OrgSetupPage = lazyPage(() => import('@/features/organization/OrgSetupPage'));
const OrgChartPage = lazyPage(() => import('@/features/organization/OrgChartPage'));
const LandingPage = lazyPage(() => import('@/features/landing/LandingPage'));
const CustomPage = lazyPage(() => import('@/features/landing/CustomPage'));

const Fallback = () => (
  <div className="card" style={{ marginTop: 20 }}>
    <SkeletonRows rows={6} cols={4} />
  </div>
);

const Guard = ({ module, children }: { module: AnyModuleKey; children: ReactNode }) => {
  const { can } = usePermissions();
  if (!can(module, 'read')) return <Navigate to="/" replace />;
  return <>{children}</>;
};

const page = (element: ReactNode) => <Suspense fallback={<Fallback />}>{element}</Suspense>;

const routePath = (path: string): string => path.replace(/^\//, '');

const moduleRoutes = MODULE_LIST.flatMap((config) => {
  // Staff duplicated Users: old links and bookmarks go to Users
  if (config.key === 'staff') return [{ path: routePath(config.path), element: <Navigate to="/users" replace /> }];
  const element = () => (
    <Guard module={config.key}>{page(<ModulePage module={config.key} />)}</Guard>
  );
  return [
    { path: routePath(config.path), element: element() },
    ...(config.aliases ?? []).map((alias) => ({ path: routePath(alias), element: element() })),
  ];
});

/** Home: the super admin's dashboard is the platform overview (as in the old HRMS). */
const Home = () => {
  const { role } = usePermissions();
  return API_MODE && role === 'Super Admin' ? page(<SuperAdminPage />) : page(<DashboardPage />);
};

/** API mode: require a token, refresh /auth/me + /modules once per load. */
const RequireAuth = ({ children }: { children: ReactNode }) => {
  const token = useAuthStore((s) => s.token);
  const refresh = useAuthStore((s) => s.refresh);
  const location = useLocation();
  useEffect(() => {
    if (API_MODE && token) void refresh().catch(() => undefined);
  }, [token, refresh]);
  // signed-out visitors on the home page get the public landing page (it sends them to /login when switched off)
  if (API_MODE && !token && location.pathname === '/') return page(<LandingPage />);
  if (API_MODE && !token) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
};

export const router = createBrowserRouter([
  { path: '/login', element: page(<LoginPage />) },
  { path: '/register', element: page(<RegisterPage />) },
  { path: '/reset-password', element: page(<ResetPasswordPage />) },
  { path: '/page/:slug', element: page(<CustomPage />) },
  // candidate pre-boarding portal: public, the personal link is the credential
  { path: '/onboarding/:token', element: page(<OnboardingPortalPage />) },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Home /> },
      {
        path: 'admin',
        element: <Guard module="admin">{page(<SuperAdminPage />)}</Guard>,
      },
      ...moduleRoutes,
      {
        path: 'roles',
        element: <Guard module="roles">{page(<RolesPage />)}</Guard>,
      },
      {
        path: 'form-fields',
        element: <Guard module="formFields">{page(<FormFieldsPage />)}</Guard>,
      },
      {
        path: 'security',
        element: <Guard module="security">{page(<SecurityPage />)}</Guard>,
      },
      {
        path: 'audit-logs',
        element: <Guard module="auditLogs">{page(<AuditLogsPage />)}</Guard>,
      },
      {
        path: 'support-access',
        element: <Guard module="supportAccess">{page(<SupportAccessPage />)}</Guard>,
      },
      {
        path: 'organization',
        element: <Guard module="orgSetup">{page(<OrgSetupPage />)}</Guard>,
      },
      {
        path: 'org-chart',
        element: <Guard module="orgChart">{page(<OrgChartPage />)}</Guard>,
      },
      {
        path: 'plans',
        element: <Guard module="plans">{page(<PlansPage />)}</Guard>,
      },
      {
        path: 'settings',
        element: <Guard module="settings">{page(<SettingsPage />)}</Guard>,
      },
      {
        path: 'integrations',
        element: <Guard module="integrations">{page(<IntegrationsPage />)}</Guard>,
      },
      {
        path: 'media',
        element: <Guard module="mediaLibrary">{page(<MediaLibraryPage />)}</Guard>,
      },
      { path: 'profile', element: page(<ProfilePage />) },
      {
        path: 'calendar',
        element: <Guard module="calendar">{page(<CalendarPage />)}</Guard>,
      },
      {
        path: 'privacy',
        element: <Guard module="privacy">{page(<PrivacyAdminPage />)}</Guard>,
      },
      { path: 'my-privacy', element: page(<MyPrivacyPage />) },
      {
        path: 'migration',
        element: <Guard module="migration">{page(<MigrationPage />)}</Guard>,
      },
      {
        path: 'reports',
        element: <Guard module="reports">{page(<ReportsPage />)}</Guard>,
      },
      {
        path: 'analytics',
        element: <Guard module="analytics">{page(<WorkforcePage />)}</Guard>,
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
