import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { http, USE_MOCKS } from '@/lib/http';
import { useAuthStore } from '@/store/auth';

export interface Branding {
  title: string | null;
  footer: string | null;
  logoLight: string | null;
  logoDark: string | null;
  favicon: string | null;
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
    queryFn: () => (token ? http.get<Branding>('/branding') : http.get<Branding>('/public/branding')),
    enabled: !USE_MOCKS,
    staleTime: 5 * 60_000,
    retry: false,
  });
  return data ?? EMPTY;
}

/** Keeps the browser tab title and favicon in step with the brand. */
export function useBrandHead(brand: Branding) {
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
