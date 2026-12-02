import { describe, expect, it } from 'vitest';

import {
  normalizeModels,
  playgroundCompareInputSchema,
  PLAYGROUND_MAX_MODELS,
} from './playground.js';

describe('normalizeModels', () => {
  it('trims, drops blanks and de-duplicates in request order', () => {
    expect(normalizeModels([' gpt-4o ', '', 'gpt-4o', 'kimi-k3'])).toEqual([
      'gpt-4o',
      'kimi-k3',
    ]);
  });

  it('caps the number of models', () => {
    const models = normalizeModels(
      Array.from({ length: PLAYGROUND_MAX_MODELS + 3 }, (_, i) => `m${i}`),
    );
    expect(models).toHaveLength(PLAYGROUND_MAX_MODELS);
  });
});

describe('playgroundCompareInputSchema', () => {
  it('needs at least two models and at least one turn', () => {
    expect(
      playgroundCompareInputSchema.safeParse({
        models: ['a'],
        messages: [{ role: 'user', content: 'x' }],
      }).success,
    ).toBe(false);
    expect(
      playgroundCompareInputSchema.safeParse({
        models: ['a', 'b'],
        messages: [],
      }).success,
    ).toBe(false);
    expect(
      playgroundCompareInputSchema.safeParse({
        models: ['a', 'b'],
        messages: [{ role: 'user', content: 'x' }],
      }).success,
    ).toBe(true);
  });

  it('rejects more than the cap', () => {
    expect(
      playgroundCompareInputSchema.safeParse({
        models: ['a', 'b', 'c', 'd', 'e'],
        messages: [{ role: 'user', content: 'x' }],
      }).success,
    ).toBe(false);
  });
});
