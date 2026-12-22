import { useEffect, useRef } from 'react';

import { trpc } from '../../platform/trpc';
import type { SourceMode } from './source-pane';
import { LaneBadge } from '../research/LaneBadge';

/**
 * The source behind a citation, readable next to the answer.
 *
 * Two presentations, one body: `SourcePane` docks the document beside the chat
 * so the answer and the passage it came from can be read at the same time, and
 * `SourceViewer` is the overlay used when there is no room for a second column.
 * The content is the text the answer was actually given (assembled from the
 * indexed chunks), page by page; "Open original" serves the stored file through
 * an authenticated route — PDFs and images render, HTML is served as plain text
 * so a stored page cannot run script on this origin.
 */
export function SourceContent({
  documentId,
  initialPage,
  onClose,
  mode,
  onModeChange,
  variant,
}: {
  documentId: string;
  /** Page the citation pointed at; scrolled into view when present. */
  initialPage?: number | null;
  onClose: () => void;
  mode: SourceMode;
  onModeChange: (mode: SourceMode) => void;
  variant: 'pane' | 'overlay';
}) {
  const text = trpc.document.text.useQuery({ documentId });
  const pageRefs = useRef(new Map<number, HTMLElement>());

  useEffect(() => {
    if (initialPage == null) return;
    pageRefs.current
      .get(initialPage)
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [initialPage, text.data]);

  const data = text.data;
  const headingId = `source-${variant}-title`;

  return (
    <>
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <h2
              id={headingId}
              className="truncate text-[13px] font-semibold text-zinc-100"
            >
              {data?.title ?? 'Source'}
            </h2>
            {data && <LaneBadge lane={data.sourceLane} />}
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            {data
              ? [
                  (data.fileType ?? 'document').toUpperCase(),
                  data.page != null
                    ? `p. ${data.page}${data.pageEnd && data.pageEnd !== data.page ? `–${data.pageEnd}` : ''}`
                    : null,
                  `${data.chars.toLocaleString()} characters`,
                  data.truncated ? 'first part only' : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : 'Loading…'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <a
            href={`/api/documents/${documentId}/file`}
            target="_blank"
            rel="noreferrer noopener"
            className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-300 hover:bg-surface-hover"
          >
            Open original
          </a>
          <button
            type="button"
            onClick={() =>
              onModeChange(mode === 'docked' ? 'overlay' : 'docked')
            }
            title={
              mode === 'docked'
                ? 'Open as an overlay instead of beside the chat'
                : 'Dock the source beside the chat'
            }
            className="hidden rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover xl:inline-flex"
          >
            {mode === 'docked' ? 'Overlay' : 'Dock'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close source"
            className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
          >
            Close
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {text.isLoading && (
          <p className="text-[12px] text-zinc-500">Loading the document…</p>
        )}
        {text.isError && (
          <p className="text-[12px] leading-relaxed text-amber-300">
            This source could not be read. It may still be indexing, or it may
            have been removed from the topic.
          </p>
        )}
        {data && data.pages.length === 0 && (
          <p className="text-[12px] leading-relaxed text-zinc-500">
            No text is stored for this source yet — it may still be indexing.
          </p>
        )}
        {data?.pages.map((page, index) => (
          <section
            key={`${page.page ?? 'body'}-${index}`}
            ref={(node) => {
              if (node && page.page != null) {
                pageRefs.current.set(page.page, node);
              }
            }}
            className={`mb-3 rounded-lg ${
              page.page != null && page.page === initialPage
                ? 'border border-nexus-600/60 bg-nexus-950/20 p-3'
                : ''
            }`}
          >
            {page.page != null && (
              <p className="mb-1 text-[10px] uppercase tracking-wider text-zinc-500">
                Page {page.page}
              </p>
            )}
            <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-zinc-300">
              {page.text}
            </p>
          </section>
        ))}
      </div>
    </>
  );
}

/**
 * The document docked beside the conversation. Hidden below `xl`: two columns and
 * a chat do not fit on a phone, where the overlay takes over.
 */
export function SourcePane({
  documentId,
  initialPage,
  onClose,
  mode,
  onModeChange,
}: {
  documentId: string;
  initialPage?: number | null;
  onClose: () => void;
  mode: SourceMode;
  onModeChange: (mode: SourceMode) => void;
}) {
  return (
    <section
      aria-label="Source"
      className="hidden h-full w-[440px] shrink-0 flex-col border-s border-line bg-panel xl:flex"
    >
      <SourceContent
        documentId={documentId}
        initialPage={initialPage}
        onClose={onClose}
        mode={mode}
        onModeChange={onModeChange}
        variant="pane"
      />
    </section>
  );
}

/** The overlay: a drawer on a wide screen, a sheet on a phone. */
export function SourceViewer({
  documentId,
  initialPage,
  onClose,
  mode,
  onModeChange,
}: {
  documentId: string;
  initialPage?: number | null;
  onClose: () => void;
  mode: SourceMode;
  onModeChange: (mode: SourceMode) => void;
}) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-end">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/60"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="source-overlay-title"
        className="relative flex h-full w-[520px] max-w-[95vw] flex-col border-s border-line bg-popover shadow-float"
      >
        <SourceContent
          documentId={documentId}
          initialPage={initialPage}
          onClose={onClose}
          mode={mode}
          onModeChange={onModeChange}
          variant="overlay"
        />
      </div>
    </div>
  );
}
