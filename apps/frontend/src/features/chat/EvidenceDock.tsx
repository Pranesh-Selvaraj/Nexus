import { useEffect, useMemo, useRef } from 'react';

import type { Source } from '@nexus/contracts';

import { useMediaQuery } from '../../platform/useMediaQuery';
import {
  groupSources,
  relevanceBand,
  type CitationGroup,
  type RelevanceBand,
} from './citations';
import { LaneBadge } from '../research/LaneBadge';

interface Props {
  /** Every source of the answer being inspected. */
  sources: Source[];
  /** Citation the learner clicked; the matching group is scrolled into view. */
  initialNumber?: number | null;
  onClose: () => void;
  /** Carry a passage into the next question. */
  onAsk: (prompt: string) => void;
  /** Open the source document itself at this page. */
  onOpenSource?: (documentId: string, page: number | null) => void;
  /** Save a passage to Notes, linked to the source it came from. */
  onHighlight?: (source: Source) => void;
  /** Turn a passage into a short quiz. */
  onQuiz?: (source: Source) => void;
}

const BAND_LABEL: Record<RelevanceBand, string> = {
  high: 'Strong match',
  medium: 'Partial match',
  low: 'Weak match',
  unknown: 'No score',
};

const BAND_CLASS: Record<RelevanceBand, string> = {
  high: 'border-emerald-800/60 bg-emerald-950/40 text-emerald-300',
  medium: 'border-amber-800/60 bg-amber-950/30 text-amber-300',
  low: 'border-zinc-700 bg-zinc-900 text-zinc-400',
  unknown: 'border-zinc-800 bg-zinc-950 text-zinc-500',
};

function pageLabel(source: Source): string | null {
  if (source.page == null) return null;
  if (source.pageEnd != null && source.pageEnd !== source.page) {
    return `pp. ${source.page}–${source.pageEnd}`;
  }
  return `p. ${source.page}`;
}

/** The question a passage turns into when the learner asks about it. */
export function passagePrompt(group: CitationGroup, source: Source): string {
  const excerpt = source.content.replace(/\s+/g, ' ').trim().slice(0, 400);
  return `Explain this passage from "${group.title}" in my own words, then give me one question to test whether I understood it:\n\n"${excerpt}"`;
}

