import type { MentionDocument } from './mentions';

/**
 * The `@` source picker above the composer. A listbox that keeps focus in the
 * textarea: arrows move, Enter or Tab scopes the question to that source, Escape
 * dismisses.
 */
export function MentionMenu({
  documents,
  activeIndex,
  onSelect,
  onHover,
  id,
}: {
  documents: readonly MentionDocument[];
  activeIndex: number;
  onSelect: (document: MentionDocument) => void;
  onHover: (index: number) => void;
  id: string;
}) {
  return (
    <div
      id={id}
      role="listbox"
      aria-label="Scope to a source"
      className="absolute bottom-full start-0 z-20 mb-2 w-full max-w-md overflow-hidden rounded-xl border border-line bg-popover shadow-xl"
    >
      <p className="border-b border-line px-3 py-1.5 text-[10px] uppercase tracking-wider text-zinc-500">
        Ask only these sources
      </p>
      <ul className="max-h-64 overflow-y-auto py-1">
        {documents.map((document, index) => (
          <li key={document.id}>
            <button
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => {
                event.preventDefault();
                onSelect(document);
              }}
              onMouseEnter={() => onHover(index)}
              className={`flex w-full items-center gap-2 px-3 py-2 text-start transition-colors ${
                index === activeIndex ? 'bg-surface-hover' : ''
              }`}
            >
              <span className="shrink-0 rounded bg-surface-hover px-1 font-mono text-[10px] uppercase text-zinc-400">
                {(document.fileType ?? 'txt').slice(0, 4)}
              </span>
              <span className="min-w-0 truncate text-[12px] text-zinc-200">
                {document.title}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-3 py-1.5 text-[10px] text-zinc-600">
        ↑↓ to choose · Enter to scope · Esc to dismiss
      </p>
    </div>
  );
}
