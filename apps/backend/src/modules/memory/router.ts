import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';

import type { MemoryDTO } from '@nexus/contracts';
import { memoryInputSchema } from '@nexus/contracts';

import { protectedProcedure, t } from '../../platform/auth/context.js';
import { db } from '../../platform/db/index.js';
import { memories } from '../../platform/db/schema/index.js';
import { MAX_MEMORIES } from './service.js';

function toDTO(row: {
  id: string;
  content: string;
  createdAt: Date;
}): MemoryDTO {
  return {
    id: row.id,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Tutor memory: short personal facts the learner chooses to remember across
 * every topic. Personal by construction — every procedure scopes to the caller,
 * so one account can never read or delete another's list.
 */
export const memoryRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }): Promise<MemoryDTO[]> => {
    const rows = await db
      .select({
        id: memories.id,
        content: memories.content,
        createdAt: memories.createdAt,
      })
      .from(memories)
      .where(eq(memories.userId, ctx.user!.id))
      .orderBy(desc(memories.createdAt));
    return rows.map(toDTO);
  }),

  create: protectedProcedure
    .input(memoryInputSchema)
    .mutation(async ({ ctx, input }): Promise<MemoryDTO> => {
      const existing = await db
        .select({ id: memories.id })
        .from(memories)
        .where(eq(memories.userId, ctx.user!.id))
        .limit(MAX_MEMORIES);
      if (existing.length >= MAX_MEMORIES) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `You can keep up to ${MAX_MEMORIES} memories. Delete one first.`,
        });
      }
      const [row] = await db
        .insert(memories)
        .values({ userId: ctx.user!.id, content: input.content })
        .returning({
          id: memories.id,
          content: memories.content,
          createdAt: memories.createdAt,
        });
      if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      return toDTO(row);
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
      const [deleted] = await db
        .delete(memories)
        .where(
          and(eq(memories.id, input.id), eq(memories.userId, ctx.user!.id)),
        )
        .returning({ id: memories.id });
      return { deleted: Boolean(deleted) };
    }),
});
