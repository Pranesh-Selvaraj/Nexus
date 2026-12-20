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
  anchor = null,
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
  /**
   * Viewport point to anchor the panel at, for a right-click menu: the menu
   * should open under the pointer, not beside the `…` button.
   */
  anchor?: { x: number; y: number } | null;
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
  const anchorX = anchor?.x ?? null;
  const anchorY = anchor?.y ?? null;

  useLayoutEffect(() => {
    if (!open || (!triggerRef.current && anchorX === null)) {
      setPosition(null);
      return;
    }
    const panel = panelRef.current;
    const height = panel?.offsetHeight ?? 0;
    const width = panel?.offsetWidth ?? 224;
    if (anchorX !== null && anchorY !== null) {
      // Right-click: the panel's top-left sits at the pointer, flipping up or
      // left when the pointer is near an edge.
      const top =
        anchorY + height + 8 > window.innerHeight
          ? Math.max(8, anchorY - height)
          : anchorY;
      const left = Math.max(
        8,
        Math.min(anchorX, window.innerWidth - width - 8),
      );
      setPosition({ top, left });
      return;
    }
    const triggerRect = triggerRef.current!.getBoundingClientRect();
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
  }, [open, align, placement, items.length, anchorX, anchorY]);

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
    const menuItems = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ??
          [],
      );
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key === 'Tab') {
        // A menu is not part of the tab order: close it and leave focus on
        // the trigger so the next Tab continues from where the menu was.
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      const items = menuItems();
      if (items.length === 0) return;
      const current = items.indexOf(document.activeElement as HTMLElement);
      let next: number | null = null;
      if (event.key === 'ArrowDown') next = (current + 1) % items.length;
      else if (event.key === 'ArrowUp')
        next = (current - 1 + items.length) % items.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = items.length - 1;
      if (next !== null) {
        event.preventDefault();
        items[next]?.focus();
      }
    };
    // A fixed panel cannot follow its trigger: close it when the page moves.
    // A scroll that does not move the trigger — the browser scrolling a menu
    // item into view on focus, for instance — is not the page moving.
    const triggerRectAtOpen =
      triggerRef.current?.getBoundingClientRect() ?? null;
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      // A pointer-anchored context menu stays where it was opened; it does not
      // belong to an element that can scroll away.
      if (anchorX !== null) return;
      const now = triggerRef.current?.getBoundingClientRect();
      if (
        triggerRectAtOpen &&
        now &&
        Math.abs(now.top - triggerRectAtOpen.top) < 1 &&
        Math.abs(now.left - triggerRectAtOpen.left) < 1
      ) {
        return;
      }
      setOpen(false);
    };
    const onResize = () => setOpen(false);

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    // Focus the first item so the menu is usable from the keyboard.
    menuItems()[0]?.focus();

    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, setOpen, anchorX]);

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
            id={id}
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
