import { Suspense, lazy, useEffect, type ReactNode } from 'react';
import { Navigate, createBrowserRouter, useLocation } from 'react-router-dom';
import { API_MODE, useAuthStore } from '@/store/auth';
import { AppShell } from '@/app/AppShell';
import { usePermissions } from '@/hooks/usePermissions';
import { SkeletonRows } from '@/components/ui/states';
import { MODULE_LIST } from '@/features/modules/registry';
import type { AnyModuleKey } from '@/types';

const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const ModulePage = lazy(async () => {
  const module = await import('@/features/modules/ModulePage');
  return { default: module.ModulePage };
});
const RolesPage = lazy(() => import('@/features/roles/RolesPage'));
const PlansPage = lazy(() => import('@/features/plans/PlansPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));
const SuperAdminPage = lazy(() => import('@/features/admin/SuperAdminPage'));
const MediaLibraryPage = lazy(() => import('@/features/media/MediaLibraryPage'));
const IntegrationsPage = lazy(() => import('@/features/integrations/IntegrationsPage'));
const CalendarPage = lazy(() => import('@/features/calendar/CalendarPage'));
const WorkforcePage = lazy(() => import('@/features/analytics/WorkforcePage'));
const LoginPage = lazy(() => import('@/features/auth/LoginPage'));
const RegisterPage = lazy(() => import('@/features/auth/RegisterPage'));
const ResetPasswordPage = lazy(() => import('@/features/auth/ResetPasswordPage'));
const OnboardingPortalPage = lazy(() => import('@/features/onboarding/OnboardingPortalPage'));
const ProfilePage = lazy(() => import('@/features/account/ProfilePage'));
const FormFieldsPage = lazy(() => import('@/features/userAdmin/FormFieldsPage'));
const SecurityPage = lazy(() => import('@/features/userAdmin/SecurityPage'));
const AuditLogsPage = lazy(() => import('@/features/userAdmin/AuditLogsPage'));
const SupportAccessPage = lazy(() => import('@/features/userAdmin/SupportAccessPage'));
const OrgSetupPage = lazy(() => import('@/features/organization/OrgSetupPage'));
const OrgChartPage = lazy(() => import('@/features/organization/OrgChartPage'));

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
  if (API_MODE && !token) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
};

export const router = createBrowserRouter([
  { path: '/login', element: page(<LoginPage />) },
  { path: '/register', element: page(<RegisterPage />) },
  { path: '/reset-password', element: page(<ResetPasswordPage />) },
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
        path: 'analytics',
        element: <Guard module="analytics">{page(<WorkforcePage />)}</Guard>,
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
