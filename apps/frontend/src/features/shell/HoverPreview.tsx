import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * A hover preview for a rail row.
 *
 * Hovering a chat you have not opened in a week tells you almost nothing from its
 * title alone; opening it to find out costs a navigation. The card appears after
 * a short delay (so sweeping the mouse does not flash cards), also on keyboard
 * focus, and closes on leave, blur, scroll or Escape.
 *
 * The card is portalled to `document.body` and positioned from the row's
 * rectangle: the rail lists scroll (`overflow-y-auto`), so an absolutely
 * positioned child would be clipped to the 248px rail and never seen.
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
  const [position, setPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const timer = useRef<number | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);

  function schedule(next: boolean): void {
    if (timer.current !== null) window.clearTimeout(timer.current);
    if (!next) {
      setOpen(false);
      return;
    }
    timer.current = window.setTimeout(() => {
      const rect = wrapper.current?.getBoundingClientRect();
      if (!rect) return;
      const width = 288; // w-72
      const gap = 8;
      const margin = 8;
      // Open towards the centre of the viewport: the rail is on the left in
      // LTR and on the right in RTL, and the rows can also sit in the mobile
      // drawer.
      const towardsRight =
        rect.right + gap + width <= window.innerWidth - margin;
      const left = Math.min(
        Math.max(
          margin,
          towardsRight ? rect.right + gap : rect.left - width - gap,
        ),
        window.innerWidth - width - margin,
      );
      const estimatedHeight = 180;
      const top = Math.min(
        Math.max(margin, rect.top),
        window.innerHeight - estimatedHeight - margin,
      );
      setPosition({ top, left });
      setOpen(true);
    }, 350);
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
    function onResize() {
      setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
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
      // Clicking a row navigates away while the pointer still rests on it; the
      // card would otherwise cover the page that just opened. A right-click
      // opens the row menu, which the card should not sit under.
      onClick={() => schedule(false)}
      onContextMenu={() => schedule(false)}
    >
      {children}
      {open &&
        position &&
        createPortal(
          <div
            role="dialog"
            aria-label={label}
            style={{ top: position.top, left: position.left }}
            className="pointer-events-none fixed z-50 w-72 rounded-xl border border-line bg-popover p-3 shadow-float"
          >
            {content()}
          </div>,
          document.body,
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
