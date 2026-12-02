/**
 * Unified diff rendering.
 *
 * Models explain changes well with a diff, and a diff shown as one grey code
 * block hides the only thing that matters: which lines were added and which were
 * removed. This parses the common unified-diff shape into typed lines so the
 * renderer can colour them and keep the line numbers visible.
 *
 * Not execution: nothing here runs a command, and the "code execution" half of
 * the old roadmap item was deliberately dropped — see ADR 0015 §34.
 */

export type DiffLineKind = 'add' | 'remove' | 'context' | 'hunk' | 'meta';

export interface DiffLine {
  kind: DiffLineKind;
  /** Line content without the leading marker. */
  text: string;
}

/**
 * Parse a unified diff body. Anything that is not a diff still parses — every
 * line is `context` — so a mislabelled block degrades to code rather than to an
 * empty box.
 */
export function parseDiff(body: string): DiffLine[] {
  return body
    .replace(/\n+$/, '')
    .split('\n')
    .map((line) => {
      if (
        line.startsWith('+++') ||
        line.startsWith('---') ||
        line.startsWith('diff ') ||
        line.startsWith('index ')
      ) {
        return { kind: 'meta' as const, text: line };
      }
      if (line.startsWith('@@')) return { kind: 'hunk' as const, text: line };
      if (line.startsWith('+')) {
        return { kind: 'add' as const, text: line.slice(1) };
      }
      if (line.startsWith('-')) {
        return { kind: 'remove' as const, text: line.slice(1) };
      }
      return {
        kind: 'context' as const,
        text: line.startsWith(' ') ? line.slice(1) : line,
      };
    });
}

/** Counts for the summary line ("3 added, 1 removed"). */
export function diffStats(lines: readonly DiffLine[]): {
  added: number;
  removed: number;
} {
  return {
    added: lines.filter((line) => line.kind === 'add').length,
    removed: lines.filter((line) => line.kind === 'remove').length,
  };
}
