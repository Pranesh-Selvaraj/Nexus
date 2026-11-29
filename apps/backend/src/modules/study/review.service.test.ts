import { describe, expect, it } from 'vitest';

import { toCardDTO } from './review.service.js';

/**
 * Per-member scheduling (issue #104, ADR 0008): the same shared card must
 * project the caller's own state, and a member who has never reviewed it must
 * see a new card that is due immediately.
 */
const card = {
  id: '00000000-0000-0000-0000-000000000001',
  deckId: '00000000-0000-0000-0000-000000000002',
  kind: 'qa',
  front: 'Question',
  back: 'Answer',
  sourceChunkId: null,
  sourceMessageId: null,
  suspended: false,
  createdAt: new Date('2029-01-01T00:00:00Z'),
};

const state = {
  userId: '00000000-0000-0000-0000-000000000003',
  cardId: card.id,
  dueAt: new Date('2030-02-02T00:00:00Z'),
  stability: 12.5,
  difficulty: 4.2,
  elapsedDays: 3,
  scheduledDays: 12,
  learningSteps: 2,
  reps: 7,
  lapses: 1,
  state: 2,
  lastReviewAt: new Date('2030-01-20T00:00:00Z'),
  updatedAt: new Date('2030-01-20T00:00:00Z'),
};

describe('toCardDTO', () => {
  it('projects the caller state onto the shared card', () => {
    const dto = toCardDTO(card, state);

    expect(dto).toMatchObject({
      id: card.id,
      deckId: card.deckId,
      front: 'Question',
      back: 'Answer',
      dueAt: '2030-02-02T00:00:00.000Z',
      state: 2,
      reps: 7,
      lapses: 1,
      suspended: false,
    });
  });

  it('treats a missing state row as a new card due now', () => {
    const dto = toCardDTO(card, null);

    expect(dto.state).toBe(0);
    expect(dto.reps).toBe(0);
    expect(dto.lapses).toBe(0);
    expect(Date.parse(dto.dueAt)).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it('keeps suspension a shared editorial flag', () => {
    const dto = toCardDTO({ ...card, suspended: true }, state);
    expect(dto.suspended).toBe(true);
  });
});
