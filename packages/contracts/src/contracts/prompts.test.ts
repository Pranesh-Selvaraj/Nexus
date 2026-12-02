import { describe, expect, it } from 'vitest';

import {
  fillPromptTemplate,
  parsePromptVariables,
  promptInputSchema,
  promptSlug,
} from './prompts.js';

describe('parsePromptVariables', () => {
  it('returns names in first-appearance order without duplicates', () => {
    expect(
      parsePromptVariables(
        'Explain {{topic}} for {{level}}, then quiz {{topic}}',
      ),
    ).toEqual(['topic', 'level']);
  });

  it('tolerates spacing inside the braces', () => {
    expect(parsePromptVariables('{{ topic }} and {{level}}')).toEqual([
      'topic',
      'level',
    ]);
  });

  it('ignores things that are not variables', () => {
    expect(parsePromptVariables('{{}} {{two words}} {{a-b}} {single}')).toEqual(
      [],
    );
  });

  it('has no variables for a plain prompt', () => {
    expect(parsePromptVariables('Summarise this in five bullets.')).toEqual([]);
  });
});

describe('fillPromptTemplate', () => {
  it('replaces every occurrence of a known variable', () => {
    expect(
      fillPromptTemplate('Explain {{topic}} — again, {{topic}}.', {
        topic: 'osmosis',
      }),
    ).toBe('Explain osmosis — again, osmosis.');
  });

  it('leaves an unfilled variable visible', () => {
    expect(
      fillPromptTemplate('Explain {{topic}} for {{level}}.', {
        topic: 'osmosis',
      }),
    ).toBe('Explain osmosis for {{level}}.');
  });

  it('treats a blank value as unfilled', () => {
    expect(fillPromptTemplate('Explain {{topic}}.', { topic: '   ' })).toBe(
      'Explain {{topic}}.',
    );
  });

  it('is a no-op when there are no variables', () => {
    expect(fillPromptTemplate('Quiz me.', {})).toBe('Quiz me.');
  });
});

describe('promptSlug', () => {
  it('makes a /command out of a name', () => {
    expect(promptSlug('Explain like I am 12')).toBe('explain-like-i-am-12');
    expect(promptSlug('  Quiz: hard terms! ')).toBe('quiz-hard-terms');
  });

  it('falls back when a name has nothing usable', () => {
    expect(promptSlug('!!!')).toBe('prompt');
  });
});

describe('promptInputSchema', () => {
  it('accepts a name and a body', () => {
    expect(
      promptInputSchema.parse({
        name: 'Quiz me',
        body: 'Ask {{n}} questions.',
      }),
    ).toMatchObject({ name: 'Quiz me', body: 'Ask {{n}} questions.' });
  });

  it('rejects an empty name or body', () => {
    expect(promptInputSchema.safeParse({ name: '  ', body: 'x' }).success).toBe(
      false,
    );
    expect(promptInputSchema.safeParse({ name: 'x', body: '  ' }).success).toBe(
      false,
    );
  });
});
