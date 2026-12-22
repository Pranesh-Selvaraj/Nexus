import type { Source } from '@nexus/contracts';
import { pct } from './utils';
import { isImageFileType } from '@nexus/contracts';
import { documentImageUrl } from '../../lib/document-format';
import { citationHref } from './citations';
import { LaneBadge } from '../research/LaneBadge';

export function SourcesPanel({
  sources,
  onInspect,
  onOpenEvidence,
}: {
  sources: Source[];
  onInspect?: () => void;
  /** Open the docked evidence panel (passages beside the answer). */
  onOpenEvidence?: () => void;
}) {
  return (
    <div className="mt-3 border-t border-zinc-800 pt-2">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          Sources
        </p>
        <span className="flex items-center gap-3">
          {onOpenEvidence && (
            <button
              type="button"
              onClick={onOpenEvidence}
              className="text-[10px] text-nexus-300 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexus-400"
            >
              Read the passages
            </button>
          )}
          {onInspect && (
            <button
              type="button"
              onClick={onInspect}
              className="text-[10px] text-nexus-300 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexus-400"
            >
              Why these sources?
            </button>
          )}
        </span>
      </div>
      <div className="space-y-1">
        {/* Retrieval returns several passages per document; one row per
            document keeps the list readable (the evidence dock shows every
            passage). The row surfaces the best passage and a "+N" count. */}
        {sources
          .reduce<
            Array<{
              source: Source;
              count: number;
              cited: boolean;
              similarity: number;
            }>
          >((groups, source) => {
            const existing = groups.find(
              (group) => group.source.documentId === source.documentId,
            );
            if (existing) {
              existing.count += 1;
              existing.cited = existing.cited || Boolean(source.cited);
              existing.similarity = Math.max(
                existing.similarity,
                source.similarity,
              );
            } else {
              groups.push({
                source,
                count: 1,
                cited: Boolean(source.cited),
                similarity: source.similarity,
              });
            }
            return groups;
          }, [])
          .map(({ source, count, cited, similarity }, i) => {
            const number = source.citationNumber ?? i + 1;
            return (
              <div
                key={source.documentId}
                className="group flex items-start gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/60 px-2.5 py-1.5"
              >
                {/* The citation link sits beside the disclosure, not inside its
                    <summary>: a focusable descendant of summary is a
                    nested-interactive violation and a keyboard trap. */}
                <a
                  href={citationHref(source.citationNumber ?? i + 1)}
                  onClick={(event) => {
                    if (!onOpenEvidence) return;
                    event.preventDefault();
                    onOpenEvidence();
                  }}
                  className="shrink-0 font-mono text-xs text-nexus-400 hover:text-nexus-200"
                  aria-label={`Source ${number}`}
                  title={`Source ${number}`}
                >
                  {number}
                </a>
                <details className="min-w-0 flex-1">
                  <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs text-zinc-300">
                    {cited && (
                      <span
                        title="Cited in the answer"
                        className="shrink-0 text-emerald-400"
                      >
                        ✓
                      </span>
                    )}
                    <span className="shrink-0 text-zinc-600">·</span>
                    <span className="min-w-0 flex-1 truncate">
                      {source.title}
                    </span>
                    <LaneBadge lane={source.lane} />
                    {count > 1 && (
                      <span
                        title={`${count} matching passages; this row shows the best one`}
                        className="shrink-0 rounded bg-nexus-600/15 px-1 text-[9px] font-medium tabular-nums text-nexus-300"
                      >
                        +{count - 1}
                      </span>
                    )}
                    {source.fullText && (
                      <span
                        title="The whole document was sent, not just matching passages"
                        className="shrink-0 rounded border border-nexus-700/60 bg-nexus-950/40 px-1 text-[9px] uppercase tracking-wide text-nexus-300"
                      >
                        full text
                      </span>
                    )}
                    {source.page != null && (
                      <span className="shrink-0 text-zinc-600">
                        p.{source.page}
                        {source.pageEnd != null &&
                        source.pageEnd !== source.page
                          ? `–${source.pageEnd}`
                          : ''}
                      </span>
                    )}
                    <span className="shrink-0 text-zinc-600">
                      {Math.round(similarity * 100)}%
                    </span>
                  </summary>
                  {source.headingPath && source.headingPath.length > 0 && (
                    <p className="mt-1 text-[10px] uppercase tracking-wide text-zinc-600">
                      {source.headingPath.join(' › ')}
                    </p>
                  )}
                  {isImageFileType(source.fileType) && (
                    <div className="mt-1.5 flex items-start gap-2">
                      <img
                        src={documentImageUrl(source.documentId)}
                        alt=""
                        className="h-16 w-16 shrink-0 rounded border border-zinc-800 object-cover"
                      />
                      <p className="text-[10px] text-zinc-600">
                        {source.attached
                          ? `Attached image - its indexed description is source ${source.citationNumber ?? i + 1}`
                          : `Image source ${source.citationNumber ?? i + 1}`}
                      </p>
                    </div>
                  )}
                  <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-zinc-500 group-open:line-clamp-none line-clamp-4">
                    {source.content}
                  </p>
                  {count > 1 && (
                    <p className="mt-1 text-[10px] text-zinc-600">
                      Best of {count} matching passages — open “Read the
                      passages” for all of them.
                    </p>
                  )}
                  {(source.vectorScore != null ||
                    source.keywordScore != null ||
                    source.fusedScore != null) && (
                    <p className="mt-1 text-[10px] text-zinc-600">
                      vector {pct(source.vectorScore)} · keyword{' '}
                      {pct(source.keywordScore)} · fused{' '}
                      {pct(source.fusedScore)}
                    </p>
                  )}
                </details>
              </div>
            );
          })}
      </div>
    </div>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-zinc-500">{label}</dt>
      <dd className="text-zinc-300">{value}</dd>
    </div>
  );
}
