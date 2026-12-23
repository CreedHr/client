import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { http, USE_MOCKS } from '@/lib/http';
import { useAuthStore } from '@/store/auth';
import { DEFAULT_ACCENT, useUiStore } from '@/store/ui';

export interface Branding {
  title: string | null;
  footer: string | null;
  logoLight: string | null;
  logoDark: string | null;
  favicon: string | null;
  accent?: string | null;
  company?: string | null;
}

const EMPTY: Branding = { title: null, footer: null, logoLight: null, logoDark: null, favicon: null };
export const DEFAULT_TITLE = 'Career Creed HRMS';

/**
 * Brand from Settings → Brand. Signed in: the company's brand (empty values fall back to the platform's);
 * signed out (login / sign-up pages): the platform brand.
 */
export function useBranding(): Branding {
  const token = useAuthStore((s) => s.token);
  const { data } = useQuery<Branding>({
    queryKey: ['branding', Boolean(token)],
    // signed out: the brand of the domain the page is opened on (a client's verified custom domain), else the platform's
    queryFn: () => (token ? http.get<Branding>('/branding') : http.get<Branding>('/public/branding', { host: window.location.hostname })),
    enabled: !USE_MOCKS,
    staleTime: 5 * 60_000,
    retry: false,
  });
  return data ?? EMPTY;
}

/** Keeps the browser tab title, favicon and (unless the user picked their own) accent colour in step with the brand. */
export function useBrandHead(brand: Branding) {
  const accent = useUiStore((s) => s.accent);
  const setAccent = useUiStore((s) => s.setAccent);
  useEffect(() => {
    // the company's brand colour replaces the default accent; a colour the user chose themselves is kept
    if (brand.accent && accent === DEFAULT_ACCENT && brand.accent.toLowerCase() !== DEFAULT_ACCENT) setAccent(brand.accent);
  }, [brand.accent, accent, setAccent]);
  useEffect(() => {
    if (brand.title) document.title = brand.title;
  }, [brand.title]);
  useEffect(() => {
    if (!brand.favicon) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = brand.favicon;
  }, [brand.favicon]);
}
