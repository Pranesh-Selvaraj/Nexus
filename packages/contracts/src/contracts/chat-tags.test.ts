import { describe, expect, it } from 'vitest';

import {
  MAX_TAGS_PER_CONVERSATION,
  MAX_TAG_LENGTH,
  normalizeTags,
} from './chat.js';

describe('normalizeTags', () => {
  it('trims, collapses whitespace and drops empties', () => {
    expect(normalizeTags(['  exam 1 ', '   ', 'chapter\t4'])).toEqual([
      'exam 1',
      'chapter 4',
    ]);
  });

  it('deduplicates case-insensitively, keeping the first spelling', () => {
    expect(normalizeTags(['Biology', 'biology', 'BIOLOGY'])).toEqual([
      'Biology',
    ]);
  });

  it('caps the number of tags', () => {
    const tags = normalizeTags(
      Array.from({ length: MAX_TAGS_PER_CONVERSATION + 5 }, (_, i) => `t${i}`),
    );
    expect(tags).toHaveLength(MAX_TAGS_PER_CONVERSATION);
  });

  it('caps the length of one tag', () => {
    const [tag] = normalizeTags(['x'.repeat(MAX_TAG_LENGTH + 20)]);
    expect(tag).toHaveLength(MAX_TAG_LENGTH);
  });

  it('returns an empty list for no input', () => {
    expect(normalizeTags([])).toEqual([]);
  });
});
