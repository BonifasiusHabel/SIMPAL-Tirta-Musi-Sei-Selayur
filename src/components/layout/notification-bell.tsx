'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Bell, Check, ExternalLink, Inbox, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export interface NotificationItemView {
  id: string;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
  targetHref: string;
}

function formatShortWib(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso)) + ' WIB'
    );
  } catch {
    return iso;
  }
}

export function NotificationBell({
  initialUnreadCount,
}: {
  initialUnreadCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [unreadCount, setUnreadCount] = React.useState(initialUnreadCount);
  const [items, setItems] = React.useState<NotificationItemView[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [markingId, setMarkingId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setUnreadCount(initialUnreadCount);
  }, [initialUnreadCount]);

  const loadNotifications = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/notifications?page=1&pageSize=10');
      if (!response.ok) return;
      const json = await response.json();
      const loaded = (json.data ?? []) as NotificationItemView[];
      setItems(loaded);
    } catch {
      // Abaikan kegagalan jaringan sementara pada dropdown header
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (open) {
      void loadNotifications();
    }
  }, [open, loadNotifications]);

  async function handleMarkRead(
    item: NotificationItemView,
    navigateToTarget: boolean
  ) {
    if (!item.isRead) {
      setMarkingId(item.id);
      try {
        const res = await fetch(`/api/notifications/${item.id}/read`, {
          method: 'PATCH',
        });
        if (res.ok) {
          setItems((prev) =>
            prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
          );
          setUnreadCount((c) => Math.max(0, c - 1));
        } else {
          toast.error('Gagal menandai pemberitahuan.');
        }
      } catch {
        toast.error('Tidak dapat terhubung ke server.');
      } finally {
        setMarkingId(null);
      }
    }

    if (navigateToTarget && item.targetHref) {
      setOpen(false);
      router.push(item.targetHref);
      router.refresh();
    }
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Pemberitahuan dalam aplikasi"
          className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
        >
          <Bell className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {unreadCount > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[10px] font-bold text-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0 sm:w-96">
        <div className="flex items-center justify-between px-3.5 py-2.5">
          <DropdownMenuLabel className="p-0 text-xs font-semibold text-slate-800">
            Pemberitahuan Aplikasi
          </DropdownMenuLabel>
          <span className="rounded-full bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-800">
            {unreadCount} belum dibaca
          </span>
        </div>
        <DropdownMenuSeparator className="m-0" />

        <div className="max-h-96 overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Memuat pemberitahuan...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-8 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                <Inbox className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <p className="text-xs font-medium text-slate-700">
                Belum ada pemberitahuan
              </p>
              <p className="text-[11px] text-slate-500">
                Tugas baru, perubahan status, dan pengingat jadwal akan muncul di sini.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    'flex items-start justify-between gap-2.5 px-3.5 py-3 transition-colors',
                    item.isRead ? 'bg-white' : 'bg-sky-50/60'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => void handleMarkRead(item, true)}
                    className="min-w-0 flex-1 cursor-pointer text-left focus:outline-none"
                  >
                    <div className="flex items-center gap-1.5">
                      {!item.isRead ? (
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full bg-sky-600"
                        />
                      ) : null}
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {item.title}
                      </p>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {item.message}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 font-mono text-[10px] text-slate-500">
                      <span>{formatShortWib(item.createdAt)}</span>
                      {item.entityType ? (
                        <span className="inline-flex items-center gap-0.5 text-sky-700">
                          <span>• {item.entityType}</span>
                          <ExternalLink className="h-2.5 w-2.5" strokeWidth={1.75} />
                        </span>
                      ) : null}
                    </div>
                  </button>

                  {!item.isRead ? (
                    <button
                      type="button"
                      disabled={markingId === item.id}
                      onClick={() => void handleMarkRead(item, false)}
                      title="Tandai sudah dibaca"
                      aria-label="Tandai sudah dibaca"
                      className="mt-0.5 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-sky-200 bg-white text-sky-700 hover:bg-sky-100 disabled:opacity-50"
                    >
                      {markingId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" strokeWidth={2} />
                      )}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
