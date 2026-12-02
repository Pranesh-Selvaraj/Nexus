import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { and, desc, eq, gt, ne, sql } from 'drizzle-orm';

import type { AccountUser, SessionView } from '@nexus/contracts';
import { sessionIdInputSchema, userIdInputSchema } from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { sessions, users } from '../../platform/db/schema/index.js';
import {
  ownerProcedure,
  protectedProcedure,
  t,
} from '../../platform/auth/context.js';

/**
 * Sessions and accounts.
 *
 * Two audiences: everyone can see and end their own sessions ("is this me?"),
 * and the instance owner can see accounts and end any account's sessions. Both
 * return opaque session ids — the token itself never leaves the cookie.
 */
export const accountRouter = t.router({
  sessions: protectedProcedure.query(
    async ({ ctx }): Promise<SessionView[]> => {
      const rows = await db
        .select()
        .from(sessions)
        .where(
          and(
            eq(sessions.userId, ctx.user!.id),
            gt(sessions.expiresAt, new Date()),
          ),
        )
        .orderBy(desc(sessions.createdAt));
      return rows.map((row) => ({
        id: row.id,
        createdAt: new Date(row.createdAt).toISOString(),
        lastSeenAt: row.lastSeenAt
          ? new Date(row.lastSeenAt).toISOString()
          : null,
        expiresAt: new Date(row.expiresAt).toISOString(),
        userAgent: row.userAgent,
        ip: row.ip,
        current: row.id === ctx.sessionId,
      }));
    },
  ),

  /**
   * End one of your own sessions. Ending the current one signs this browser out
   * on its next request; the client treats the resulting 401 as a sign-out.
   */
  revokeSession: protectedProcedure
    .input(sessionIdInputSchema)
    .mutation(async ({ ctx, input }): Promise<{ revoked: boolean }> => {
      const [row] = await db
        .delete(sessions)
        .where(
          and(
            eq(sessions.id, input.sessionId),
            eq(sessions.userId, ctx.user!.id),
          ),
        )
        .returning({ id: sessions.id });
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Session not found',
        });
      }
      return { revoked: true };
    }),

  /** Sign out every other browser for this account. */
  revokeOtherSessions: protectedProcedure.mutation(
    async ({ ctx }): Promise<{ revoked: number }> => {
      const deleted = await db
        .delete(sessions)
        .where(
          ctx.sessionId
            ? and(
                eq(sessions.userId, ctx.user!.id),
                ne(sessions.id, ctx.sessionId),
              )
            : eq(sessions.userId, ctx.user!.id),
        )
        .returning({ id: sessions.id });
      return { revoked: deleted.length };
    },
  ),

  /** Accounts on this instance, with their live session count (owner only). */
  users: ownerProcedure.query(async ({ ctx }): Promise<AccountUser[]> => {
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        createdAt: users.createdAt,
        disabledAt: users.disabledAt,
        // Plain SQL on purpose: drizzle renders `${sessions.userId}` unqualified
        // inside a select on `users`, which makes the correlated comparison
        // `user_id = id` resolve against the subquery's own table and always
        // count zero. Naming both sides leaves nothing to infer.
        sessionCount: sql<number>`(
          SELECT COUNT(*)::int
          FROM sessions s
          WHERE s.user_id = users.id
            AND s.expires_at > now()
        )`,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      createdAt: new Date(row.createdAt).toISOString(),
      sessionCount: Number(row.sessionCount),
      isSelf: row.id === ctx.user!.id,
      disabled: row.disabledAt != null,
    }));
  }),

  /**
   * Disable or re-enable an account. Disabling signs it out at once and stops its
   * API keys; nothing is deleted. An owner cannot disable themselves — that is
   * how an instance loses its only administrator.
   */
  setUserDisabled: ownerProcedure
    .input(userIdInputSchema.extend({ disabled: z.boolean() }))
    .mutation(async ({ ctx, input }): Promise<{ disabled: boolean }> => {
      if (input.userId === ctx.user!.id) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'You cannot disable your own account',
        });
      }
      const [row] = await db
        .update(users)
        .set({ disabledAt: input.disabled ? new Date() : null })
        .where(eq(users.id, input.userId))
        .returning({ id: users.id });
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Account not found',
        });
      }
      if (input.disabled) {
        // Sessions are dropped now rather than at their next request, so the
        // "signed out everywhere" claim is true the moment the call returns.
        await db.delete(sessions).where(eq(sessions.userId, input.userId));
      }
      return { disabled: input.disabled };
    }),

  /**
   * Delete an account and everything it owns. Cascades remove its topics (and
   * their documents, chunks and conversations), memberships, sessions, API keys,
   * prompts, notifications and usage rows; messages it wrote in other people's
   * topics become unattributed rather than vanishing from the transcript.
   */
  deleteUser: ownerProcedure
    .input(userIdInputSchema)
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
      if (input.userId === ctx.user!.id) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'You cannot delete your own account',
        });
      }
      const [row] = await db
        .delete(users)
        .where(eq(users.id, input.userId))
        .returning({ id: users.id });
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Account not found',
        });
      }
      return { deleted: true };
    }),

  /**
   * Sign an account out everywhere. The account itself is untouched: this ends
   * sessions, it does not disable anyone.
   */
  revokeUserSessions: ownerProcedure
    .input(userIdInputSchema)
    .mutation(async ({ input }): Promise<{ revoked: number }> => {
      const deleted = await db
        .delete(sessions)
        .where(eq(sessions.userId, input.userId))
        .returning({ id: sessions.id });
      return { revoked: deleted.length };
    }),
});
