/**
 * Recursive character splitting (issue #128).
 *
 * The ingestion pipeline used LangChain's `RecursiveCharacterTextSplitter` for
 * exactly this one job, and that dependency brought `@langchain/core` (with its
 * OpenTelemetry, SigV4 and OpenAI peers), `js-tiktoken` (21 MB of tokenizer
 * data) and `rxjs` into the install for a function that is pure string
 * handling. This is that function, with the same contract:
 *
 *   1. Try the first separator; if a piece still exceeds `chunkSize`, split it
 *      with the next separator, and so on down to characters.
 *   2. Merge neighbouring pieces back together while they fit, so chunks are
 *      full rather than one sentence each.
 *   3. Carry `chunkOverlap` characters from the end of one chunk into the next,
 *      so a sentence that straddles a boundary is still retrievable.
 *
 * Deliberate differences from the library: no tokenizer (the pipeline keeps its
 * cheap ~4-chars/token estimate, which is what context budgeting needs), and no
 * metadata keys — the caller owns page, heading and hash bookkeeping.
 */

/** Separators tried in order, from the most semantic to the least. */
export const DEFAULT_SEPARATORS = [
  '\n\n',
  '\n',
  '. ',
  '! ',
  '? ',
  '; ',
  ', ',
  ' ',
  '',
] as const;

export interface SplitOptions {
  chunkSize: number;
  chunkOverlap: number;
  separators?: readonly string[];
}

/**
 * Split one text into chunks of at most `chunkSize` characters, carrying
 * `chunkOverlap` characters across boundaries.
 *
 * The invariants the tests pin: no chunk exceeds `chunkSize` unless a single
 * unbreakable run does, consecutive chunks overlap by *at most* `chunkOverlap`,
 * and joining the chunks (deduplicated on the overlap) reproduces the input.
 */
export function splitRecursive(text: string, options: SplitOptions): string[] {
  const chunkSize = Math.max(1, Math.floor(options.chunkSize));
  const overlap = Math.min(
    Math.max(0, Math.floor(options.chunkOverlap)),
    // Overlap at or above the chunk size would never advance.
    Math.max(0, chunkSize - 1),
  );
  const separators = options.separators ?? DEFAULT_SEPARATORS;

  const pieces = splitWithSeparators(text, separators, chunkSize);
  return mergePieces(pieces, chunkSize, overlap);
}

/**
 * Break `text` into pieces no longer than `limit`, descending through the
 * separators. A separator of `''` means "hard cut", which is the base case.
 */
function splitWithSeparators(
  text: string,
  separators: readonly string[],
  limit: number,
): string[] {
  if (text.length <= limit) return text.length > 0 ? [text] : [];

  const [separator = '', ...rest] = separators;

  if (separator === '') {
    // Base case: hard slices. Nothing can be smaller than one character.
    const slices: string[] = [];
    for (let start = 0; start < text.length; start += limit) {
      slices.push(text.slice(start, start + limit));
    }
    return slices;
  }

  // Keep the separator attached to the left piece: dropping it loses the
  // sentence break the next stage needs, and `''` would glue words together.
  const parts: string[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const found = text.indexOf(separator, cursor);
    if (found === -1) {
      parts.push(text.slice(cursor));
      break;
    }
    const end = found + separator.length;
    parts.push(text.slice(cursor, end));
    cursor = end;
  }

  const pieces: string[] = [];
  for (const part of parts) {
    if (part.length <= limit) {
      pieces.push(part);
      continue;
    }
    // Too long for this separator: recurse with the next one.
    pieces.push(...splitWithSeparators(part, rest, limit));
  }
  return pieces;
}

/**
 * Greedily merge pieces into chunks, then prepend the tail of the previous
 * chunk as overlap. The overlap slice is shortened for the first chunk and when
 * it would make the chunk exceed `limit`.
 */
function mergePieces(
  pieces: string[],
  limit: number,
  overlap: number,
): string[] {
  const chunks: string[] = [];
  let current = '';

  const flush = () => {
    if (current.trim().length > 0) chunks.push(current);
    current = '';
  };

  for (const piece of pieces) {
    if (current.length + piece.length <= limit) {
      current += piece;
      continue;
    }

    // The piece does not fit: close the current chunk and start the next one
    // with the overlap carried over.
    flush();
    if (piece.length <= limit) {
      const carry = overlap > 0 ? previousTail(chunks, overlap) : '';
      current = carry + piece;
      if (current.length > limit) {
        // The carry did not fit beside this piece; drop it rather than cut the
        // piece, which would break the "chunks are maximal" promise.
        current = piece;
      }
    } else {
      // A single piece longer than the limit (no separator helped): slice it,
      // keeping the overlap between slices.
      let start = 0;
      while (start < piece.length) {
        const end = Math.min(piece.length, start + limit);
        const slice = piece.slice(start, end);
        if (start === 0 && overlap > 0) {
          const carry = previousTail(chunks, overlap);
          current =
            carry.length + slice.length <= limit ? carry + slice : slice;
        } else {
          current = slice;
        }
        flush();
        start = end - Math.min(overlap, end - start);
        if (end === piece.length) break;
      }
    }
  }
  flush();
  return chunks;
}

/** Last `count` characters of the most recent chunk, trimmed at the start. */
function previousTail(chunks: string[], count: number): string {
  const last = chunks[chunks.length - 1] ?? '';
  const tail = last.slice(Math.max(0, last.length - count));
  // Starting mid-word makes an unreadable citation; start at the next boundary.
  const boundary = tail.search(/[\s\n]/);
  return boundary === -1 ? tail : tail.slice(boundary + 1);
}
