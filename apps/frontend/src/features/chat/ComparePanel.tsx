import { useState } from 'react';

import type { Source } from '@nexus/contracts';

import { Markdown } from '../../components/Markdown';

export interface CompareColumn {
  model: string;
  content: string | null;
  error: string | null;
}

/**
 * Side-by-side answers to the same grounded question.
 *
 * The columns share one retrieval pass, so the evidence and its citation numbers
 * are identical: what differs is the answer, not what it was given. Nothing here
 * is a turn in the conversation — keeping one re-asks with that model through the
 * normal path, which is the only way an answer becomes part of the transcript.
 */
export function ComparePanel({
  question,
  columns,
  sources,
  pending,
  onKeep,
  onDismiss,
}: {
  question: string;
  columns: CompareColumn[];
  sources: Source[];
  pending: boolean;
  onKeep: (model: string) => void;
  onDismiss: () => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <section
      aria-label="Model comparison"
      className="mb-3 rounded-xl border border-line bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-zinc-300">
            {pending
              ? `Asking ${columns.length} models…`
              : `${columns.length} answers to the same question`}
          </p>
          <p className="truncate text-[11px] text-zinc-500" dir="auto">
            {question}
            {sources.length > 0
              ? ` · ${sources.length} shared source${sources.length === 1 ? '' : 's'}`
              : ' · no sources retrieved'}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
        >
          Dismiss
        </button>
      </div>

      <div className="grid gap-2 p-2 sm:grid-cols-2">
        {columns.map((column) => (
          <article
            key={column.model}
            aria-label={`Answer from ${column.model}`}
            className="flex min-w-0 flex-col rounded-lg border border-line"
          >
            <header className="flex items-center justify-between gap-1.5 border-b border-line px-2 py-1.5">
              {/* Model ids often differ only in their tail, so wrap instead of
                  truncating: the distinguishing part must stay visible. */}
              <span
                title={column.model}
                className="min-w-0 break-all font-mono text-[10px] leading-tight text-zinc-300"
              >
                {column.model}
              </span>
              {column.content && (
                <button
                  type="button"
                  onClick={() => onKeep(column.model)}
                  className="shrink-0 rounded-md border border-line px-1.5 py-0.5 text-[10px] text-zinc-400 transition-colors hover:bg-surface-hover hover:text-zinc-100"
                  title="Ask again with this model and keep the answer in the conversation"
                >
                  Keep this answer
                </button>
              )}
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5">
              {column.error ? (
                <p className="text-[11px] leading-relaxed text-red-300">
                  {column.error}
                </p>
              ) : column.content === null ? (
                <p className="text-[11px] text-zinc-500">Waiting…</p>
              ) : (
                <div>
                  <div
                    className={
                      expanded === column.model
                        ? 'text-[12px] leading-relaxed text-zinc-300'
                        : 'max-h-48 overflow-hidden text-[12px] leading-relaxed text-zinc-300'
                    }
                  >
                    <Markdown content={column.content} />
                  </div>
                  {/* Outside the clipped box, so the control is never cut off. */}
                  {expanded !== column.model && (
                    <button
                      type="button"
                      onClick={() => setExpanded(column.model)}
                      className="mt-1 text-[10px] text-nexus-400 hover:underline"
                    >
                      Show full answer
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>

      <p className="px-3 pb-2 text-[10px] leading-relaxed text-zinc-500">
        A comparison is not part of the conversation — keeping an answer asks
        the same question again with that model so it is stored and cited.
      </p>
    </section>
  );
}
