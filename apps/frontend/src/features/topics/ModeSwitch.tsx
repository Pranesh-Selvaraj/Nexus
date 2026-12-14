import { useEffect } from 'react';

import type { TopicCapabilities } from '@nexus/contracts';

export interface ModeOption<T extends string> {
  id: T;
  label: string;
  hint: string;
  requires?: keyof TopicCapabilities;
}

/**
 * The topic's modes as a **lens bar** rather than a tab strip.
 *
 * Tabs say "these are separate pages"; the modes of a topic are lenses on the
 * same material — the sources never move, only what you do with them. The bar
 * makes that difference legible: one control, the active lens filled, its purpose
 * written next to it instead of hidden in a tooltip, and `1`–`4` as shortcuts so
 * switching costs one keystroke and no travel to the tab row.
 *
 * Modes the topic's kind does not have are absent, not disabled: a greyed button
 * for "Voice" on a Python topic would only invite the question "why can't I?".
 */
export function ModeSwitch<T extends string>({
  modes,
  active,
  onSelect,
}: {
  modes: readonly ModeOption<T>[];
  active: T;
  onSelect: (mode: T) => void;
}) {
  const current = modes.find((mode) => mode.id === active) ?? modes[0];

  // Number keys jump between lenses; ignored while typing.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) {
        return;
      }
      const index = Number(event.key) - 1;
      const mode = Number.isInteger(index) ? modes[index] : undefined;
      if (mode) {
        event.preventDefault();
        onSelect(mode.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modes, onSelect]);

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-2">
      <div
        role="radiogroup"
        aria-label="Learning mode"
        className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1"
      >
        {modes.map((mode, index) => {
          const isActive = mode.id === active;
          return (
            <button
              key={mode.id}
              role="radio"
              aria-checked={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onSelect(mode.id)}
              title={`${mode.hint}  ·  ${index + 1}`}
              className={`group relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-nexus-600/20 text-nexus-100 ring-1 ring-inset ring-nexus-600/40'
                  : 'text-zinc-400 hover:bg-surface-hover hover:text-zinc-200'
              }`}
            >
              {mode.label}
              <span
                aria-hidden
                className={`hidden rounded-[3px] border px-1 text-[8px] leading-[1.35] tabular-nums sm:inline-block ${
                  isActive
                    ? 'border-nexus-500/40 text-nexus-300/80'
                    : 'border-line text-zinc-600'
                }`}
              >
                {index + 1}
              </span>
            </button>
          );
        })}
      </div>
      {current && (
        <p className="hidden min-w-0 flex-1 truncate text-[11px] text-zinc-500 sm:block">
          {current.hint}
        </p>
      )}
    </div>
  );
}
