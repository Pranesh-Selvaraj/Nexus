import { describe, expect, it } from 'vitest';

import {
  dequeue,
  enqueue,
  MAX_QUEUED_QUESTIONS,
  queueLabel,
  removeQueued,
  type QueuedQuestion,
} from './queue';

const q = (id: string, text = `question ${id}`): QueuedQuestion => ({
  id,
  text,
});

describe('enqueue', () => {
  it('keeps a question and trims it', () => {
    const result = enqueue([], '  what about chapter 4?  ', 'a');
    expect(result.accepted).toBe(true);
    expect(result.queue).toEqual([{ id: 'a', text: 'what about chapter 4?' }]);
  });

  it('ignores empty text', () => {
    expect(enqueue([], '   ', 'a')).toEqual({ queue: [], accepted: false });
  });

  it('refuses past the limit and leaves the queue untouched', () => {
    let queue: QueuedQuestion[] = [];
    for (let index = 0; index < MAX_QUEUED_QUESTIONS; index += 1) {
      queue = enqueue(queue, `q${index}`, `id${index}`).queue;
    }
    const result = enqueue(queue, 'one too many', 'extra');
    expect(result.accepted).toBe(false);
    expect(result.queue).toHaveLength(MAX_QUEUED_QUESTIONS);
  });
});

describe('dequeue', () => {
  it('returns the first question and the rest in order', () => {
    expect(dequeue([q('a'), q('b'), q('c')])).toEqual({
      next: q('a'),
      rest: [q('b'), q('c')],
    });
  });

  it('returns null for an empty queue', () => {
    expect(dequeue([])).toEqual({ next: null, rest: [] });
  });
});

describe('removeQueued', () => {
  it('drops one question by id', () => {
    expect(removeQueued([q('a'), q('b')], 'a')).toEqual([q('b')]);
  });

  it('is a no-op for an unknown id', () => {
    expect(removeQueued([q('a')], 'zzz')).toEqual([q('a')]);
  });
});

describe('queueLabel', () => {
  it('counts the waiting questions', () => {
    expect(queueLabel(0)).toBe('');
    expect(queueLabel(1)).toBe('Queued (1)');
    expect(queueLabel(3)).toBe('Queued (3)');
  });
});
