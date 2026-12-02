import { describe, expect, it } from 'vitest';

import { diffStats, parseDiff } from './diff';

const SAMPLE = `--- a/retrieval.ts
+++ b/retrieval.ts
@@ -1,3 +1,4 @@
 const fused = fuseRrf(vector, keyword);
-return fused.slice(0, k);
+const ordered = fused.sort(byScore);
+return ordered.slice(0, k);`;

describe('parseDiff', () => {
  it('classifies headers, hunks, additions, removals and context', () => {
    const lines = parseDiff(SAMPLE);
    expect(lines.map((line) => line.kind)).toEqual([
      'meta',
      'meta',
      'hunk',
      'context',
      'remove',
      'add',
      'add',
    ]);
    // Markers are stripped so the renderer can show a gutter instead.
    expect(lines[5]).toEqual({
      kind: 'add',
      text: 'const ordered = fused.sort(byScore);',
    });
  });

  it('treats a non-diff body as context lines rather than an error', () => {
    const lines = parseDiff('just code\nmore code');
    expect(lines.every((line) => line.kind === 'context')).toBe(true);
    expect(lines).toHaveLength(2);
  });

  it('ignores a trailing newline so the last line is not blank', () => {
    expect(parseDiff('+added\n')).toEqual([{ kind: 'add', text: 'added' }]);
  });
});

describe('diffStats', () => {
  it('counts additions and removals', () => {
    expect(diffStats(parseDiff(SAMPLE))).toEqual({ added: 2, removed: 1 });
  });

  it('reports zero for a plain block', () => {
    expect(diffStats(parseDiff('nothing here'))).toEqual({
      added: 0,
      removed: 0,
    });
  });
});
