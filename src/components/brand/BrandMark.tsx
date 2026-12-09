import { useState } from 'react';
import { DEFAULT_TITLE, useBranding, useBrandHead } from '@/services/branding';
import { useUiStore } from '@/store/ui';

const initials = (name: string) =>
  name.split(/\s+/).filter((w) => /^[A-Za-z0-9]/.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'HR';

/**
 * Logo + name block (sidebar, login, sign-up). Shows the uploaded logo for the current theme
 * (dark logo on the dark theme, falling back to the light one), otherwise the initials badge.
 */
export function BrandMark({ subtitle, fallbackName = DEFAULT_TITLE, style }: { subtitle?: string; fallbackName?: string; style?: React.CSSProperties }) {
  const brand = useBranding();
  useBrandHead(brand);
  const mode = useUiStore((s) => s.mode);
  const [broken, setBroken] = useState<string | null>(null);
  const logo = (mode === 'night' ? brand.logoDark ?? brand.logoLight : brand.logoLight ?? brand.logoDark) ?? null;
  const name = brand.title || fallbackName;
  const showLogo = logo && broken !== logo;
  return (
    <div className={`brand${showLogo ? ' has-logo' : ''}`} style={style}>
      {showLogo ? (
        <img className="brand-logo" src={logo} alt={name} onError={() => setBroken(logo)} />
      ) : (
        <span className="brand-mark" aria-hidden="true">{initials(name)}</span>
      )}
      <div className="brand-text">
        <b title={name}>{name}</b>
        {subtitle ? <small>{subtitle}</small> : null}
      </div>
    </div>
  );
}
