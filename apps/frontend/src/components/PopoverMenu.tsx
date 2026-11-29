import { useEffect, useId, useRef, useState } from 'react';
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
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const id = useId();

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
  }, [open]);

  function select(item: MenuItem) {
    setOpen(false);
    triggerRef.current?.focus();
    item.onSelect();
  }

  return (
    <div className="relative">
      {trigger({ open, toggle: () => setOpen((v) => !v), triggerRef, id })}

      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-label="Account"
          className={`absolute bottom-[calc(100%+6px)] z-50 w-56 overflow-hidden rounded-xl border border-white/10 bg-[#141416] p-1 shadow-2xl shadow-black/60 ${
            align === 'end' ? 'end-0' : 'start-0'
          }`}
        >
          {header && (
            <div className="border-b border-white/[0.06] px-2.5 py-2">
              {header}
            </div>
          )}
          {items.map((item, index) => (
            <button
              key={item.id}
              role="menuitem"
              type="button"
              onClick={() => select(item)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13px] transition-colors hover:bg-white/[0.06] focus:bg-white/[0.06] focus:outline-none ${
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
        </div>
      )}
    </div>
  );
}
