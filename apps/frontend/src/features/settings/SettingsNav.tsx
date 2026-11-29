import { SectionIcon } from './SettingsSection';
import type { SectionId } from './sections';

export interface NavItem {
  id: SectionId;
  title: string;
  /** Number of settings rows in the section (0 for card-only sections). */
  count: number;
}

/**
 * Settings categories. A list, not tabs: all categories are visible at once so
 * the shape of the page is obvious, and the highlight follows the scroll
 * position instead of pretending the page is paginated.
 */
export function SettingsNav({
  items,
  active,
  onSelect,
}: {
  items: readonly NavItem[];
  active: SectionId;
  onSelect: (id: SectionId) => void;
}) {
  return (
    <nav aria-label="Settings sections" className="flex flex-col gap-0.5 p-2">
      {items.map((item) => {
        const isActive = item.id === active;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-current={isActive ? 'true' : undefined}
            className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13px] transition-colors ${
              isActive
                ? 'bg-nexus-600/15 text-nexus-100 ring-1 ring-inset ring-nexus-600/30'
                : 'text-zinc-400 hover:bg-zinc-900/60 hover:text-zinc-200'
            }`}
          >
            <SectionIcon id={item.id} />
            <span className="min-w-0 flex-1 truncate">{item.title}</span>
            {item.count > 0 && (
              <span
                aria-hidden
                className={`shrink-0 rounded px-1 text-[10px] tabular-nums ${
                  isActive ? 'text-nexus-300/80' : 'text-zinc-600'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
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
  return (
    <div
      role="tablist"
      aria-label="Settings sections"
      className="flex gap-1.5 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {items.map((item) => {
        const isActive = item.id === active;
        return (
          <button
            key={item.id}
            role="tab"
            aria-selected={isActive}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs transition-colors ${
              isActive
                ? 'bg-nexus-600/20 text-nexus-200 ring-1 ring-inset ring-nexus-600/40'
                : 'bg-zinc-900 text-zinc-400'
            }`}
          >
            {item.title}
          </button>
        );
      })}
    </div>
  );
}
