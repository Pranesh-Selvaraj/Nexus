import { describe, expect, it } from 'vitest';

import {
  buildPlan,
  fitSession,
  WEIGHTS,
  type PlannerTopic,
} from './planner.js';

const NOW = new Date('2026-12-22T10:00:00.000Z');

function topic(overrides: Partial<PlannerTopic> = {}): PlannerTopic {
  return {
    workspaceId: '00000000-0000-0000-0000-000000000001',
    workspaceName: 'Cell biology',
    goal: null,
    dueCount: 0,
    checkableWeakSpots: 0,
    recentLapses: 0,
    lastFeedback: null,
    ...overrides,
  };
}

describe('fitSession', () => {
  it('fits weak-spot questions and due cards into the chosen minutes', () => {
    const load = fitSession(
      { dueCount: 100, checkableWeakSpots: 10, lastFeedback: null },
      15,
      NOW,
    );

    // 40% of 15 minutes for weak spots (5 min = 5 questions; the cap is 5),
    // then the remaining 10 minutes for cards (20 cards).
    expect(load).toMatchObject({ questions: 5, cards: 20, minutes: 15 });
  });

  it('keeps a five-minute session small', () => {
    const load = fitSession(
      { dueCount: 100, checkableWeakSpots: 10, lastFeedback: null },
      5,
      NOW,
    );

    // 2 of the 5 minutes for weak spots, 3 minutes for cards.
    expect(load).toMatchObject({ questions: 2, cards: 6, minutes: 5 });
  });

  it('uses the spare time for more weak spots when few cards are due', () => {
    const load = fitSession(
      { dueCount: 2, checkableWeakSpots: 4, lastFeedback: null },
      15,
      NOW,
    );

    expect(load.cards).toBe(2);
    expect(load.questions).toBe(4);
    expect(load.minutes).toBe(5);
  });

  it('only uses weak spots when no cards are due', () => {
    const load = fitSession(
      { dueCount: 0, checkableWeakSpots: 10, lastFeedback: null },
      5,
      NOW,
    );

    expect(load).toMatchObject({ cards: 0, questions: 5, minutes: 5 });
  });

  it('shortens the next session after "too hard" and lengthens it after "too easy"', () => {
    const hard = fitSession(
      {
        dueCount: 100,
        checkableWeakSpots: 10,
        lastFeedback: { feeling: 'too_hard', createdAt: NOW },
      },
      15,
      NOW,
    );
    const easy = fitSession(
      {
        dueCount: 100,
        checkableWeakSpots: 10,
        lastFeedback: { feeling: 'too_easy', createdAt: NOW },
      },
      15,
      NOW,
    );

    expect(hard.cards + hard.questions).toBeLessThan(25);
    expect(hard.feedbackNote).toMatch(/shorter/);
    expect(easy.cards + easy.questions).toBeGreaterThan(25);
    expect(easy.feedbackNote).toMatch(/longer/);
  });

  it('ignores feedback older than the feedback window', () => {
    const stale = new Date(NOW.getTime() - 30 * 24 * 60 * 60 * 1000);
    const load = fitSession(
      {
        dueCount: 100,
        checkableWeakSpots: 10,
        lastFeedback: { feeling: 'too_hard', createdAt: stale },
      },
      15,
      NOW,
    );

    expect(load).toMatchObject({ cards: 20, questions: 5, minutes: 15 });
    expect(load.feedbackNote).toBeNull();
  });
});

describe('buildPlan', () => {
  it('puts a topic with weak spots ahead of a due-cards-only topic', () => {
    const items = buildPlan({
      sessionMinutes: 15,
      now: NOW,
      topics: [
        topic({
          workspaceId: '00000000-0000-0000-0000-000000000002',
          workspaceName: 'Art history',
          dueCount: 20,
        }),
        topic({
          workspaceId: '00000000-0000-0000-0000-000000000003',
          workspaceName: 'Cell biology',
          dueCount: 8,
          checkableWeakSpots: 2,
        }),
      ],
    });

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      workspaceName: 'Cell biology',
      questions: 2,
      cards: 8,
    });
    expect(items[0]!.score).toBe(2 * WEIGHTS.weakSpot + 8 * WEIGHTS.dueCard);
  });

  it('explains the score with the factors it actually used', () => {
    const [item] = buildPlan({
      sessionMinutes: 15,
      now: NOW,
      topics: [
        topic({
          goal: 'Pass the physiology exam in January',
          dueCount: 10,
          checkableWeakSpots: 1,
          recentLapses: 5,
        }),
      ],
    });

    expect(item!.factors.map((factor) => factor.key)).toEqual([
      'weak_spots',
      'due_cards',
      'recent_lapses',
      'goal',
    ]);
    expect(item!.score).toBe(
      item!.factors.reduce((sum, factor) => sum + factor.points, 0),
    );
    expect(item!.factors.find((factor) => factor.key === 'goal')?.points).toBe(
      WEIGHTS.goal,
    );
    // Lapses are capped so an old bad week cannot drown out current work.
    expect(
      item!.factors.find((factor) => factor.key === 'recent_lapses')?.points,
    ).toBe(WEIGHTS.recentLapse * WEIGHTS.maxLapseSignals);
    expect(item!.reason).toMatch(/keep missing 1 question/);
    expect(item!.reason).toMatch(/10 cards are due now/);
  });

  it('never invents a plan from a goal alone', () => {
    const items = buildPlan({
      sessionMinutes: 15,
      now: NOW,
      topics: [topic({ goal: 'Learn everything about cells' })],
    });

    expect(items).toEqual([]);
  });

  it('returns at most two items and breaks ties deterministically', () => {
    const items = buildPlan({
      sessionMinutes: 10,
      now: NOW,
      topics: [
        topic({
          workspaceId: '00000000-0000-0000-0000-00000000000b',
          workspaceName: 'Beta',
          dueCount: 5,
        }),
        topic({
          workspaceId: '00000000-0000-0000-0000-00000000000a',
          workspaceName: 'Alpha',
          dueCount: 5,
        }),
        topic({
          workspaceId: '00000000-0000-0000-0000-00000000000c',
          workspaceName: 'Gamma',
          dueCount: 5,
        }),
      ],
    });

    expect(items.map((item) => item.workspaceName)).toEqual(['Alpha', 'Beta']);
  });

  it('mentions a shorter plan when recent feedback was "too hard"', () => {
    const [item] = buildPlan({
      sessionMinutes: 15,
      now: NOW,
      topics: [
        topic({
          dueCount: 30,
          checkableWeakSpots: 3,
          lastFeedback: { feeling: 'too_hard', createdAt: NOW },
        }),
      ],
    });

    expect(item!.reason).toMatch(/Last session felt hard/);
  });
});
