import { useEffect, useRef } from 'react';

import { SectionIcon } from './SettingsSection';
import type { NavGroup, SectionId } from './sections';

export interface NavItem {
  id: SectionId;
  title: string;
  /** Number of settings rows in the section (0 for card-only sections). */
  count: number;
}

export interface NavGroupBlock {
  id: NavGroup;
  title: string;
  items: NavItem[];
}

/**
 * Settings categories. A list, not tabs: all categories are visible at once so
 * the shape of the settings is obvious; selecting one swaps the content beside
 * the rail. Groups are hairlines apart rather than boxed, so the rail reads as
 * a table of contents.
 */
export function SettingsNav({
  groups,
  active,
  onSelect,
}: {
  groups: readonly NavGroupBlock[];
  active: SectionId;
  onSelect: (id: SectionId) => void;
}) {
  return (
    <div className="flex flex-col gap-3 px-2 pb-4 pt-2">
      {groups.map((group) => (
        <nav key={group.id} aria-label={group.title} className="space-y-0.5">
          <p className="px-2.5 pb-1 text-[10px] font-normal text-zinc-500">
            {group.title}
          </p>
          {group.items.map((item) => {
            const isActive = item.id === active;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                aria-current={isActive ? 'true' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-start text-xs transition-colors ${
                  isActive
                    ? 'bg-surface-hover text-zinc-100'
                    : 'text-zinc-500 hover:bg-surface-hover hover:text-zinc-100'
                }`}
              >
                <span className={isActive ? 'text-zinc-300' : 'text-zinc-500'}>
                  <SectionIcon id={item.id} />
                </span>
                <span className="min-w-0 flex-1 truncate">{item.title}</span>
                {item.count > 0 && (
                  <span
                    aria-hidden
                    className="shrink-0 text-[10px] tabular-nums text-zinc-500"
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      ))}
    </div>
  );
}

/** Narrow-screen version: horizontally scrollable chips under the header. */
export function SettingsTabs({
  items,
  active,
  onSelect,
}: {
  items: readonly NavItem[];
  active: SectionId;
  onSelect: (id: SectionId) => void;
}) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  // The chip row is wider than a phone: keep the current category visible
  // instead of leaving the highlight off-screen after a selection.
  useEffect(() => {
    activeRef.current?.scrollIntoView({
      inline: 'nearest',
      block: 'nearest',
    });
  }, [active]);

  return (
    <div
      role="tablist"
      aria-label="Settings sections"
      className="flex gap-1.5 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible"
    >
      {items.map((item, index) => {
        const isActive = item.id === active;
        return (
          <button
            key={item.id}
            ref={(element) => {
              tabRefs.current[item.id] = element;
              if (isActive) activeRef.current = element;
            }}
            role="tab"
            aria-selected={isActive}
            aria-controls={`settings-${item.id}`}
            tabIndex={isActive ? 0 : -1}
            type="button"
            onKeyDown={(event) => {
              let next = -1;
              if (event.key === 'ArrowRight') next = (index + 1) % items.length;
              else if (event.key === 'ArrowLeft')
                next = (index - 1 + items.length) % items.length;
              else if (event.key === 'Home') next = 0;
              else if (event.key === 'End') next = items.length - 1;
              if (next === -1) return;
              event.preventDefault();
              const target = items[next]!;
              onSelect(target.id);
              tabRefs.current[target.id]?.focus();
            }}
            onClick={() => onSelect(item.id)}
            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs transition-colors ${
              isActive
                ? 'bg-surface-hover text-zinc-100'
                : 'bg-surface-hover text-zinc-400'
            }`}
          >
            {item.title}
          </button>
        );
      })}
    </div>
  );
}
