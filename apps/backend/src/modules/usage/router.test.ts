import { describe, expect, it } from 'vitest';

import { estimateCostUsd } from './router.js';

/**
 * Cost is only shown when the operator sets prices; everything else is tokens.
 * The arithmetic is tiny but the failure mode (an invented price) is not.
 */
describe('estimateCostUsd', () => {
  it('returns null when no price is configured', () => {
    expect(estimateCostUsd(1_000_000, 500_000, 0, 0)).toBeNull();
  });

  it('prices prompt and completion tokens per 1k', () => {
    // 100k prompt at $0.003/1k + 50k completion at $0.006/1k
    expect(estimateCostUsd(100_000, 50_000, 0.003, 0.006)).toBeCloseTo(
      0.3 + 0.3,
      6,
    );
  });

  it('works when only one side has a price', () => {
    expect(estimateCostUsd(100_000, 50_000, 0.01, 0)).toBeCloseTo(1, 6);
    expect(estimateCostUsd(100_000, 50_000, 0, 0.01)).toBeCloseTo(0.5, 6);
  });

  it('is zero for zero usage with a price set', () => {
    expect(estimateCostUsd(0, 0, 0.01, 0.02)).toBe(0);
  });
});
