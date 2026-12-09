import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { http } from '@/lib/http';
import { useBranding } from '@/services/branding';
import './landing.css';

type Page = { title: string; slug: string; content: string; meta?: { title?: string | null; description?: string | null } };

const ALLOWED = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'A', 'BLOCKQUOTE', 'HR', 'SPAN', 'DIV', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH', 'LINK', 'META', 'BASE', 'FORM']);

/**
 * Custom-page HTML (written by the super admin) reduced to plain formatting: unknown tags are unwrapped,
 * dangerous ones dropped with their content, and every attribute removed except safe link targets.
 * Children are cleaned before a parent is unwrapped, so nothing moves up unchecked.
 */
export function safeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const clean = (node: Node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const el = child as Element;
      if (DROP.has(el.tagName)) {
        el.remove();
        return;
      }
      clean(el);
      if (!ALLOWED.has(el.tagName)) {
        el.replaceWith(...Array.from(el.childNodes));
        return;
      }
      Array.from(el.attributes).forEach((attr) => {
        const keep = el.tagName === 'A' && attr.name === 'href' && /^(https?:|mailto:|\/(?!\/)|#)/i.test(attr.value.trim());
        if (!keep) el.removeAttribute(attr.name);
      });
      if (el.tagName === 'A') el.setAttribute('rel', 'noopener noreferrer');
    });
  };
  const root = doc.body.firstElementChild as Element;
  clean(root);
  return root.innerHTML;
}

/** Public custom page (About, Privacy, Terms …) at /page/:slug — Platform Admin → Custom Pages. */
export default function CustomPage() {
  const { slug = '' } = useParams();
  const brand = useBranding();
  const page = useQuery<Page>({ queryKey: ['public-page', slug], queryFn: () => http.get<Page>(`/public/pages/${encodeURIComponent(slug)}`), retry: false });

  useEffect(() => {
    if (page.data) document.title = `${page.data.meta?.title || page.data.title} — ${brand.title || 'Career Creed HRMS'}`;
  }, [page.data, brand.title]);

  return (
    <div className="lp">
      <div className="lp-page">
        <Link to="/" className="lp-btn light sm">
          <ArrowLeft size={14} /> Home
        </Link>
        {page.isLoading ? <p style={{ marginTop: 30 }}>Loading…</p> : null}
        {page.isError ? (
          <>
            <h1>Page not found</h1>
            <p>This page does not exist or is no longer published.</p>
          </>
        ) : null}
        {page.data ? (
          <>
            <h1>{page.data.title}</h1>
            <article dangerouslySetInnerHTML={{ __html: safeHtml(page.data.content || '') }} />
          </>
        ) : null}
      </div>
    </div>
  );
}
