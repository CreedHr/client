import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { configureHttp, http, USE_MOCKS } from '@/lib/http';
import { DEMO_ORG, DEMO_USER } from '@/lib/demo';
import type { Action, ModuleKey, PageKey, Role } from '@/types';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  type: string;
  role: Role;
  /** real role name (Manager, HR, Accountant…); `role` is the SPA tier */
  roleLabel?: string;
  avatar: string | null;
  lang: string;
  employee: {
    employee_id: string;
    department: string | null;
    designation: string | null;
    branch: string | null;
    shift: string | null;
    start_time: string | null;
    end_time: string | null;
  } | null;
}

export interface AuthCompany {
  id: number;
  name: string;
  plan: string | null;
  planExpires: string | null;
  /** QA M1-B2: the API answers 402 plan_expired until the plan is renewed */
  planExpired?: boolean;
  people: number;
}

/** Server sends role = real role label and tier = SPA tier (QA M2-B4); the SPA keys permissions on the tier. */
function normalizeUser(u: AuthUser & { tier?: Role }): AuthUser {
  return { ...u, role: (u.tier ?? u.role) as Role, roleLabel: u.roleLabel ?? String(u.role) };
}

interface MePayload {
  user: AuthUser;
  company: AuthCompany | null;
  app: { name: string; saas: boolean };
}

/** Server-side permissions per module key (GET /modules). */
export type ModuleAccess = Partial<Record<ModuleKey, Record<Action, boolean> & { title: string }>>;

/** Bespoke pages the user may open (GET /modules → pages), from their role's permissions. */
export type PageAccess = Partial<Record<PageKey | 'clock', boolean>>;

interface ModulesPayload {
  modules: ModuleAccess;
  pages?: PageAccess;
}

/** Returned by the Companies "Login as company" action. */
export type ImpersonationPayload = MePayload & { token: string };

interface Session {
  token: string;
  user: AuthUser | null;
  company: AuthCompany | null;
  access: ModuleAccess;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  company: AuthCompany | null;
  access: ModuleAccess;
  pages: PageAccess;
  /** the super admin's own session while acting as a company */
  impersonator: Session | null;
  login: (email: string, password: string) => Promise<void>;
  /** public company sign-up; resolves to a message when email verification is required (no session yet) */
  register: (input: RegisterInput) => Promise<{ verify: boolean; message?: string }>;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  clear: () => void;
  startImpersonation: (payload: ImpersonationPayload) => void;
  stopImpersonation: () => Promise<void>;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  referral_code?: string;
}

let lastRefresh = 0;
/** token used while login loads permissions, before it is stored */
let pendingToken: string | null = null;

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      company: null,
      access: {},
      pages: {},
      impersonator: null,
      async register(input) {
        const data = await http.post<(MePayload & { token: string }) | { verify: true; message: string }>('/auth/register', input, { auth: false });
        if ('verify' in data) return { verify: true, message: data.message };
        pendingToken = data.token;
        try {
          const modules = await http.get<ModulesPayload>('/modules');
          lastRefresh = Date.now();
          set({ token: data.token, user: normalizeUser(data.user), company: data.company, access: modules.modules, pages: modules.pages ?? {} });
        } finally {
          pendingToken = null;
        }
        return { verify: false };
      },
      async login(email, password) {
        const data = await http.post<MePayload & { token: string }>(
          '/auth/login',
          { email, password, device: 'spa' },
          { auth: false },
        );
        // fetch permissions with the new token *before* storing it: storing the token makes
        // the login page redirect, and the menu must never render without permissions
        pendingToken = data.token;
        try {
          const modules = await http.get<ModulesPayload>('/modules');
          lastRefresh = Date.now();
          set({ token: data.token, user: normalizeUser(data.user), company: data.company, access: modules.modules, pages: modules.pages ?? {} });
        } finally {
          pendingToken = null;
        }
      },
      async refresh() {
        // dedupe: StrictMode double effects, and the navigation right after login
        if (!get().token || Date.now() - lastRefresh < 30_000) return;
        lastRefresh = Date.now();
        const [me, modules] = await Promise.all([
          http.get<MePayload>('/auth/me'),
          http.get<ModulesPayload>('/modules'),
        ]);
        set({ user: normalizeUser(me.user), company: me.company, access: modules.modules, pages: modules.pages ?? {} });
      },
      async logout() {
        if (get().impersonator) {
          await get().stopImpersonation();
          return;
        }
        try {
          if (get().token) await http.post('/auth/logout');
        } catch {
          // token may already be invalid — clear locally regardless
        }
        get().clear();
      },
      clear() {
        lastRefresh = 0;
        set({ token: null, user: null, company: null, access: {}, pages: {}, impersonator: null });
      },
      startImpersonation(payload) {
        const { token, user, company, access, impersonator } = get();
        if (!token) return;
        set({
          impersonator: impersonator ?? { token, user, company, access },
          token: payload.token,
          user: normalizeUser(payload.user),
          company: payload.company,
          access: {},
          pages: {},
        });
        lastRefresh = 0;
        void get().refresh().catch(() => undefined);
      },
      async stopImpersonation() {
        const original = get().impersonator;
        try {
          await http.post('/auth/stop-impersonating');
        } catch {
          // impersonation token may already be revoked
        }
        if (!original) {
          get().clear();
          return;
        }
        lastRefresh = 0;
        set({ ...original, impersonator: null });
        void get().refresh().catch(() => undefined);
      },
    }),
    { name: 'hrms-auth-v1' },
  ),
);

configureHttp({
  token: () => pendingToken ?? useAuthStore.getState().token,
  onUnauthorized: () => {
    const state = useAuthStore.getState();
    // an impersonation token got revoked (company disabled…): fall back to the super admin
    if (state.impersonator) useAuthStore.setState({ ...state.impersonator, impersonator: null });
    else state.clear();
  },
});

/** True when the SPA runs against the real API (not the localStorage demo). */
export const API_MODE = !USE_MOCKS;

/** Signed-in user's display name (demo identity in mock mode). */
export const useCurrentUserName = (): string => {
  const user = useAuthStore((s) => s.user);
  return API_MODE && user ? user.name : DEMO_USER;
};

/** Organisation shown in the shell (company of the signed-in user, or the demo org). */
export const useOrg = (): { name: string; people: number; plan: string } => {
  const company = useAuthStore((s) => s.company);
  const user = useAuthStore((s) => s.user);
  if (!API_MODE) return DEMO_ORG;
  if (company) return { name: company.name, people: company.people, plan: company.plan ?? 'No plan' };
  return { name: user?.role === 'Super Admin' ? 'Platform' : (user?.name ?? ''), people: 0, plan: '' };
};
