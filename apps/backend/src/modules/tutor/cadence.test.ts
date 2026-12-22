import { describe, expect, it } from 'vitest';

import type { TutorPlanItem, TutorProactiveSettings } from '@nexus/contracts';

import {
  clockMinutesInTimeZone,
  countNextDayReturns,
  evaluateProactive,
  formatProactivePrompt,
  isWithinQuietHours,
  isValidTimeZone,
  localDateKey,
  proactiveGateReason,
} from './cadence.js';

const settings: TutorProactiveSettings = {
  enabled: true,
  dailyCap: 1,
  quietStartMinute: 22 * 60,
  quietEndMinute: 8 * 60,
  timezone: 'UTC',
};

const item: TutorPlanItem = {
  workspaceId: '11111111-1111-4111-8111-111111111111',
  workspaceName: 'Cell biology',
  goal: 'Pass the exam',
  minutes: 15,
  cards: 10,
  questions: 2,
  score: 60,
  reason: 'You keep missing 2 questions here, and 10 cards are due now.',
  factors: [],
};

describe('timezone helpers', () => {
  it('validates timezones', () => {
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
  });

  it('reads local clock minutes and calendar dates', () => {
    const instant = new Date('2026-12-22T23:30:00Z');
    expect(clockMinutesInTimeZone(instant, 'UTC')).toBe(23 * 60 + 30);
    // Europe/London is UTC in December.
    expect(localDateKey(instant, 'UTC')).toBe('2026-12-22');
    // Tokyo is already the next morning.
    expect(localDateKey(instant, 'Asia/Tokyo')).toBe('2026-12-23');
    expect(clockMinutesInTimeZone(instant, 'Asia/Tokyo')).toBe(8 * 60 + 30);
  });
});

describe('quiet hours', () => {
  it('respects a window that wraps midnight', () => {
    const at = (iso: string) =>
      isWithinQuietHours({
        now: new Date(iso),
        quietStartMinute: settings.quietStartMinute,
        quietEndMinute: settings.quietEndMinute,
        timeZone: 'UTC',
      });
    expect(at('2026-12-22T23:00:00Z')).toBe(true);
    expect(at('2026-12-23T03:00:00Z')).toBe(true);
    expect(at('2026-12-23T07:59:00Z')).toBe(true);
    expect(at('2026-12-23T08:00:00Z')).toBe(false);
    expect(at('2026-12-23T14:00:00Z')).toBe(false);
    expect(at('2026-12-22T21:59:00Z')).toBe(false);
  });

  it('handles daytime windows and treats equal bounds as off', () => {
    expect(
      isWithinQuietHours({
        now: new Date('2026-12-22T13:00:00Z'),
        quietStartMinute: 12 * 60,
        quietEndMinute: 14 * 60,
        timeZone: 'UTC',
      }),
    ).toBe(true);
    expect(
      isWithinQuietHours({
        now: new Date('2026-12-22T13:00:00Z'),
        quietStartMinute: 12 * 60,
        quietEndMinute: 12 * 60,
        timeZone: 'UTC',
      }),
    ).toBe(false);
  });
});

describe('proactive gate', () => {
  const now = new Date('2026-12-22T12:00:00Z');

  it('skips when disabled or during quiet hours', () => {
    expect(
      proactiveGateReason({
        now,
        settings: { ...settings, enabled: false },
        recentPrompts: [],
      }),
    ).toBe('disabled');
    expect(
      proactiveGateReason({
        now: new Date('2026-12-22T23:30:00Z'),
        settings,
        recentPrompts: [],
      }),
    ).toBe('quiet_hours');
  });

  it('enforces the daily cap in the learner timezone', () => {
    const boundaryNow = new Date('2026-12-22T08:30:00Z');
    const recent = new Date('2026-12-22T07:00:00Z');
    const openSettings = {
      ...settings,
      dailyCap: 1,
      quietStartMinute: 0,
      quietEndMinute: 0,
    };
    // Both instants are 22 Dec UTC, so today's cap is already used.
    expect(
      proactiveGateReason({
        now: boundaryNow,
        settings: { ...openSettings, timezone: 'UTC' },
        recentPrompts: [{ createdAt: recent }],
      }),
    ).toBe('daily_cap');
    // In Los Angeles the prompt was 21 Dec 23:00 and now is 22 Dec 00:30, so
    // today's cap is free; the 90-minute gap triggers the cooldown instead.
    expect(
      proactiveGateReason({
        now: boundaryNow,
        settings: { ...openSettings, timezone: 'America/Los_Angeles' },
        recentPrompts: [{ createdAt: recent }],
      }),
    ).toBe('cooldown');
  });

  it('enforces a minimum gap even when more prompts fit today', () => {
    const recent = new Date(now.getTime() - 30 * 60 * 1000);
    expect(
      proactiveGateReason({
        now,
        settings: { ...settings, dailyCap: 3 },
        recentPrompts: [{ createdAt: recent }],
      }),
    ).toBe('cooldown');
    expect(
      proactiveGateReason({
        now,
        settings: { ...settings, dailyCap: 3 },
        recentPrompts: [
          { createdAt: new Date(now.getTime() - 3 * 60 * 60 * 1000) },
        ],
      }),
    ).toBeNull();
  });
});

describe('evaluateProactive', () => {
  const now = new Date('2026-12-22T12:00:00Z');

  it('sends the primary plan item when allowed', () => {
    const decision = evaluateProactive({
      now,
      settings,
      recentPrompts: [],
      plan: { items: [item], pausedUntil: null },
    });
    expect(decision).toEqual({ kind: 'send', item });
  });

  it('reports snoozed when work is postponed and no plan is left', () => {
    expect(
      evaluateProactive({
        now,
        settings,
        recentPrompts: [],
        plan: {
          items: [],
          pausedUntil: '2026-12-22T14:00:00.000Z',
        },
      }),
    ).toEqual({ kind: 'skip', reason: 'snoozed' });
    expect(
      evaluateProactive({
        now,
        settings,
        recentPrompts: [],
        plan: { items: [], pausedUntil: null },
      }),
    ).toEqual({ kind: 'skip', reason: 'no_plan' });
  });
});

describe('prompt formatting and outcomes', () => {
  it('formats a non-blocking bell prompt and topic link', () => {
    const prompt = formatProactivePrompt(item);
    expect(prompt.title).toBe('Ready when you are: Cell biology');
    expect(prompt.body).toContain('2 weak-spot questions + 10 due cards');
    expect(prompt.body).toContain('Nothing starts until you press Start');
    expect(prompt.href).toBe(`/topics/${item.workspaceId}/practice`);
  });

  it('counts next-day returns in the learner timezone', () => {
    const promptTimes = [
      new Date('2026-12-20T10:00:00Z'),
      new Date('2026-12-21T10:00:00Z'),
    ];
    const activityTimes = [
      new Date('2026-12-21T09:00:00Z'),
      new Date('2026-12-21T12:00:00Z'),
      // Same day as the second prompt, not the next day.
      new Date('2026-12-21T18:00:00Z'),
    ];
    expect(
      countNextDayReturns({
        promptTimes,
        activityTimes,
        timeZone: 'UTC',
      }),
    ).toBe(1);
  });
});
