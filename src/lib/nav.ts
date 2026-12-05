import { NAV_GROUPS, type NavGroup, type NavItem } from '@/features/modules/registry';
import type { Role } from '@/types';

/**
 * Groups visible to a role. The super admin gets the platform menu only (like the old
 * HRMS: dashboard, companies, plans, coupons, currencies, referral, landing page, media,
 * settings); tenant HR groups are for company users.
 */
/**
 * Menu groups temporarily hidden from the sidebar and command palette only.
 * Their pages, routes, APIs, permissions and data are untouched.
 */
const HIDDEN_NAV_GROUPS = ['recruitment', 'workplace'];

export const groupsForRole = (role: Role): NavGroup[] =>
  NAV_GROUPS.filter((group) => {
    if (HIDDEN_NAV_GROUPS.includes(group.id)) return false;
    if (role === 'Super Admin') return group.id === 'overview' || group.audience === 'platform';
    return group.audience !== 'platform';
  });

export const allNavItems = (role: Role): NavItem[] =>
  groupsForRole(role).flatMap((group) => group.items);

export const moduleNavAll = (): NavItem[] => NAV_GROUPS.flatMap((group) => group.items);

export const groupLabelFor = (path: string): string => {
  const group = NAV_GROUPS.find((candidate) => candidate.items.some((item) => item.path === path));
  return group?.label ?? 'Workspace';
};
