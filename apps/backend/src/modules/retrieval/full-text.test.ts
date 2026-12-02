import { describe, expect, it } from 'vitest';

import {
  assembleDocument,
  shouldSendWholeDocument,
  type FullTextChunk,
} from './full-text.js';

const chunk = (
  chunkIndex: number,
  content: string,
  page: number | null = null,
  headingPath: string[] = [],
): FullTextChunk => ({ chunkIndex, content, page, pageEnd: page, headingPath });

describe('assembleDocument', () => {
  it('joins chunks in reading order, not insertion order', () => {
    const document = assembleDocument([
      chunk(2, 'third'),
      chunk(0, 'first'),
      chunk(1, 'second'),
    ]);
    expect(document.text).toBe('first\n\nsecond\n\nthird');
    expect(document.chars).toBe(document.text.length);
  });

  it('reports the page span and the distinct headings', () => {
    const document = assembleDocument([
      chunk(0, 'a', 2, ['Chapter 1']),
      chunk(1, 'b', 5, ['Chapter 1', 'Methods']),
      chunk(2, 'c', 9, ['Chapter 2']),
    ]);
    expect(document.page).toBe(2);
    expect(document.pageEnd).toBe(9);
    expect(document.headingPath).toEqual([
      'Chapter 1',
      'Chapter 1 › Methods',
      'Chapter 2',
    ]);
  });

  it('ignores blank chunks and missing pages', () => {
    const document = assembleDocument([chunk(0, '  '), chunk(1, 'only')]);
    expect(document.text).toBe('only');
    expect(document.page).toBeNull();
  });

  it('is empty for a document with no chunks', () => {
    expect(assembleDocument([])).toEqual({
      text: '',
      chars: 0,
      page: null,
      pageEnd: null,
      headingPath: [],
    });
  });
});

describe('shouldSendWholeDocument', () => {
  it('sends a document that fits', () => {
    expect(shouldSendWholeDocument(1200, 5000)).toBe(true);
    expect(shouldSendWholeDocument(5000, 5000)).toBe(true);
  });

  it('does not send one that does not', () => {
    expect(shouldSendWholeDocument(5001, 5000)).toBe(false);
  });

  it('is disabled by a zero cutoff', () => {
    expect(shouldSendWholeDocument(10, 0)).toBe(false);
  });

  it('refuses an empty document', () => {
    expect(shouldSendWholeDocument(0, 5000)).toBe(false);
  });
});
