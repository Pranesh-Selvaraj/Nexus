import { useEffect, useRef, useState } from 'react';

import type { NotificationDTO } from '@nexus/contracts';

import { useTranslation } from '../../i18n';
import { trpc } from '../../platform/trpc';
import {
  IconBell,
  IconBook,
  IconNotes,
  IconUsers,
} from '../../components/Icons';

/** Compact relative time, matching the rest of the shell ("5m ago"). */
function timeAgo(iso: string): string {
  const minutes = Math.max(
    0,
    Math.round((Date.now() - new Date(iso).getTime()) / 60_000),
  );
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/** A small glyph per notification kind, so the list is scannable. */
function KindIcon({ kind }: { kind: NotificationDTO['kind'] }) {
  if (kind === 'document') return <IconBook className="h-3.5 w-3.5" />;
  if (kind === 'membership') return <IconUsers className="h-3.5 w-3.5" />;
  if (kind === 'comment') return <IconNotes className="h-3.5 w-3.5" />;
  return <IconBell className="h-3.5 w-3.5" />;
}

/**
 * The bell.
 *
 * One place for "something happened while you were elsewhere": a comment on a
 * topic, a source that failed to index. It polls on an interval rather than
 * opening a socket — notifications are low-volume, and a second realtime channel
 * would be a lot of machinery for a badge.
 */
export function NotificationsBell({
  onNavigate,
  collapsed = false,
  iconOnly = false,
}: {
  onNavigate: (href: string) => void;
  /** Collapsed rail: icon only, no label spilling over the page. */
  collapsed?: boolean;
  /** Inline icon button (the sidebar footer), with its panel opening inward. */
  iconOnly?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const list = trpc.notifications.list.useQuery(undefined, {
    refetchInterval: 60_000,
  });
  const markRead = trpc.notifications.markRead.useMutation({
    onSuccess: () => void list.refetch(),
  });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const unread = list.data?.unread ?? 0;
  const items = list.data?.items ?? [];

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={
          unread > 0
            ? `${t('notifications.title')}, ${unread} ${t('notifications.unread').toLowerCase()}`
            : t('notifications.title')
        }
        aria-expanded={open}
        title={t('notifications.title')}
        className={`relative flex items-center rounded-lg text-[13px] text-zinc-400 transition-colors hover:bg-surface-hover hover:text-zinc-100 ${
          collapsed || iconOnly
            ? 'justify-center p-2'
            : 'w-full gap-2.5 px-3 py-2'
        }`}
      >
        <IconBell />
        {!collapsed && !iconOnly && (
          <span className="hidden md:inline">{t('notifications.title')}</span>
        )}
        {unread > 0 && (
          <span
            className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-nexus-600 px-1 text-[10px] font-semibold text-white ${
              collapsed || iconOnly
                ? 'absolute end-0.5 top-0.5 h-3 min-w-3 text-[8px]'
                : 'ml-auto'
            }`}
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('notifications.title')}
          className={`absolute bottom-full z-40 mb-2 w-80 overflow-hidden rounded-xl border border-line bg-popover shadow-2xl ${
            iconOnly ? 'end-0' : 'start-0'
          }`}
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2.5">
            <div className="flex items-center gap-2">
              <p className="text-[12px] font-semibold text-zinc-200">
                {t('notifications.title')}
              </p>
              {unread > 0 && (
                <span className="rounded-full bg-nexus-600/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-nexus-300">
                  {unread}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => markRead.mutate({})}
              disabled={unread === 0 || markRead.isPending}
              className="text-[10px] text-zinc-500 transition-colors hover:text-zinc-300 disabled:opacity-40"
            >
              {t('notifications.markAllRead')}
            </button>
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (!item.read) markRead.mutate({ ids: [item.id] });
                    setOpen(false);
                    if (item.href) onNavigate(item.href);
                  }}
                  className={`flex w-full items-start gap-2.5 px-3 py-2.5 text-start transition-colors hover:bg-surface-hover ${
                    item.read ? '' : 'bg-nexus-600/5'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                      item.read
                        ? 'bg-surface-hover text-zinc-500'
                        : 'bg-nexus-600/15 text-nexus-300'
                    }`}
                  >
                    <KindIcon kind={item.kind} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-1.5">
                      <span className="line-clamp-2 text-[12px] font-medium text-zinc-200">
                        {item.title}
                      </span>
                      {!item.read && (
                        <span
                          aria-label={t('notifications.unread')}
                          className="mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-nexus-400"
                        />
                      )}
                    </span>
                    {item.body && (
                      <span className="mt-0.5 line-clamp-2 block text-[11px] leading-relaxed text-zinc-500">
                        {item.body}
                      </span>
                    )}
                    <span className="mt-1 block text-[10px] text-zinc-600">
                      {timeAgo(item.createdAt)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {items.length === 0 && (
              <li className="px-4 py-8 text-center">
                <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-surface-hover text-zinc-500">
                  <IconBell />
                </span>
                <p className="mt-2 text-[12px] font-medium text-zinc-300">
                  {t('notifications.emptyTitle')}
                </p>
                <p className="mx-auto mt-1 max-w-60 text-[11px] leading-relaxed text-zinc-500">
                  {t('notifications.emptyHint')}
                </p>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
