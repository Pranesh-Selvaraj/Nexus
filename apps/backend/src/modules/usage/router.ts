import { and, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import {
  usageRangeInputSchema,
  type UsageBudgets,
  type UsageByUser,
  type UsageSummary,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  apiUsage,
  conversations,
  messages,
  users,
  workspaces,
} from '../../platform/db/schema/index.js';
import {
  ownerProcedure,
  protectedProcedure,
  t,
} from '../../platform/auth/context.js';
import { workspaceAccessPredicate } from '../workspaces/access.service.js';
import { getSettingNumber } from '../settings/settings.service.js';
import { getBudgetStatus } from './budget.service.js';

/**
 * Token usage and estimated spend (issue #83).
 *
 * The numbers come from what the provider reported on each answer
 * (`messages.usage`, written by the chat stream), so a provider that refuses to
 * report usage produces zero rather than a guess. Cost is only shown when the
 * operator has set prices: Nexus does not ship a price table, because a stale or
 * invented price per model is a wrong number presented as a fact.
 */

/** Pure so the arithmetic can be tested without a database. */
export function estimateCostUsd(
  promptTokens: number,
  completionTokens: number,
  pricePromptPer1k: number,
  priceCompletionPer1k: number,
): number | null {
  if (pricePromptPer1k <= 0 && priceCompletionPer1k <= 0) return null;
  return (
    (promptTokens / 1000) * pricePromptPer1k +
    (completionTokens / 1000) * priceCompletionPer1k
  );
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function safeZone(candidate: string | undefined): Promise<string> {
  if (!candidate || !/^[\w+/.-]+$/.test(candidate)) return 'UTC';
  try {
    const result = await db.execute(
      sql`SELECT 1 FROM pg_timezone_names WHERE name = ${candidate} LIMIT 1`,
    );
    return result.rows.length > 0 ? candidate : 'UTC';
  } catch {
    return 'UTC';
  }
}

export const usageRouter = t.router({
  /** Today's model-call and research-proposal budget counters for the caller. */
  budgets: protectedProcedure.query(async ({ ctx }): Promise<UsageBudgets> =>
    getBudgetStatus(ctx.user.id),
  ),

  /**
   * Usage per account (owner only).
   *
   * Attribution comes from `messages.user_id`, which is written with each turn.
   * Rows written before that column existed have no owner and are returned as a
   * null row labelled "unattributed" — an honest gap rather than a guess.
   */
  byUser: ownerProcedure
    .input(usageRangeInputSchema)
    .query(async ({ input }): Promise<UsageByUser[]> => {
      const timeZone = await safeZone(input.timeZone);
      const tz = sql.raw(`'${timeZone}'`);
      const start = DATE_RE.test(input.from) ? input.from : '1970-01-01';
      const end = DATE_RE.test(input.to) ? input.to : start;
      const endDate = new Date(`${end}T00:00:00Z`);
      endDate.setUTCDate(endDate.getUTCDate() + 1);
      const endExclusive = endDate.toISOString().slice(0, 10);

      const promptTokens = sql<number>`COALESCE(SUM((${messages.usage} ->> 'promptTokens')::bigint), 0)::bigint`;
      const completionTokens = sql<number>`COALESCE(SUM((${messages.usage} ->> 'completionTokens')::bigint), 0)::bigint`;
      const totalTokens = sql<number>`COALESCE(SUM((${messages.usage} ->> 'totalTokens')::bigint), 0)::bigint`;

      const rows = await db
        .select({
          userId: messages.userId,
          email: users.email,
          name: users.name,
          answers: sql<number>`COUNT(*)::int`,
          promptTokens,
          completionTokens,
          totalTokens,
          topics: sql<number>`COUNT(DISTINCT ${conversations.workspaceId})::int`,
          lastActiveAt: sql<string | null>`MAX(${messages.createdAt})`,
        })
        .from(messages)
        .innerJoin(conversations, eq(conversations.id, messages.conversationId))
        .innerJoin(workspaces, eq(workspaces.id, conversations.workspaceId))
        .leftJoin(users, eq(users.id, messages.userId))
        .where(
          and(
            eq(messages.role, 'assistant'),
            sql`${messages.usage} IS NOT NULL`,
            gte(
              sql`(${messages.createdAt} AT TIME ZONE ${tz})::date`,
              sql`${start}::date`,
            ),
            lt(
              sql`(${messages.createdAt} AT TIME ZONE ${tz})::date`,
              sql`${endExclusive}::date`,
            ),
          ),
        )
        .groupBy(messages.userId, users.email, users.name)
        .orderBy(
          sql`SUM((${messages.usage} ->> 'totalTokens')::bigint) DESC NULLS LAST`,
        );

      const [promptPrice, completionPrice] = await Promise.all([
        getSettingNumber('usage.pricePromptPer1k'),
        getSettingNumber('usage.priceCompletionPer1k'),
      ]);

      // API calls carry no conversation, so they are counted separately and
      // merged here: an account's spend includes the integrations it drives.
      const apiRows = await db
        .select({
          userId: apiUsage.userId,
          calls: sql<number>`COUNT(*)::int`,
          totalTokens: sql<number>`COALESCE(SUM(${apiUsage.totalTokens}), 0)::bigint`,
        })
        .from(apiUsage)
        .where(
          and(
            gte(
              sql`(${apiUsage.createdAt} AT TIME ZONE ${tz})::date`,
              sql`${start}::date`,
            ),
            lt(
              sql`(${apiUsage.createdAt} AT TIME ZONE ${tz})::date`,
              sql`${endExclusive}::date`,
            ),
          ),
        )
        .groupBy(apiUsage.userId);
      const apiByUser = new Map(
        apiRows.map((row) => [
          row.userId,
          { calls: Number(row.calls), tokens: Number(row.totalTokens) },
        ]),
      );

      // An account can drive the API without ever asking in chat. Those accounts
      // have no message rows, so they are added here instead of vanishing from
      // the report.
      const messageUserIds = new Set(rows.map((row) => row.userId));
      const apiOnlyIds = [...apiByUser.keys()].filter(
        (id) => !messageUserIds.has(id),
      );
      const apiOnlyUsers =
        apiOnlyIds.length === 0
          ? []
          : await db
              .select({ id: users.id, email: users.email, name: users.name })
              .from(users)
              .where(inArray(users.id, apiOnlyIds));
      const merged = [
        ...rows,
        ...apiOnlyUsers.map((user) => ({
          userId: user.id,
          email: user.email,
          name: user.name,
          answers: 0,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          topics: 0,
          lastActiveAt: null as string | null,
        })),
      ];

      return merged.map((row) => ({
        userId: row.userId,
        email: row.email,
        name: row.name,
        answers: Number(row.answers),
        promptTokens: Number(row.promptTokens),
        completionTokens: Number(row.completionTokens),
        totalTokens: Number(row.totalTokens),
        costUsd: estimateCostUsd(
          Number(row.promptTokens),
          Number(row.completionTokens),
          promptPrice,
          completionPrice,
        ),
        topics: Number(row.topics),
        apiCalls: row.userId ? (apiByUser.get(row.userId)?.calls ?? 0) : 0,
        apiTokens: row.userId ? (apiByUser.get(row.userId)?.tokens ?? 0) : 0,
        lastActiveAt: row.lastActiveAt
          ? new Date(row.lastActiveAt).toISOString()
          : null,
      }));
    }),

  summary: protectedProcedure
    .input(usageRangeInputSchema)
    .query(async ({ ctx, input }): Promise<UsageSummary> => {
      const timeZone = await safeZone(input.timeZone);
      const tz = sql.raw(`'${timeZone}'`);
      const start = DATE_RE.test(input.from) ? input.from : '1970-01-01';
      const end = DATE_RE.test(input.to) ? input.to : start;
      const endDate = new Date(`${end}T00:00:00Z`);
      endDate.setUTCDate(endDate.getUTCDate() + 1);
      const endExclusive = endDate.toISOString().slice(0, 10);

      // Token counters live in jsonb; `coalesce` keeps a provider that omitted
      // usage from poisoning the sum with NULL.
      const promptTokens = sql<number>`COALESCE(SUM((${messages.usage} ->> 'promptTokens')::bigint), 0)::bigint`;
      const completionTokens = sql<number>`COALESCE(SUM((${messages.usage} ->> 'completionTokens')::bigint), 0)::bigint`;
      const totalTokens = sql<number>`COALESCE(SUM((${messages.usage} ->> 'totalTokens')::bigint), 0)::bigint`;

      const window = and(
        eq(messages.role, 'assistant'),
        sql`${messages.usage} IS NOT NULL`,
        gte(
          sql`(${messages.createdAt} AT TIME ZONE ${tz})::date`,
          sql`${start}::date`,
        ),
        lt(
          sql`(${messages.createdAt} AT TIME ZONE ${tz})::date`,
          sql`${endExclusive}::date`,
        ),
        workspaceAccessPredicate(ctx.user.id),
        // The per-topic breakdown is top-N; a single-topic view must not be
        // pushed out by other topics' usage.
        ...(input.workspaceId
          ? [eq(conversations.workspaceId, input.workspaceId)]
          : []),
      );

      const [totals] = await db
        .select({
          answers: sql<number>`COUNT(*)::int`,
          promptTokens,
          completionTokens,
          totalTokens,
        })
        .from(messages)
        .innerJoin(conversations, eq(conversations.id, messages.conversationId))
        .innerJoin(workspaces, eq(workspaces.id, conversations.workspaceId))
        .where(window);

      const topics = await db
        .select({
          workspaceId: workspaces.id,
          workspaceName: workspaces.name,
          answers: sql<number>`COUNT(*)::int`,
          promptTokens,
          completionTokens,
          totalTokens,
        })
        .from(messages)
        .innerJoin(conversations, eq(conversations.id, messages.conversationId))
        .innerJoin(workspaces, eq(workspaces.id, conversations.workspaceId))
        .where(window)
        .groupBy(workspaces.id, workspaces.name)
        .orderBy(
          sql`SUM((${messages.usage} ->> 'totalTokens')::bigint) DESC NULLS LAST`,
        )
        .limit(20);

      const days = await db
        .select({
          date: sql<string>`to_char((${messages.createdAt} AT TIME ZONE ${tz})::date, 'YYYY-MM-DD')`,
          answers: sql<number>`COUNT(*)::int`,
          totalTokens,
        })
        .from(messages)
        .innerJoin(conversations, eq(conversations.id, messages.conversationId))
        .innerJoin(workspaces, eq(workspaces.id, conversations.workspaceId))
        .where(window)
        .groupBy(sql`(${messages.createdAt} AT TIME ZONE ${tz})::date`)
        .orderBy(sql`(${messages.createdAt} AT TIME ZONE ${tz})::date`);

      const [promptPrice, completionPrice] = await Promise.all([
        getSettingNumber('usage.pricePromptPer1k'),
        getSettingNumber('usage.priceCompletionPer1k'),
      ]);

      const [apiTotals] = await db
        .select({
          calls: sql<number>`COUNT(*)::int`,
          promptTokens: sql<number>`COALESCE(SUM(${apiUsage.promptTokens}), 0)::bigint`,
          completionTokens: sql<number>`COALESCE(SUM(${apiUsage.completionTokens}), 0)::bigint`,
          totalTokens: sql<number>`COALESCE(SUM(${apiUsage.totalTokens}), 0)::bigint`,
        })
        .from(apiUsage)
        .innerJoin(workspaces, eq(workspaces.id, apiUsage.workspaceId))
        .where(
          and(
            gte(
              sql`(${apiUsage.createdAt} AT TIME ZONE ${tz})::date`,
              sql`${start}::date`,
            ),
            lt(
              sql`(${apiUsage.createdAt} AT TIME ZONE ${tz})::date`,
              sql`${endExclusive}::date`,
            ),
            // Same rule as the chat totals: a member sees the API spend of the
            // topics they can open, never the instance's.
            workspaceAccessPredicate(ctx.user.id),
          ),
        );

      return {
        from: start,
        to: end,
        timeZone,
        answers: Number(totals?.answers ?? 0),
        promptTokens: Number(totals?.promptTokens ?? 0),
        completionTokens: Number(totals?.completionTokens ?? 0),
        totalTokens: Number(totals?.totalTokens ?? 0),
        costUsd: estimateCostUsd(
          Number(totals?.promptTokens ?? 0),
          Number(totals?.completionTokens ?? 0),
          promptPrice,
          completionPrice,
        ),
        api: {
          calls: Number(apiTotals?.calls ?? 0),
          promptTokens: Number(apiTotals?.promptTokens ?? 0),
          completionTokens: Number(apiTotals?.completionTokens ?? 0),
          totalTokens: Number(apiTotals?.totalTokens ?? 0),
          costUsd: estimateCostUsd(
            Number(apiTotals?.promptTokens ?? 0),
            Number(apiTotals?.completionTokens ?? 0),
            promptPrice,
            completionPrice,
          ),
        },
        topics: topics.map((row) => ({
          workspaceId: row.workspaceId,
          workspaceName: row.workspaceName,
          answers: Number(row.answers),
          promptTokens: Number(row.promptTokens),
          completionTokens: Number(row.completionTokens),
          totalTokens: Number(row.totalTokens),
        })),
        days: days.map((row) => ({
          date: row.date,
          answers: Number(row.answers),
          totalTokens: Number(row.totalTokens),
        })),
      };
    }),
});
