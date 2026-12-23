import { BarChart3, CalendarDays, DatabaseZap, Fingerprint, CreditCard, GitFork, LifeBuoy, Images, LayoutDashboard, LayoutGrid, ListChecks, LockKeyhole, Plug, ScrollText, Settings, ShieldCheck, Globe } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ModuleKey, PageKey } from '@/types';
import type { ModuleConfig } from '@/features/modules/registry/types';
import { employeeMasterModules, organizationModules, peopleModules } from '@/features/modules/registry/people';
import { lifecycleModules } from '@/features/modules/registry/lifecycle';
import { attendanceModules } from '@/features/modules/registry/attendance';
import { payrollModules } from '@/features/modules/registry/payroll';
import { recruitmentModules } from '@/features/modules/registry/recruitment';
import { performanceModules, trainingModules } from '@/features/modules/registry/performance';
import { workplaceModules } from '@/features/modules/registry/workplace';
import { travelModules } from '@/features/modules/registry/travel';
import { documentModules } from '@/features/modules/registry/documents';
import { businessModules } from '@/features/modules/registry/business';

export type ExtraKind = ModuleKey;

const ALL_MODULES: ModuleConfig[] = [
  ...peopleModules,
  ...employeeMasterModules,
  ...organizationModules,
  ...lifecycleModules,
  ...attendanceModules,
  ...payrollModules,
  ...recruitmentModules,
  ...performanceModules,
  ...trainingModules,
  ...workplaceModules,
  ...travelModules,
  ...documentModules,
  ...businessModules,
];

export const MODULES = ALL_MODULES.reduce<Record<string, ModuleConfig>>((acc, module) => {
  acc[module.key] = module;
  return acc;
}, {}) as Record<ModuleKey, ModuleConfig>;

export const MODULE_LIST: ModuleConfig[] = ALL_MODULES;

export const moduleConfig = (key: ModuleKey): ModuleConfig => MODULES[key];

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  module: ModuleKey | PageKey;
}

export interface NavGroup {
  id: string;
  label: string;
  /** Which demo role audience sees the group at all. */
  audience?: 'platform' | 'company';
  items: NavItem[];
}

