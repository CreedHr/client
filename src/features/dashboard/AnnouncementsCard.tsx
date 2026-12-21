import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ToneTag } from '@/components/ui/badge';
import { Modal } from '@/components/ui/overlay';
import { http, USE_MOCKS } from '@/lib/http';
import { usePermissions } from '@/hooks/usePermissions';

/** One announcement as GET /dashboard returns it (Phase 2 #0011). */
export interface DashboardAnnouncement {
  id: string;
  title: string;
  category: string;
  excerpt: string;
  body?: string;
  date: string;
  until?: string | null;
  priority: boolean;
  read?: boolean;
}

interface AnnouncementSlice {
  announcements?: DashboardAnnouncement[];
  unreadAnnouncements?: number;
  totalAnnouncements?: number;
}

/**
 * Overview card: the announcements aimed at the signed-in person (company-wide, their department or
 * branch), unread first. Opening one shows the full text and marks it read on the server, so the
 * unread badge clears. Shares the ['dashboard'] query with the rest of the page (one request).
 */
export function AnnouncementsCard() {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const [openId, setOpenId] = useState<string | null>(null);
  const { data } = useQuery<AnnouncementSlice>({
    queryKey: ['dashboard'],
    queryFn: () => http.get<AnnouncementSlice>('/dashboard'),
    enabled: !USE_MOCKS,
    staleTime: 30_000,
  });
  const markRead = useMutation({
    mutationFn: (id: string) => http.post<{ read: boolean; unreadAnnouncements: number }>(`/announcements/${id}/read`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
  });

  const items = data?.announcements ?? [];
  if (USE_MOCKS || items.length === 0) return null;

  const unread = data?.unreadAnnouncements ?? items.filter((item) => !item.read).length;
  const total = data?.totalAnnouncements ?? items.length;
  const current = items.find((item) => item.id === openId) ?? null;

  const open = (item: DashboardAnnouncement) => {
    setOpenId(item.id);
    if (!item.read) markRead.mutate(item.id);
  };

  return (
    <>
      <Card
        className="announce-card"
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Megaphone size={16} aria-hidden="true" />
            Announcements
            {unread > 0 ? <ToneTag tone="t3">{unread} new</ToneTag> : null}
          </span>
        }
        action={
          can('announcements', 'read') && total > items.length ? (
            <Link to="/announcements" className="mut" style={{ fontSize: 12.5 }}>
              View all {total}
            </Link>
          ) : can('announcements', 'read') ? (
            <Link to="/announcements" className="mut" style={{ fontSize: 12.5 }}>
              Open Announcements
            </Link>
          ) : undefined
        }
        style={{ marginBottom: 18 }}
      >
        <ul className="announce-list" aria-label="Announcements">
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" className={`announce-item${item.read ? '' : ' unread'}`} onClick={() => open(item)}>
                <span className="announce-dot" aria-hidden="true" />
                <span className="announce-main">
                  <span className="announce-title">
                    {item.title}
                    {item.priority ? <ToneTag tone="t2">Important</ToneTag> : null}
                    {!item.read ? <span className="sr-only"> (unread)</span> : null}
                  </span>
                  <span className="announce-excerpt mut">{item.excerpt}</span>
                </span>
                <span className="announce-meta mut">
                  {item.category ? <span>{item.category}</span> : null}
                  <span>{item.date}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Modal
        open={current !== null}
        onClose={() => setOpenId(null)}
        title={current?.title ?? 'Announcement'}
        subtitle={current ? [current.category, `Posted ${current.date}`, current.until ? `until ${current.until}` : ''].filter(Boolean).join(' · ') : undefined}
        footer={
          <Button variant="ghost" onClick={() => setOpenId(null)}>
            Close
          </Button>
        }
      >
        <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, fontSize: 14 }}>
          {current?.body || current?.excerpt}
        </div>
      </Modal>
    </>
  );
}
