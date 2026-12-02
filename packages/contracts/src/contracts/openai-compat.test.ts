import { describe, expect, it } from 'vitest';

import { resolveTopicFromRequest, splitChatRequest } from './openai-compat.js';

const TOPIC = '0b5f2f7e-1f1c-4d3a-9a86-2f0b1b9c8d11';

describe('resolveTopicFromRequest', () => {
  it('prefers the explicit header', () => {
    expect(resolveTopicFromRequest('gpt-4o', TOPIC)).toEqual({
      topicId: TOPIC,
      model: 'gpt-4o',
    });
  });

  it('accepts topic:<id> as the model name', () => {
    expect(resolveTopicFromRequest(`topic:${TOPIC}`, undefined)).toEqual({
      topicId: TOPIC,
      model: undefined,
    });
  });

  it('keeps an ordinary model name and reports no topic', () => {
    expect(resolveTopicFromRequest('gpt-4o-mini', undefined)).toEqual({
      topicId: null,
      model: 'gpt-4o-mini',
    });
    expect(resolveTopicFromRequest(undefined, '  ')).toEqual({
      topicId: null,
      model: undefined,
    });
  });
});

describe('splitChatRequest', () => {
  it('separates the system prompt, the question and the history', () => {
    const split = splitChatRequest([
      { role: 'system', content: '  Be brief.  ' },
      { role: 'user', content: 'First question' },
      { role: 'assistant', content: 'First answer' },
      { role: 'user', content: 'Second question' },
    ]);
    expect(split.systemPrompt).toBe('Be brief.');
    expect(split.question).toBe('Second question');
    expect(split.history).toEqual([
      { role: 'user', content: 'First question' },
      { role: 'assistant', content: 'First answer' },
    ]);
  });

  it('joins several system messages and drops blank ones', () => {
    const split = splitChatRequest([
      { role: 'system', content: 'One.' },
      { role: 'system', content: '   ' },
      { role: 'system', content: 'Two.' },
      { role: 'user', content: 'Q' },
    ]);
    expect(split.systemPrompt).toBe('One.\n\nTwo.');
  });

  it('reports an empty question when there is no user turn', () => {
    const split = splitChatRequest([{ role: 'assistant', content: 'hi' }]);
    expect(split.question).toBe('');
    expect(split.systemPrompt).toBeUndefined();
  });
});
