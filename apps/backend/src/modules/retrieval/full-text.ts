/**
 * Whole-document context.
 *
 * Retrieval sends the passages that match the question, which is the right
 * default. But when a learner scopes a question to one short source — "what does
 * *this* paper say about method?" — the honest answer needs the document, not the
 * three chunks that happen to share words with the question. Below a cutoff,
 * the whole document is cheaper (no embedding call) and strictly more complete.
 *
 * Above the cutoff the retrieved passages are still the right answer: a 300-page
 * book does not fit in a context window, and pretending it does would truncate
 * silently. The rules are pure so the decision is testable.
 */

export interface FullTextChunk {
  content: string;
  /** Position in the document; chunks are stored out of order by insertion. */
  chunkIndex: number;
  page: number | null;
  pageEnd: number | null;
  headingPath: string[];
}

export interface AssembledDocument {
  /** The document's text, in reading order. */
  text: string;
  /** Total characters after joining. */
  chars: number;
  /** Page span covered, when the chunks carry pages. */
  page: number | null;
  pageEnd: number | null;
  /** Distinct heading paths, in order of first appearance. */
  headingPath: string[];
}

/** Join a document's chunks in reading order into one text. */
export function assembleDocument(
  chunks: readonly FullTextChunk[],
): AssembledDocument {
  const ordered = [...chunks].sort((a, b) => a.chunkIndex - b.chunkIndex);
  const text = ordered
    .map((chunk) => chunk.content.trim())
    .filter((content) => content !== '')
    .join('\n\n');

  const pages = ordered
    .map((chunk) => chunk.page)
    .filter((page): page is number => page != null);
  const pageEnds = ordered
    .map((chunk) => chunk.pageEnd ?? chunk.page)
    .filter((page): page is number => page != null);

  const headingPath: string[] = [];
  for (const chunk of ordered) {
    if (chunk.headingPath.length === 0) continue;
    const key = chunk.headingPath.join(' › ');
    if (!headingPath.includes(key)) headingPath.push(key);
  }

  return {
    text,
    chars: text.length,
    page: pages.length > 0 ? Math.min(...pages) : null,
    pageEnd: pageEnds.length > 0 ? Math.max(...pageEnds) : null,
    headingPath,
  };
}

/**
 * True when the whole document fits and the mode is enabled. `0` disables the
 * mode entirely, which is how an instance that wants retrieval-only behaviour
 * opts out.
 */
export function shouldSendWholeDocument(
  chars: number,
  cutoffChars: number,
): boolean {
  if (cutoffChars <= 0) return false;
  return chars > 0 && chars <= cutoffChars;
}
