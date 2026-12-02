import { useEffect, useRef, useState } from 'react';

import { trpc } from '../../platform/trpc';
import { IconBell } from '../../components/Icons';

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
}: {
  onNavigate: (href: string) => void;
}) {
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
        onClick={() => {
          setOpen((value) => !value);
          // Opening the panel is the acknowledgement: the badge is for unread
          // items you have not looked at.
          if (!open && unread > 0) markRead.mutate({});
        }}
        aria-label={
          unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'
        }
        aria-expanded={open}
        title="Notifications"
        className="relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-zinc-400 transition-colors hover:bg-surface-hover hover:text-zinc-100"
      >
        <IconBell />
        <span className="hidden md:inline">Notifications</span>
        {unread > 0 && (
          <span className="ml-auto inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-nexus-600 px-1 text-[10px] font-semibold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute bottom-full start-0 z-40 mb-2 w-80 overflow-hidden rounded-xl border border-line bg-popover shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <p className="text-[11px] font-semibold text-zinc-200">
              Notifications
            </p>
            <button
              type="button"
              onClick={() => markRead.mutate({})}
              disabled={unread === 0 || markRead.isPending}
              className="text-[10px] text-zinc-500 hover:text-zinc-300 disabled:opacity-40"
            >
              Mark all read
            </button>
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (item.href) onNavigate(item.href);
                  }}
                  className={`flex w-full flex-col gap-0.5 px-3 py-2 text-start transition-colors hover:bg-surface-hover ${
                    item.read ? '' : 'bg-nexus-950/20'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-[12px] text-zinc-200">
                    {!item.read && (
                      <span
                        aria-label="Unread"
                        className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-nexus-400"
                      />
                    )}
                    {item.title}
                  </span>
                  {item.body && (
                    <span className="line-clamp-2 text-[11px] text-zinc-500">
                      {item.body}
                    </span>
                  )}
                  <span className="text-[10px] text-zinc-600">
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                </button>
              </li>
            ))}
            {items.length === 0 && (
              <li className="px-3 py-6 text-center text-[11px] text-zinc-500">
                Nothing yet. Comments on your topics and sources that fail to
                index land here.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
