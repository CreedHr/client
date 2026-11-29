import { useCallback } from 'react';
import { useRbacStore } from '@/store/rbac';
import { useUiStore } from '@/store/ui';
import { API_MODE, useAuthStore } from '@/store/auth';
import type { Action, AnyModuleKey, ModuleKey, PageKey, Permission, Role } from '@/types';

export interface PermissionsApi {
  role: Role;
  can: (module: AnyModuleKey, action: Action) => boolean;
  forModule: (module: AnyModuleKey) => Permission;
  /** "C R U D" letters the current role holds on a module. */
  accessLetters: (module: AnyModuleKey) => string;
  matrix: ReturnType<typeof useRbacStore.getState>['matrix'];
}

const NONE: Permission = { create: false, read: false, update: false, delete: false };
const FULL: Permission = { create: true, read: true, update: true, delete: true };

/**
 * API mode: the role is the signed-in user's, and CRUD modules use the permissions the
 * server reports (GET /modules) — the server enforces them too.
 * The bespoke pages (roles, plans, settings, media, calendar, admin) come from the server's
 * `pages` map too (HR / Manager / custom roles get them from their permissions).
 * Mock mode: the demo role picker + local matrix, as before.
 */
export function usePermissions(): PermissionsApi {
  const demoRole = useUiStore((s) => s.role);
  const user = useAuthStore((s) => s.user);
  const access = useAuthStore((s) => s.access);
  const pages = useAuthStore((s) => s.pages);
  const matrix = useRbacStore((s) => s.matrix);
  const role: Role = API_MODE && user ? user.role : demoRole;

  const forModule = useCallback(
    (module: AnyModuleKey): Permission => {
      if (API_MODE) {
        const server = access[module as ModuleKey];
        if (server) {
          return { create: server.create, read: server.read, update: server.update, delete: server.delete };
        }
        // bespoke pages (roles, plans, settings, media, calendar, admin): the role's permissions
        // decide on the server; the page itself enforces the finer actions
        const page = pages[module as PageKey];
        if (page !== undefined) return page ? FULL : NONE;
        // never fall back to the demo matrix in API mode: unknown = no access
        return NONE;
      }
      return matrix[role]?.[module] ?? NONE;
    },
    [access, pages, matrix, role],
  );

  const can = useCallback((module: AnyModuleKey, action: Action) => Boolean(forModule(module)[action]), [forModule]);

  const accessLetters = useCallback(
    (module: AnyModuleKey) => {
      const p = forModule(module);
      return (['create', 'read', 'update', 'delete'] as Action[])
        .filter((action) => p[action])
        .map((action) => action[0]?.toUpperCase() ?? '')
        .join(' ');
    },
    [forModule],
  );

  return { role, can, forModule, accessLetters, matrix };
}