function EvidenceBody({
  sources,
  initialNumber,
  onClose,
  onAsk,
  onOpenSource,
  onHighlight,
  onQuiz,
  onCloseFocus,
}: Props & { onCloseFocus?: () => void }) {
  const groups = useMemo(() => groupSources(sources), [sources]);
  const groupRefs = useRef(new Map<number, HTMLElement>());
  const cited = groups.filter((group) => group.cited).length;

  useEffect(() => {
    if (initialNumber == null) return;
    groupRefs.current
      .get(initialNumber)
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [initialNumber, groups]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <>
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2
            id="evidence-title"
            className="text-[13px] font-semibold text-zinc-100"
          >
            Evidence
          </h2>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            {groups.length} source{groups.length === 1 ? '' : 's'} · {cited}{' '}
            cited in the answer
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            onClose();
            onCloseFocus?.();
          }}
          aria-label="Close evidence"
          className="shrink-0 rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover hover:text-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexus-400"
        >
          Close
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {groups.map((group) => {
          const band = relevanceBand(group.relevance);
          return (
            <section
              key={group.documentId}
              ref={(node) => {
                if (node) groupRefs.current.set(group.number, node);
              }}
              className={`rounded-xl border p-3 ${
                initialNumber === group.number
                  ? 'border-nexus-600/60 bg-nexus-950/30'
                  : 'border-line bg-surface'
              }`}
            >
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded bg-nexus-950/60 px-1 font-mono text-[11px] text-nexus-300">
                  {group.number}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-[12px] font-medium text-zinc-200">
                    {group.title}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <LaneBadge lane={group.lane} />
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] ${BAND_CLASS[band]}`}
                    >
                      {BAND_LABEL[band]}
                    </span>
                    {onOpenSource && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenSource(
                            group.documentId,
                            group.passages[0]?.page ?? null,
                          )
                        }
                        className="rounded border border-line px-1.5 py-0.5 text-[10px] text-nexus-300 hover:bg-surface-hover"
                      >
                        Open source
                      </button>
                    )}
                    {group.cited && (
                      <span
                        className="rounded border border-emerald-800/60 bg-emerald-950/30 px-1.5 py-0.5 text-[10px] text-emerald-300"
                        title="The answer cites this source"
                      >
                        cited
                      </span>
                    )}
                    {group.passages.some((passage) => passage.fullText) ? (
                      <span
                        className="rounded border border-nexus-700/60 bg-nexus-950/40 px-1.5 py-0.5 text-[10px] text-nexus-300"
                        title="This question was answered from the whole document"
                      >
                        full document
                      </span>
                    ) : (
                      <span className="text-[10px] text-zinc-500">
                        {group.passages.length} passage
                        {group.passages.length === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <ul className="mt-2 space-y-2">
                {group.passages.map((passage) => {
                  const page = pageLabel(passage);
                  return (
                    <li
                      key={passage.id}
                      className="rounded-lg border border-line/70 bg-surface-hover/40 px-2.5 py-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                        <span className="truncate">
                          {passage.headingPath?.length
                            ? passage.headingPath.join(' › ')
                            : (passage.fileType ?? 'passage').toUpperCase()}
                        </span>
                        {page && (
                          <span className="shrink-0 tabular-nums">{page}</span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-5 whitespace-pre-wrap text-[12px] leading-relaxed text-zinc-400">
                        {passage.content}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onAsk(passagePrompt(group, passage))}
                          className="inline-flex min-h-8 items-center rounded-lg border border-line px-2 py-1 text-[11px] text-nexus-300 transition-colors hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexus-400"
                        >
                          Ask about this passage
                        </button>
                        {onHighlight && (
                          <button
                            type="button"
                            onClick={() => onHighlight(passage)}
                            className="inline-flex min-h-8 items-center rounded-lg border border-line px-2 py-1 text-[11px] text-amber-300 transition-colors hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
                          >
                            Highlight
                          </button>
                        )}
                        {onQuiz && passage.content.trim().length >= 20 && (
                          <button
                            type="button"
                            onClick={() => onQuiz(passage)}
                            className="inline-flex min-h-8 items-center rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-300 transition-colors hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexus-400"
                          >
                            Quiz me
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

/**
 * Evidence, beside the answer.
 *
 * A citation is a claim that the answer rests on a passage, so the passage
 * belongs next to the answer rather than behind a tooltip. The panel opens as a
 * right-hand drawer over the sources rail on a wide screen (the chat keeps its
 * width, so the answer stays readable) and as a sheet from the bottom on a
 * phone. Grouping is per document: one document, one number, every passage it
 * contributed.
 */
export function EvidenceDock(props: Props) {
  const wide = useMediaQuery('(min-width: 1024px)');
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  return (
    <div
      className={`fixed inset-0 z-40 flex ${
        wide ? 'items-stretch justify-end' : 'items-end justify-end'
      }`}
    >
      {/* Backdrop: a plain layer, not a control. The panel has its own Close
          button, so a second one with the same name would only make targeting
          ambiguous for screen readers and tests. */}
      <div
        aria-hidden="true"
        onClick={props.onClose}
        className="absolute inset-0 bg-black/50"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="evidence-title"
        tabIndex={-1}
        className={`relative flex flex-col overflow-hidden border-line bg-popover shadow-float outline-none ${
          wide
            ? 'h-full w-[400px] max-w-[90vw] border-s'
            : 'max-h-[80vh] w-full rounded-t-2xl border'
        }`}
      >
        <EvidenceBody {...props} />
      </div>
    </div>
  );
}
