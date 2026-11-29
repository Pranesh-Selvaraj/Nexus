import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import {
  automationIdSchema,
  createAutomationInputSchema,
  type AutomationDTO,
  type AutomationRunDTO,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  automationRuns,
  automations,
  workspaces,
} from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import {
  assertWorkspaceAccess,
  workspaceAccessPredicate,
} from '../workspaces/access.service.js';
import { assertWebhookTarget } from '../webhooks/webhook.service.js';
import { toAutomationDTO } from './automation.service.js';
import { recordAuditEvent } from '../collaboration/audit.service.js';

/**
 * Automations router (issue #139).
 *
 * Creating a rule needs `editor` on the topic: a rule can write notes and make
 * outbound requests, so a reader must not be able to add one. Deleting and
 * enabling follow the same bar.
 */
export const automationsRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }): Promise<AutomationDTO[]> => {
    const rows = await db
      .select({ automation: automations })
      .from(automations)
      .innerJoin(workspaces, eq(workspaces.id, automations.workspaceId))
      // Topics the caller can read: owner or member, one predicate.
      .where(workspaceAccessPredicate(ctx.user.id))
      .orderBy(desc(automations.createdAt));
    return rows.map((row) => toAutomationDTO(row.automation));
  }),

  create: protectedProcedure
    .input(createAutomationInputSchema)
    .mutation(async ({ ctx, input }): Promise<AutomationDTO> => {
      await assertWorkspaceAccess(ctx.user.id, input.workspaceId, 'editor');
      if (input.action.type === 'webhook.deliver') {
        // Refuse a private/metadata target before the rule exists, so the error
        // lands in the form rather than in a run log later.
        try {
          await assertWebhookTarget(input.action.url);
        } catch (error) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message:
              error instanceof Error ? error.message : 'Invalid webhook target',
          });
        }
      }

      const { type, ...config } = input.action;
      const [created] = await db
        .insert(automations)
        .values({
          workspaceId: input.workspaceId,
          name: input.name,
          trigger: input.trigger,
          actionType: type,
          actionConfig: config as Record<string, string>,
          createdBy: ctx.user.id,
        })
        .returning();
      if (!created) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      await db.transaction(async (tx) =>
        recordAuditEvent(tx, {
          workspaceId: input.workspaceId,
          action: 'automation.created',
          actorUserId: ctx.user.id,
          details: { name: created.name, trigger: created.trigger },
        }),
      );
      return toAutomationDTO(created);
    }),

  setEnabled: protectedProcedure
    .input(automationIdSchema.extend({ enabled: z.boolean() }))
    .mutation(async ({ ctx, input }): Promise<AutomationDTO> => {
      const [row] = await db
        .select()
        .from(automations)
        .where(eq(automations.id, input.automationId))
        .limit(1);
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Automation not found',
        });
      }
      await assertWorkspaceAccess(ctx.user.id, row.workspaceId, 'editor');
      const [updated] = await db
        .update(automations)
        .set({ enabled: input.enabled })
        .where(eq(automations.id, input.automationId))
        .returning();
      if (!updated) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      await db.transaction(async (tx) =>
        recordAuditEvent(tx, {
          workspaceId: row.workspaceId,
          action: 'automation.updated',
          actorUserId: ctx.user.id,
          details: {
            name: updated.name,
            enabled: String(updated.enabled),
          },
        }),
      );
      return toAutomationDTO(updated);
    }),

  remove: protectedProcedure
    .input(automationIdSchema)
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
      const [row] = await db
        .select({ workspaceId: automations.workspaceId })
        .from(automations)
        .where(eq(automations.id, input.automationId))
        .limit(1);
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Automation not found',
        });
      }
      await assertWorkspaceAccess(ctx.user.id, row.workspaceId, 'editor');
      const [removed] = await db
        .delete(automations)
        .where(eq(automations.id, input.automationId))
        .returning({ name: automations.name });
      await db.transaction(async (tx) =>
        recordAuditEvent(tx, {
          workspaceId: row.workspaceId,
          action: 'automation.deleted',
          actorUserId: ctx.user.id,
          ...(removed?.name ? { details: { name: removed.name } } : {}),
        }),
      );
      return { deleted: true };
    }),

  /** The last firings, newest first — including the failures and their reason. */
  runs: protectedProcedure
    .input(automationIdSchema)
    .query(async ({ ctx, input }): Promise<AutomationRunDTO[]> => {
      const [rule] = await db
        .select({ workspaceId: automations.workspaceId })
        .from(automations)
        .where(eq(automations.id, input.automationId))
        .limit(1);
      if (!rule) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Automation not found',
        });
      }
      await assertWorkspaceAccess(ctx.user.id, rule.workspaceId, 'reader');
      const rows = await db
        .select()
        .from(automationRuns)
        .where(eq(automationRuns.automationId, input.automationId))
        .orderBy(desc(automationRuns.createdAt))
        .limit(20);
      return rows.map((row) => ({
        id: row.id,
        trigger: row.trigger as AutomationRunDTO['trigger'],
        status: row.status === 'failed' ? 'failed' : 'ok',
        detail: row.detail,
        createdAt: row.createdAt.toISOString(),
      }));
    }),
});
