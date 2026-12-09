import { describe, expect, it } from 'vitest';
import { safeHtml } from '@/features/landing/CustomPage';

describe('custom page sanitiser', () => {
  it('keeps formatting and safe links', () => {
    expect(safeHtml('<h2>Terms</h2><p><b>Bold</b> <a href="https://x.in" onclick="x()">link</a></p>')).toBe(
      '<h2>Terms</h2><p><b>Bold</b> <a href="https://x.in" rel="noopener noreferrer">link</a></p>',
    );
  });

  it('drops scripts, handlers and dangerous urls', () => {
    const out = safeHtml('<p onmouseover="x()">hi</p><script>alert(1)</script><a href="javascript:alert(1)">x</a><a href="//evil.com">y</a>');
    expect(out).not.toMatch(/script|onmouseover|javascript|evil/i);
  });

  it('cleans elements nested inside unknown tags', () => {
    const out = safeHtml('<custom><img src=x onerror="alert(1)"><section><b onclick="x">ok</b></section></custom>');
    expect(out).toBe('<b>ok</b>');
  });
});
