import { useEffect, useRef } from 'react';

import { trpc } from '../../platform/trpc';

/**
 * The source behind a citation.
 *
 * The evidence drawer shows the passages an answer used; this shows the document
 * they came from, opened at the cited page. The text is the same text the answer
 * was given (assembled from the indexed chunks), and "Open original" serves the
 * stored file through an authenticated route — PDFs and images render, HTML is
 * served as plain text so a stored page cannot run script on this origin.
 */
export function SourceViewer({
  documentId,
  initialPage,
  onClose,
}: {
  documentId: string;
  /** Page the citation pointed at; scrolled into view when present. */
  initialPage?: number | null;
  onClose: () => void;
}) {
  const text = trpc.document.text.useQuery({ documentId });
  const panelRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef(new Map<number, HTMLElement>());

  useEffect(() => {
    if (initialPage == null) return;
    pageRefs.current
      .get(initialPage)
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [initialPage, text.data]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const data = text.data;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-end">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/60"
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="source-viewer-title"
        tabIndex={-1}
        className="relative flex h-full w-[520px] max-w-[95vw] flex-col border-s border-line bg-popover shadow-2xl outline-none"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h2
              id="source-viewer-title"
              className="truncate text-[13px] font-semibold text-zinc-100"
            >
              {data?.title ?? 'Source'}
            </h2>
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
      </aside>
    </div>
  );
}
