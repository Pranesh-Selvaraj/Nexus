import { describe, expect, it } from 'vitest';

import { splitRecursive } from './splitter.js';

/**
 * The splitter replaced LangChain's `RecursiveCharacterTextSplitter` (issue
 * #128). These tests pin the contract the ingestion pipeline relies on: chunks
 * are at most `chunkSize` unless a single run cannot be broken, overlap is
 * bounded, and no text is dropped.
 */
const sentence = (index: number) =>
  `Sentence ${index} explains how fused hybrid ranking keeps both recalls.`;

const paragraph = (count: number) =>
  Array.from({ length: count }, (_unused, index) => sentence(index)).join(' ');

describe('splitRecursive', () => {
  it('never exceeds the chunk size on ordinary prose', () => {
    const chunks = splitRecursive(paragraph(60), {
      chunkSize: 240,
      chunkOverlap: 40,
    });
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(240);
  });

  it('overlaps consecutive chunks by at most the configured overlap', () => {
    const chunks = splitRecursive(paragraph(40), {
      chunkSize: 200,
      chunkOverlap: 50,
    });
    for (let index = 1; index < chunks.length; index += 1) {
      const previous = chunks[index - 1]!;
      const current = chunks[index]!;
      // Longest suffix of `previous` that is a prefix of `current`.
      let shared = 0;
      for (
        let size = Math.min(previous.length, current.length);
        size > 0;
        size -= 1
      ) {
        if (previous.endsWith(current.slice(0, size))) {
          shared = size;
          break;
        }
      }
      expect(shared).toBeLessThanOrEqual(50);
    }
  });

  it('keeps every sentence across the chunk boundary', () => {
    const text = paragraph(30);
    const chunks = splitRecursive(text, { chunkSize: 300, chunkOverlap: 0 });
    const rejoined = chunks.join(' ').replace(/\s+/g, ' ');
    for (let index = 0; index < 30; index += 1) {
      expect(rejoined).toContain(`Sentence ${index} `);
    }
  });

  it('splits a run with no separators instead of returning it whole', () => {
    const blob = 'x'.repeat(1000);
    const chunks = splitRecursive(blob, { chunkSize: 100, chunkOverlap: 10 });
    expect(chunks.length).toBeGreaterThanOrEqual(10);
    // No space to break at, so a hard cut is the only honest answer.
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(100);
  });

  it('prefers paragraph boundaries when they fit', () => {
    const text = `${'a'.repeat(60)}\n\n${'b'.repeat(60)}`;
    const chunks = splitRecursive(text, { chunkSize: 80, chunkOverlap: 0 });
    expect(chunks[0]?.startsWith('a')).toBe(true);
    expect(chunks[chunks.length - 1]?.includes('b')).toBe(true);
  });

  it('returns nothing for empty input and one chunk for short text', () => {
    expect(splitRecursive('', { chunkSize: 100, chunkOverlap: 10 })).toEqual(
      [],
    );
    expect(
      splitRecursive('short', { chunkSize: 100, chunkOverlap: 10 }),
    ).toEqual(['short']);
  });

  it('clamps an overlap that would never advance', () => {
    const chunks = splitRecursive(paragraph(40), {
      chunkSize: 100,
      chunkOverlap: 500,
    });
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(100);
  });
});
