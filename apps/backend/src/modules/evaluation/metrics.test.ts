import { describe, expect, it } from 'vitest';

import {
  firstRelevantRank,
  hitsWithin,
  ndcgAtK,
  scoreQuestion,
  summarise,
} from './metrics.js';

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

describe('firstRelevantRank', () => {
  it('is 1-based and reports 0 when nothing matches', () => {
    expect(firstRelevantRank([A], [B, A, C])).toBe(2);
    expect(firstRelevantRank([A], [B, C])).toBe(0);
  });

  it('ignores duplicates after the first hit', () => {
    expect(firstRelevantRank([A], [B, A, A])).toBe(2);
  });

  it('is 0 for an empty expectation', () => {
    expect(firstRelevantRank([], [A])).toBe(0);
  });
});

describe('hitsWithin', () => {
  it('only counts what is inside the cut', () => {
    expect(hitsWithin([A, B], [C, A, B], 2)).toEqual([
      { documentId: A, rank: 2 },
    ]);
    expect(hitsWithin([A, B], [C, A, B], 3)).toEqual([
      { documentId: A, rank: 2 },
      { documentId: B, rank: 3 },
    ]);
  });

  it('deduplicates repeated documents', () => {
    expect(hitsWithin([A], [A, A], 2)).toEqual([{ documentId: A, rank: 1 }]);
  });
});

describe('ndcgAtK', () => {
  it('is 1 when every expected document comes first', () => {
    expect(ndcgAtK([A, B], [A, B, C], 2)).toBeCloseTo(1);
  });

  it('is 0 when nothing expected was retrieved', () => {
    expect(ndcgAtK([A], [B, C], 2)).toBe(0);
  });

  it('penalises a relevant document ranked lower', () => {
    const top = ndcgAtK([A], [A, B], 2);
    const low = ndcgAtK([A], [B, A], 2);
    expect(top).toBeCloseTo(1);
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(top);
  });

  it('is 0 when there is nothing to find', () => {
    expect(ndcgAtK([], [A], 5)).toBe(0);
  });
});

describe('scoreQuestion', () => {
  it('reports hits, misses and the three metrics together', () => {
    const score = scoreQuestion([A, B], [C, A], 2);
    expect(score.recall).toBe(1);
    expect(score.reciprocalRank).toBe(0.5);
    expect(score.hits).toEqual([{ documentId: A, rank: 2 }]);
    expect(score.misses).toEqual([B]);
    expect(score.ndcg).toBeGreaterThan(0);
  });

  it('scores a total miss as zero across the board', () => {
    const score = scoreQuestion([A], [B, C], 5);
    expect(score).toMatchObject({
      recall: 0,
      reciprocalRank: 0,
      ndcg: 0,
      hits: [],
      misses: [A],
    });
  });
});

describe('summarise', () => {
  it('averages each metric', () => {
    const summary = summarise([
      scoreQuestion([A], [A], 5),
      scoreQuestion([A], [B], 5),
    ]);
    expect(summary).toMatchObject({ questions: 2, recall: 0.5, mrr: 0.5 });
    expect(summary.ndcg).toBeCloseTo(0.5);
  });

  it('is all zeros with no questions', () => {
    expect(summarise([])).toEqual({
      questions: 0,
      recall: 0,
      mrr: 0,
      ndcg: 0,
    });
  });
});