const nav = (keys: ModuleKey[]): NavItem[] =>
  keys.map((key) => {
    const config = MODULES[key];
    return { path: config.path, label: config.title, icon: config.icon, module: config.key };
  });

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Workspace',
    items: [
      { path: '/', label: 'Overview', icon: LayoutDashboard, module: 'employees' },
      { path: '/reports', label: 'Reports & BI', icon: BarChart3, module: 'reports' },
      { path: '/migration', label: 'Implementation & import', icon: DatabaseZap, module: 'migration' },
      { path: '/my-privacy', label: 'My privacy', icon: Fingerprint, module: 'privacyRequests' },
      { path: '/admin', label: 'Platform overview', icon: Globe, module: 'admin' },
    ],
  },
  {
    id: 'people',
    label: 'People',
    items: [
      // Staff was a filtered copy of Users (HR and managers only), so it is no longer in the menu
      ...nav(['users', 'employees', 'jobChanges', 'employeeSkills', 'numberingSeries']),
      { path: '/roles', label: 'Roles & Permissions', icon: ShieldCheck, module: 'roles' },
      { path: '/form-fields', label: 'Form Fields', icon: ListChecks, module: 'formFields' },
      { path: '/security', label: 'Security Policy', icon: LockKeyhole, module: 'security' },
      { path: '/support-access', label: 'Support Access', icon: LifeBuoy, module: 'supportAccess' },
      { path: '/audit-logs', label: 'Audit Logs', icon: ScrollText, module: 'auditLogs' },
      { path: '/privacy', label: 'Privacy & data', icon: Fingerprint, module: 'privacy' },
      ...nav(['privacyRequests']),
    ],
  },
  {
    id: 'organization',
    label: 'Organization',
    items: [
      { path: '/organization', label: 'Organization Setup', icon: LayoutGrid, module: 'orgSetup' },
      { path: '/org-chart', label: 'Org Chart', icon: GitFork, module: 'orgChart' },
      ...nav([
        'legalEntities',
        'branches',
        'businessUnits',
        'departments',
        'designations',
        'positions',
        'grades',
        'jobLevels',
        'jobFamilies',
        'employmentTypes',
        'costCentres',
        'employmentRules',
        'documentTypes',
        'holidays',
        'announcements',
      ]),
    ],
  },
  {
    id: 'lifecycle',
    label: 'Lifecycle',
    items: nav([
      'awards',
      'awardTypes',
      'promotions',
      'transfers',
      'confirmationReviews',
      'resignations',
      'terminations',
      'separations',
      'separationTasks',
      'warnings',
      'employeeContracts',
      'contractTypes',
      'contractRenewals',
      'contractTemplates',
    ]),
  },
  {
    id: 'attendance',
    label: 'Attendance & Leave',
    items: nav([
      'attendance',
      'attendancePolicies',
      'attendanceRegularizations',
      'onDuty',
      'compOffs',
      'timeEntries',
      'shifts',
      'shiftRosters',
      'attendanceDevices',
      'attendanceLocks',
      'leave',
      'leaveTypes',
      'leavePolicies',
      'wfh',
      'leaveBalances',
      'leaveLedger',
    ]),
  },
  {
    id: 'payroll',
    label: 'Payroll',
    items: nav([
      'payrollRuns',
      'payroll',
      'payrollEntries',
      'salaryRevisions',
      'salaryStructures',
      'salaryComponents',
      'payrollAdjustments',
      'employeeLoans',
      'taxDeclarations',
      'complianceItems',
      'statutoryRules',
      'employeeSalaries',
    ]),
  },
  {
    id: 'recruitment',
    label: 'Recruitment',
    items: nav([
      'recruitment',
      'jobRequisitions',
      'jobPostings',
      'applications',
      'interviews',
      'offers',
      'onboarding',
      'onboardingTasks',
      'candidateOnboarding',
      'campusDrives',
      'jobCategories',
      'jobTypes',
      'jobLocations',
      'candidateSources',
      'pipelines',
      'interviewTypes',
      'interviewRounds',
      'assessments',
      'offerTemplates',
      'vendors',
      'colleges',
      'onboardingChecklists',
      'checklistItems',
    ]),
  },
  {
    id: 'performance',
    label: 'Performance',
    items: [
      { path: '/analytics', label: 'Workforce Analytics', icon: LayoutDashboard, module: 'analytics' },
      ...nav([
        'performance',
        'reviewCycles',
        'employeeGoals',
        'feedbackRequests',
        'continuousFeedback',
        'oneOnOnes',
        'pipPlans',
        'developmentPlans',
        'successionPlans',
        'goalLibrary',
        'competencies',
        'goalTypes',
        'indicators',
        'indicatorCategories',
      ]),
    ],
  },
  {
    id: 'training',
    label: 'Training',
    items: nav(['trainingPrograms', 'trainingSessions', 'employeeTrainings', 'trainingAssessments', 'trainingTypes']),
  },
  {
    id: 'travel',
    label: 'Travel & Expenses',
    items: nav(['travel', 'expenseClaims', 'expenses', 'travelPolicies', 'expenseCategories', 'travelBudgets']),
  },
  {
    id: 'assets',
    label: 'Assets',
    items: nav(['assets', 'assetRequests', 'assetDamages', 'assetMaintenance', 'assetTransfers', 'assetVerifications', 'assetTypes', 'assetDepreciation']),
  },
  {
    id: 'workplace',
    label: 'Workplace',
    items: [
      { path: '/calendar', label: 'Calendar', icon: CalendarDays, module: 'calendar' },
      ...nav([
        'meetings',
        'meetingTypes',
        'meetingRooms',
        'meetingAttendees',
        'meetingMinutes',
        'actionItems',
        'complaints',
      ]),
    ],
  },
  {
    id: 'documents',
    label: 'Documents',
    items: nav(['employeeDocuments', 'letters', 'letterTemplates', 'documents', 'documentCategories', 'documentAcknowledgments', 'documentTemplates']),
  },
  {
    id: 'business',
    label: 'Business & Billing',
    audience: 'company',
    items: [
      { path: '/plans', label: 'Plans', icon: CreditCard, module: 'plans' },
      ...nav(['planRequests', 'planOrders', 'invoices', 'coupons', 'currencies', 'referral', 'payoutRequests', 'emailTemplates', 'webhooks']),
      { path: '/integrations', label: 'Integrations', icon: Plug, module: 'integrations' },
      { path: '/media', label: 'Media Library', icon: Images, module: 'mediaLibrary' },
      { path: '/settings', label: 'Settings', icon: Settings, module: 'settings' },
      ...nav(['permissions']),
    ],
  },
  {
    id: 'platform',
    label: 'Platform Admin',
    audience: 'platform',
    items: [
      { path: '/companies', label: 'Companies', icon: Globe, module: 'companies' },
      ...nav(['subscriptionPlans', 'planRequests', 'planOrders', 'invoices', 'coupons', 'currencies', 'referral', 'payoutRequests', 'customPages', 'enquiries', 'subscribers', 'tenantBackups', 'tenantEvents', 'emailTemplates', 'permissions']),
      { path: '/integrations', label: 'Integrations', icon: Plug, module: 'integrations' },
      { path: '/media', label: 'Media Library', icon: Images, module: 'mediaLibrary' },
      { path: '/settings', label: 'Settings', icon: Settings, module: 'settings' },
    ],
  },
];

export const MODULE_PATHS = ALL_MODULES.map((module) => module.path);

export const GROUP_LABELS: Record<string, string> = {
  people: 'People',
  organization: 'Organization',
  lifecycle: 'Lifecycle',
  attendance: 'Attendance & Leave',
  payroll: 'Payroll',
  recruitment: 'Recruitment',
  performance: 'Performance',
  training: 'Training',
  workplace: 'Workplace',
  documents: 'Documents',
  business: 'Business & Billing',
};

export const GROUP_ORDER = [
  'people',
  'organization',
  'lifecycle',
  'attendance',
  'payroll',
  'recruitment',
  'performance',
  'training',
  'workplace',
  'documents',
  'business',
];
