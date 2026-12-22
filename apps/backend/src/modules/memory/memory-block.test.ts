import { describe, expect, it } from 'vitest';

import { buildMemoryBlock } from './service.js';

describe('buildMemoryBlock', () => {
  it('is empty when there are no memories or only blank ones', () => {
    expect(buildMemoryBlock([])).toBe('');
    expect(buildMemoryBlock(['   ', '\n'])).toBe('');
  });

  it('lists memories newest first as bullets under an instruction line', () => {
    const block = buildMemoryBlock([
      'Preparing for the Goethe B1 exam.',
      'Prefer worked examples.',
    ]);
    expect(block).toContain('Things the learner asked you to remember');
    expect(block).toContain('- Preparing for the Goethe B1 exam.');
    expect(block).toContain('- Prefer worked examples.');
  });

  it('caps the list at 20 entries and stops before the 2000-char budget', () => {
    const many = Array.from(
      { length: 25 },
      (_, index) => `Memory ${index + 1}.`,
    );
    const capped = buildMemoryBlock(many);
    expect(capped).toContain('- Memory 20.');
    expect(capped).not.toContain('- Memory 21.');

    const long = ['x'.repeat(1500), 'y'.repeat(1500)];
    const budgeted = buildMemoryBlock(long);
    expect(budgeted).toContain(`- ${'x'.repeat(1500)}`);
    expect(budgeted).not.toContain('y'.repeat(10));
  });
});
