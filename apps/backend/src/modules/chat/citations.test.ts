import { describe, expect, it } from 'vitest';

import { assignCitationNumbers, documentOrder } from './citations.js';

const source = (documentId: string, id = documentId) => ({ documentId, id });

describe('documentOrder', () => {
  it('lists documents in the order the conversation first cited them', () => {
    expect(
      documentOrder([
        { sources: [source('a'), source('b')] },
        { sources: [source('b'), source('c')] },
      ]),
    ).toEqual(['a', 'b', 'c']);
  });

  it('ignores messages without sources', () => {
    expect(documentOrder([{ sources: null }, { sources: [] }])).toEqual([]);
  });
});

describe('assignCitationNumbers', () => {
  it('numbers a first answer from 1 per document, not per passage', () => {
    const numbered = assignCitationNumbers(
      [source('a', 'a1'), source('a', 'a2'), source('b', 'b1')],
      [],
    );
    expect(numbered.map((item) => [item.id, item.citationNumber])).toEqual([
      ['a1', 1],
      ['a2', 1],
      ['b1', 2],
    ]);
  });

  it('keeps a document number stable across later answers', () => {
    const previous = [{ sources: [source('a'), source('b')] }];
    const numbered = assignCitationNumbers(
      [source('b'), source('c')],
      previous,
    );
    expect(
      numbered.map((item) => [item.documentId, item.citationNumber]),
    ).toEqual([
      ['b', 2],
      ['c', 3],
    ]);
  });

  it('numbers documents that only appear later after the existing ones', () => {
    const previous = [{ sources: [source('a')] }, { sources: [source('b')] }];
    const numbered = assignCitationNumbers([source('d')], previous);
    expect(numbered[0]?.citationNumber).toBe(3);
  });

  it('does not mutate the sources it was given', () => {
    const input = [source('a')];
    assignCitationNumbers(input, []);
    expect(input[0]).toEqual({ documentId: 'a', id: 'a' });
  });
});
