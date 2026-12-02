import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * A hover preview for a rail row.
 *
 * Hovering a chat you have not opened in a week tells you almost nothing from its
 * title alone; opening it to find out costs a navigation. The card appears after
 * a short delay (so sweeping the mouse does not flash cards), also on keyboard
 * focus, and closes on leave, blur, scroll or Escape.
 */
export function HoverPreview({
  children,
  content,
  label,
}: {
  /** The row itself. It must already be focusable (a button or a link). */
  children: ReactNode;
  /** What the card shows; rendered lazily on open. */
  content: () => ReactNode;
  /** Accessible name for the card, e.g. the conversation title. */
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);

  function schedule(next: boolean): void {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(next), next ? 350 : 0);
  }

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    // Any scroll inside the rail moves the card away from its row: close it
    // rather than let it float over the wrong item.
    function onScroll() {
      setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  return (
    <div
      ref={wrapper}
      className="relative"
      onMouseEnter={() => schedule(true)}
      onMouseLeave={() => schedule(false)}
      onFocus={() => schedule(true)}
      onBlur={() => schedule(false)}
    >
      {children}
      {open && (
        <div
          role="dialog"
          aria-label={label}
          className="pointer-events-none absolute start-full top-0 z-50 ms-2 w-72 rounded-xl border border-line bg-popover p-3 shadow-2xl"
        >
          {content()}
        </div>
      )}
    </div>
  );
}

/** Relative time, e.g. "3 days ago", for preview metadata. */
export function previewTime(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

/**
 * The conversation card's body: title, topic, size, when, and the last answer.
 * Split out so the query only runs while the card is open.
 */
export function ConversationPreviewBody({
  content,
}: {
  content: {
    title: string;
    workspaceName: string;
    messageCount: number;
    updatedAt: string;
    lastAnswer: string | null;
  };
}) {
  return (
    <div>
      <p className="truncate text-[12px] font-medium text-zinc-100">
        {content.title}
      </p>
      <p className="mt-0.5 text-[10px] text-zinc-500">
        {content.workspaceName} · {content.messageCount} message
        {content.messageCount === 1 ? '' : 's'} ·{' '}
        {previewTime(content.updatedAt)}
      </p>
      {content.lastAnswer ? (
        <p className="mt-2 line-clamp-4 text-[11px] leading-relaxed text-zinc-400">
          {content.lastAnswer}
        </p>
      ) : (
        <p className="mt-2 text-[11px] text-zinc-600">No answer yet.</p>
      )}
    </div>
  );
}
