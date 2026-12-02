import type { ChatCommand } from './commands';

/**
 * The `/` palette above the composer. A listbox, not a menu of buttons: arrow
 * keys move, Enter or Tab applies, Escape dismisses, and the composer keeps
 * focus so the learner never leaves the sentence they were writing.
 */
export function CommandMenu({
  commands,
  activeIndex,
  onSelect,
  onHover,
  id,
}: {
  commands: readonly ChatCommand[];
  activeIndex: number;
  onSelect: (command: ChatCommand) => void;
  onHover: (index: number) => void;
  /** Id for `aria-controls` on the textarea. */
  id: string;
}) {
  return (
    <div
      id={id}
      role="listbox"
      aria-label="Composer commands"
      className="absolute bottom-full start-0 z-20 mb-2 w-full max-w-md overflow-hidden rounded-xl border border-line bg-popover shadow-xl"
    >
      <p className="border-b border-line px-3 py-1.5 text-[10px] uppercase tracking-wider text-zinc-500">
        Learning moves
      </p>
      <ul className="max-h-64 overflow-y-auto py-1">
        {commands.map((command, index) => (
          <li key={command.id}>
            <button
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              // mousedown fires before blur, so the click cannot steal focus
              // from the textarea.
              onMouseDown={(event) => {
                event.preventDefault();
                onSelect(command);
              }}
              onMouseEnter={() => onHover(index)}
              className={`flex w-full items-start gap-2 px-3 py-2 text-start transition-colors ${
                index === activeIndex ? 'bg-surface-hover' : ''
              }`}
            >
              <span className="mt-0.5 shrink-0 rounded bg-surface-hover px-1 font-mono text-[10px] text-nexus-300">
                /{command.name}
              </span>
              <span className="min-w-0">
                <span className="block text-[12px] text-zinc-200">
                  {command.label}
                </span>
                <span className="block text-[11px] leading-snug text-zinc-500">
                  {command.description}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-3 py-1.5 text-[10px] text-zinc-600">
        ↑↓ to choose · Enter to insert · Esc to dismiss
      </p>
    </div>
  );
}
