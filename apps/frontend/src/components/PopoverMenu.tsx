import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { MutableRefObject } from 'react';
import type { ReactNode } from 'react';

export interface MenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  /** Right-aligned hint, e.g. a keyboard shortcut. */
  hint?: string;
  tone?: 'default' | 'danger';
}

/**
 * Popover menu anchored above a trigger, in the style of the account menus
 * people already know: the card floats over the page, groups its items with
 * hairlines, and right-aligns shortcut hints.
 *
 * Accessibility: the trigger owns `aria-expanded`/`aria-haspopup`, the panel is
 * a `menu` of `menuitem`s, Escape and an outside click close it, focus moves to
 * the first item on open and returns to the trigger on close.
 */
export function PopoverMenu({
  trigger,
  items,
  header,
  align = 'start',
  ariaLabel = 'Menu',
  open: controlledOpen,
  onOpenChange,
  placement = 'auto',
}: {
  trigger: (props: {
    open: boolean;
    toggle: () => void;
    triggerRef: MutableRefObject<HTMLButtonElement | null>;
    id: string;
  }) => ReactNode;
  items: MenuItem[];
  /** Optional block rendered above the items (avatar, name, status). */
  header?: ReactNode;
  align?: 'start' | 'end';
  ariaLabel?: string;
  /**
   * How the panel is placed relative to the trigger. `auto` (the default) opens
   * downward when there is room and upward otherwise — a rail row near the top
   * and an account menu at the bottom need opposite answers.
   */
  placement?: 'auto' | 'up' | 'down';
  /**
   * Controlled open state. A row that also opens on right-click needs to drive
   * the menu from outside; without these the menu owns its own state.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = useCallback(
    (next: boolean | ((current: boolean) => boolean)) => {
      const value = typeof next === 'function' ? next(open) : next;
      if (controlledOpen === undefined) setUncontrolledOpen(value);
      onOpenChange?.(value);
    },
    [controlledOpen, onOpenChange, open],
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const id = useId();
  // The panel is portalled and fixed: inside the rail it would otherwise be
  // clipped by the list's scroll container and hidden behind the nav.
  const [position, setPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setPosition(null);
      return;
    }
    const panel = panelRef.current;
    const triggerRect = triggerRef.current.getBoundingClientRect();
    const height = panel?.offsetHeight ?? 0;
    const width = panel?.offsetWidth ?? 224;
    const spaceBelow = window.innerHeight - triggerRect.bottom;
    const openUp =
      placement === 'up' || (placement === 'auto' && spaceBelow < height + 16);
    const top = openUp
      ? Math.max(8, triggerRect.top - height - 6)
      : Math.min(window.innerHeight - height - 8, triggerRect.bottom + 6);
    const left =
      align === 'end'
        ? Math.max(8, triggerRect.right - width)
        : Math.min(window.innerWidth - width - 8, triggerRect.left);
    setPosition({ top, left });
  }, [open, align, placement, items.length]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        !panelRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    // Focus the first item so the menu is usable from the keyboard.
    const first =
      panelRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
    first?.focus();

    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, setOpen]);

  function select(item: MenuItem) {
    setOpen(false);
    triggerRef.current?.focus();
    item.onSelect();
  }

  return (
    <div className="relative">
      {trigger({ open, toggle: () => setOpen((v) => !v), triggerRef, id })}

      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            aria-label={ariaLabel}
            style={{
              top: position?.top ?? -9999,
              left: position?.left ?? -9999,
            }}
            className="fixed z-50 w-56 overflow-hidden rounded-xl border border-line bg-popover p-1 shadow-2xl shadow-black/60"
          >
            {header && (
              <div className="border-b border-line px-2.5 py-2">{header}</div>
            )}
            {items.map((item, index) => (
              <button
                key={item.id}
                role="menuitem"
                type="button"
                onClick={() => select(item)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13px] transition-colors hover:bg-surface-hover focus:bg-surface-hover focus:outline-none ${
                  item.tone === 'danger' ? 'text-red-400' : 'text-zinc-300'
                } ${index === 0 && !header ? 'mt-0.5' : ''}`}
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center opacity-80">
                  {item.icon}
                </span>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.hint && (
                  <span className="shrink-0 text-[10px] text-zinc-600">
                    {item.hint}
                  </span>
                )}
              </button>
            ))}
          </div>,
          // Inside <main> when it exists: a menu at the end of <body> sits
          // outside every landmark, which screen readers and axe flag.
          document.getElementById('main-content') ?? document.body,
        )}
    </div>
  );
}
