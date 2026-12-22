import type { Source, SourceLane } from '@nexus/contracts';

/**
 * Citations are references to *documents*, not to chunks.
 *
 * One document can support an answer with three passages; the learner should
 * see one numbered source with three excerpts, and the number must match the
 * `[n]` the model wrote. The server assigns stable per-conversation numbers
 * (see `assignCitationNumbers`), and this module turns a message's sources into
 * that shape for the UI.
 */

export interface CitationGroup {
  /** Number the answer cites this document by. */
  number: number;
  documentId: string;
  title: string;
  fileType: string | null;
  /** My source (learner) or an approved Researched source. */
  lane: SourceLane;
  /** Every passage retrieved from this document, best first. */
  passages: Source[];
  /** True when the answer actually cited this document. */
  cited: boolean;
  /** Highest relevance among its passages, 0..1. */
  relevance: number;
}

export function citationHref(number: number): string {
  return `#cite-${number}`;
}

/** The citation number of an internal `#cite-N` link, when it is one. */
export function parseCitationHref(href: string | undefined): number | null {
  if (!href) return null;
  const match = /^#cite-(\d{1,3})$/.exec(href);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isInteger(value) && value > 0 ? value : null;
}

/** Same document, same number - even if the server did not stamp one. */
export function groupSources(sources: readonly Source[]): CitationGroup[] {
  const documentIds: string[] = [];
  for (const source of sources) {
    if (!documentIds.includes(source.documentId)) {
      documentIds.push(source.documentId);
    }
  }

  const groups = new Map<string, CitationGroup>();
  for (const source of sources) {
    const fallbackNumber = documentIds.indexOf(source.documentId) + 1;
    const number = source.citationNumber ?? fallbackNumber;
    const existing = groups.get(source.documentId);
    if (existing) {
      existing.passages.push(source);
      existing.cited ||= source.cited === true;
      existing.relevance = Math.max(existing.relevance, source.similarity ?? 0);
      continue;
    }
    groups.set(source.documentId, {
      number,
      documentId: source.documentId,
      title: source.title,
      fileType: source.fileType ?? null,
      lane: source.lane ?? 'learner',
      passages: [source],
      cited: source.cited === true,
      relevance: source.similarity ?? 0,
    });
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      passages: [...group.passages].sort(
        (a, b) => (b.similarity ?? 0) - (a.similarity ?? 0),
      ),
    }))
    .sort((a, b) => a.number - b.number);
}

export type RelevanceBand = 'high' | 'medium' | 'low' | 'unknown';

/** Relevance is a band, not a score: "71%" invites false precision. */
export function relevanceBand(score: number | undefined | null): RelevanceBand {
  if (score == null || Number.isNaN(score)) return 'unknown';
  if (score >= 0.75) return 'high';
  if (score >= 0.5) return 'medium';
  if (score > 0) return 'low';
  return 'unknown';
}

const FENCE_RE = /^\s*(```|~~~)/;
const CITATION_RE = /(?<!\\)\[(\d{1,3})\](?!\()/g;

/**
 * Turn bare `[n]` markers into internal citation links so the Markdown
 * renderer can make them interactive. Code blocks and inline code are left
 * untouched (a `[1]` in a code sample is code), and markers that are already
 * links are not linked twice.
 */
export function linkifyCitations(content: string): string {
  let inFence = false;
  return content
    .split('\n')
    .map((line) => {
      if (FENCE_RE.test(line)) {
        inFence = !inFence;
        return line;
      }
      if (inFence) return line;
      // Split on inline code spans so only prose is rewritten.
      return line
        .split(/(`[^`]*`)/g)
        .map((part, index) =>
          index % 2 === 1
            ? part
            : part.replace(CITATION_RE, (_match, number: string) => {
                return `[${number}](${citationHref(Number(number))})`;
              }),
        )
        .join('');
    })
    .join('\n');
}

/** Plain-text label for a group: "Source 2 · chapter-3.pdf". */
export function citationLabel(group: CitationGroup): string {
  return `Source ${group.number} · ${group.title}`;
}
