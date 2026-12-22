import { TRPCError } from '@trpc/server';
import { and, eq, sql } from 'drizzle-orm';

import type { UsageBudgets } from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { dailyActionUsage } from '../../platform/db/schema/index.js';
import { ApiError } from '../../platform/errors.js';
import { getSettingNumber } from '../settings/settings.service.js';

/**
 * Per-account daily action budgets (phase 15c).
 *
 * Counters are keyed by UTC day and action kind. The limit is an instance
 * setting; 0 turns the ceiling off while the counter still records usage.
 * The increment is a single atomic upsert so concurrent requests cannot
 * squeeze past the cap.
 */
export const BUDGET_KINDS = {
  modelCall: 'model_call',
  researchProposal: 'research_proposal',
} as const;
export type BudgetKind = (typeof BUDGET_KINDS)[keyof typeof BUDGET_KINDS];

export const BUDGET_DEFAULTS = {
  modelCallsPerDay: 2000,
  researchProposalsPerDay: 100,
} as const;

export function utcDayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function budgetMessage(kind: BudgetKind, limit: number): string {
  if (kind === BUDGET_KINDS.researchProposal) {
    return `Daily research budget reached (${limit} proposals). Raise it in Settings → Usage & cost or try again tomorrow.`;
  }
  return `Daily model-call budget reached (${limit} calls). Raise it in Settings → Usage & cost or try again tomorrow.`;
}

async function readLimit(
  key: 'usage.modelCallsPerDay' | 'usage.researchProposalsPerDay',
): Promise<number> {
  const value = await getSettingNumber(key);
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

export async function getBudgetLimits(): Promise<{
  modelCalls: number;
  researchProposals: number;
}> {
  const [modelCalls, researchProposals] = await Promise.all([
    readLimit('usage.modelCallsPerDay'),
    readLimit('usage.researchProposalsPerDay'),
  ]);
  return { modelCalls, researchProposals };
}

async function readUsed(
  userId: string,
  kind: BudgetKind,
  day: string,
): Promise<number> {
  const [row] = await db
    .select({ count: dailyActionUsage.count })
    .from(dailyActionUsage)
    .where(
      and(
        eq(dailyActionUsage.userId, userId),
        eq(dailyActionUsage.kind, kind),
        eq(dailyActionUsage.day, day),
      ),
    )
    .limit(1);
  return Number(row?.count ?? 0);
}

export async function consumeDailyBudget(params: {
  userId: string;
  kind: BudgetKind;
  limit: number;
  amount?: number;
  now?: Date;
}): Promise<{ used: number; limit: number }> {
  const amount = Math.max(1, Math.floor(params.amount ?? 1));
  if (params.limit <= 0) {
    const used = await readUsed(
      params.userId,
      params.kind,
      utcDayKey(params.now),
    );
    return { used, limit: 0 };
  }
  if (amount > params.limit) {
    throw new ApiError(budgetMessage(params.kind, params.limit), 429);
  }
  const day = utcDayKey(params.now);
  const result = await db.execute(sql`
    INSERT INTO daily_action_usage (user_id, kind, day, count, updated_at)
    VALUES (${params.userId}, ${params.kind}, ${day}, ${amount}, now())
    ON CONFLICT (user_id, kind, day)
    DO UPDATE SET
      count = daily_action_usage.count + ${amount},
      updated_at = now()
    WHERE daily_action_usage.count + ${amount} <= ${params.limit}
    RETURNING count
  `);
  const rows = (
    result as unknown as { rows: Array<{ count: number | string }> }
  ).rows;
  const row = rows[0];
  if (!row) {
    throw new ApiError(budgetMessage(params.kind, params.limit), 429);
  }
  return { used: Number(row.count), limit: params.limit };
}

/** Consume one (or more) model-call units; throws ApiError 429 when over. */
export async function consumeModelBudget(
  userId: string,
  calls = 1,
  now: Date = new Date(),
): Promise<{ used: number; limit: number }> {
  const limit = await readLimit('usage.modelCallsPerDay');
  return consumeDailyBudget({
    userId,
    kind: BUDGET_KINDS.modelCall,
    limit,
    amount: calls,
    now,
  });
}

/** Consume one research proposal action; throws ApiError 429 when over. */
export async function consumeResearchBudget(
  userId: string,
  now: Date = new Date(),
): Promise<{ used: number; limit: number }> {
  const limit = await readLimit('usage.researchProposalsPerDay');
  return consumeDailyBudget({
    userId,
    kind: BUDGET_KINDS.researchProposal,
    limit,
    now,
  });
}

/** tRPC-flavoured wrapper: maps the ApiError to a TRPCError with the right code. */
export async function consumeModelBudgetTrpc(
  userId: string,
  calls = 1,
): Promise<{ used: number; limit: number }> {
  try {
    return await consumeModelBudget(userId, calls);
  } catch (error) {
    if (error instanceof ApiError) {
      throw new TRPCError({
        code:
          error.status === 429
            ? 'TOO_MANY_REQUESTS'
            : error.status === 400
              ? 'BAD_REQUEST'
              : 'INTERNAL_SERVER_ERROR',
        message: error.message,
      });
    }
    throw error;
  }
}

/**
 * Optional model work (follow-ups, short-answer grading): consume a call when
 * budget remains, otherwise return false without making the provider call.
 */
export async function tryConsumeModelBudget(
  userId: string,
  calls = 1,
): Promise<boolean> {
  try {
    await consumeModelBudget(userId, calls);
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) return false;
    throw error;
  }
}

export async function getBudgetStatus(
  userId: string,
  now: Date = new Date(),
): Promise<UsageBudgets> {
  const day = utcDayKey(now);
  const [limits, modelUsed, researchUsed] = await Promise.all([
    getBudgetLimits(),
    readUsed(userId, BUDGET_KINDS.modelCall, day),
    readUsed(userId, BUDGET_KINDS.researchProposal, day),
  ]);
  return {
    day,
    modelCalls: { used: modelUsed, limit: limits.modelCalls },
    researchProposals: { used: researchUsed, limit: limits.researchProposals },
  };
}
