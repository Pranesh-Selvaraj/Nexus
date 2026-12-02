import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';

import {
  parsePromptVariables,
  promptInputSchema,
  promptUpdateSchema,
  type Prompt,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { prompts } from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';

function toPrompt(row: {
  id: string;
  name: string;
  body: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}): Prompt {
  return {
    id: row.id,
    name: row.name,
    body: row.body,
    description: row.description,
    // Variables are derived, never stored: editing the text cannot leave stale
    // variable metadata behind.
    variables: parsePromptVariables(row.body),
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

/**
 * A learner's prompt library. Personal by construction: every procedure scopes
 * to the caller, so one account can never read or edit another's prompts.
 */
export const promptsRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }): Promise<Prompt[]> => {
    const rows = await db
      .select()
      .from(prompts)
      .where(eq(prompts.userId, ctx.user.id))
      .orderBy(asc(prompts.name));
    return rows.map(toPrompt);
  }),

  create: protectedProcedure
    .input(promptInputSchema)
    .mutation(async ({ ctx, input }): Promise<Prompt> => {
      try {
        const [row] = await db
          .insert(prompts)
          .values({
            userId: ctx.user.id,
            name: input.name,
            body: input.body,
            description: input.description ?? null,
          })
          .returning();
        if (!row) throw new Error('Could not save the prompt');
        return toPrompt(row);
      } catch (error) {
        // The unique index is the real guard; the message says what to change.
        if (
          error instanceof Error &&
          /prompts_user_name_idx|duplicate key/i.test(error.message)
        ) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: `You already have a prompt named “${input.name}”.`,
          });
        }
        throw error;
      }
    }),

  update: protectedProcedure
    .input(promptUpdateSchema)
    .mutation(async ({ ctx, input }): Promise<Prompt> => {
      const { id, ...changes } = input;
      const [row] = await db
        .update(prompts)
        .set({
          ...(changes.name !== undefined ? { name: changes.name } : {}),
          ...(changes.body !== undefined ? { body: changes.body } : {}),
          ...(changes.description !== undefined
            ? { description: changes.description }
            : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(prompts.id, id), eq(prompts.userId, ctx.user.id)))
        .returning();
      if (!row) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Prompt not found' });
      }
      return toPrompt(row);
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
      const [row] = await db
        .delete(prompts)
        .where(and(eq(prompts.id, input.id), eq(prompts.userId, ctx.user.id)))
        .returning({ id: prompts.id });
      if (!row) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Prompt not found' });
      }
      return { deleted: true };
    }),
});
