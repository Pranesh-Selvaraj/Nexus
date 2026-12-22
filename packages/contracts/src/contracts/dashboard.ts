import { z } from 'zod';
import { documentStatusSchema } from './documents.js';
import { workspaceRoleSchema } from './workspaces.js';

export const dashboardTopicSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  /** The caller's role, so a card can offer only the actions they may take. */
  role: workspaceRoleSchema,
  documentCount: z.number().int().nonnegative(),
  dueCount: z.number().int().nonnegative(),
  /** Questions this topic keeps getting wrong (see quiz.weakSpots). */
  weakSpots: z.number().int().nonnegative(),
  processingCount: z.number().int().nonnegative(),
  lastActivityAt: z.string().nullable(),
});
export type DashboardTopic = z.infer<typeof dashboardTopicSchema>;

export const dashboardRecentDocumentSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  workspaceName: z.string(),
  title: z.string(),
  fileType: z.string().nullable(),
  status: documentStatusSchema,
  createdAt: z.string(),
});
export type DashboardRecentDocument = z.infer<
  typeof dashboardRecentDocumentSchema
>;

export const dashboardOverviewSchema = z.object({
  totals: z.object({
    topics: z.number().int().nonnegative(),
    documents: z.number().int().nonnegative(),
    dueCards: z.number().int().nonnegative(),
    weakSpots: z.number().int().nonnegative(),
    /** Reviews today across every topic, and the daily goal they count toward. */
    dailyGoal: z.number().int().positive(),
    /** Consecutive days with at least one review, across every topic. */
    streakDays: z.number().int().nonnegative(),
    /** One missed day inside the streak was bridged by a grace day. */
    streakGraceUsed: z.boolean(),
    reviewsToday: z.number().int().nonnegative(),
    wordsIngested: z.number().int().nonnegative(),
  }),
  topics: z.array(dashboardTopicSchema),
  recentDocuments: z.array(dashboardRecentDocumentSchema),
});
export type DashboardOverview = z.infer<typeof dashboardOverviewSchema>;

/**
 * Token usage and estimated spend (issue #83). Cost is derived from prices the
 * operator sets, never from a bundled table: an invented price per model would
 * be a wrong number presented as a fact.
 */
export const usageRangeInputSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeZone: z.string().max(64).optional(),
  /** Restrict the summary to one topic (the per-topic breakdown is top-N). */
  workspaceId: z.string().uuid().optional(),
});
export type UsageRangeInput = z.infer<typeof usageRangeInputSchema>;

export const usageSummarySchema = z.object({
  from: z.string(),
  to: z.string(),
  timeZone: z.string(),
  answers: z.number().int().nonnegative(),
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
  /** Estimated spend, or null when no price is configured. */
  costUsd: z.number().nonnegative().nullable(),
  /**
   * Spend from the public API, which is not stored as conversations. Kept
   * separate from `answers` so "how much did the tutor answer" stays truthful.
   */
  api: z.object({
    calls: z.number().int().nonnegative(),
    promptTokens: z.number().int().nonnegative(),
    completionTokens: z.number().int().nonnegative(),
    totalTokens: z.number().int().nonnegative(),
    costUsd: z.number().nonnegative().nullable(),
  }),
  topics: z.array(
    z.object({
      workspaceId: z.string().uuid(),
      workspaceName: z.string(),
      answers: z.number().int().nonnegative(),
      promptTokens: z.number().int().nonnegative(),
      completionTokens: z.number().int().nonnegative(),
      totalTokens: z.number().int().nonnegative(),
    }),
  ),
  days: z.array(
    z.object({
      date: z.string(),
      answers: z.number().int().nonnegative(),
      totalTokens: z.number().int().nonnegative(),
    }),
  ),
});
export type UsageSummary = z.infer<typeof usageSummarySchema>;

/**
 * Usage attributed to one account. Rows written before attribution existed are
 * grouped under a null `userId` and labelled "unattributed" rather than guessed
 * at, because a wrong attribution is worse than an honest gap.
 */
export const usageByUserSchema = z.object({
  userId: z.string().uuid().nullable(),
  email: z.string().nullable(),
  name: z.string().nullable(),
  answers: z.number().int().nonnegative(),
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
  costUsd: z.number().nullable(),
  /** Topics this account asked in, within the range. */
  topics: z.number().int().nonnegative(),
  /** API calls this account made, and what they cost in tokens. */
  apiCalls: z.number().int().nonnegative(),
  apiTokens: z.number().int().nonnegative(),
  lastActiveAt: z.string().nullable(),
});
export type UsageByUser = z.infer<typeof usageByUserSchema>;

/**
 * Today's per-account action budgets (phase 15c). `limit` of 0 means the
 * limit is turned off; `used` still reports what has been counted.
 */
export const dailyBudgetBucketSchema = z.object({
  used: z.number().int().nonnegative(),
  limit: z.number().int().nonnegative(),
});
export type DailyBudgetBucket = z.infer<typeof dailyBudgetBucketSchema>;

export const usageBudgetsSchema = z.object({
  day: z.string(),
  modelCalls: dailyBudgetBucketSchema,
  researchProposals: dailyBudgetBucketSchema,
});
export type UsageBudgets = z.infer<typeof usageBudgetsSchema>;
