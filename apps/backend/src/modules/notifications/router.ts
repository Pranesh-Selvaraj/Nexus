import { z } from 'zod';

import {
  emailDigestPreferenceSchema,
  type DigestSettings,
  type NotificationDTO,
  type SendDigestResult,
} from '@nexus/contracts';

import { eq } from 'drizzle-orm';

import { db } from '../../platform/db/index.js';
import { users } from '../../platform/db/schema/index.js';
import { mailEnabled } from '../../platform/mail.js';
import { sendDigestNow } from './digest.js';

import { protectedProcedure, t } from '../../platform/auth/context.js';
import { listNotifications, markNotificationsRead } from './service.js';

/**
 * The bell.
 *
 * Personal by construction: every procedure scopes to the caller, so one account
 * can never read or clear another's notifications.
 */
export const notificationsRouter = t.router({
  list: protectedProcedure.query(
    async ({ ctx }): Promise<{ items: NotificationDTO[]; unread: number }> =>
      listNotifications(ctx.user!.id),
  ),

  markRead: protectedProcedure
    .input(
      z
        .object({ ids: z.array(z.string().uuid()).max(100).optional() })
        .optional(),
    )
    .mutation(async ({ ctx, input }): Promise<{ updated: number }> =>
      markNotificationsRead(ctx.user!.id, input?.ids),
    ),

  /** The caller's digest preference, plus whether mail is configured at all. */
  digest: protectedProcedure.query(async ({ ctx }): Promise<DigestSettings> => {
    const [row] = await db
      .select({ preference: users.emailDigest, sentAt: users.digestSentAt })
      .from(users)
      .where(eq(users.id, ctx.user!.id))
      .limit(1);
    return {
      preference:
        (row?.preference as DigestSettings['preference'] | undefined) ?? 'off',
      mailEnabled: mailEnabled(),
      lastSentAt: row?.sentAt ? new Date(row.sentAt).toISOString() : null,
    };
  }),

  setDigest: protectedProcedure
    // An object, not a bare enum: tRPC wraps primitives on the wire as
    // `{ json: value }`, which is a trap for any other client of this endpoint.
    .input(z.object({ preference: emailDigestPreferenceSchema }))
    .mutation(
      async ({
        ctx,
        input,
      }): Promise<{ preference: DigestSettings['preference'] }> => {
        await db
          .update(users)
          .set({ emailDigest: input.preference })
          .where(eq(users.id, ctx.user!.id));
        return { preference: input.preference };
      },
    ),

  /** Send my digest now — the honest way to test a mail setup. */
  sendDigest: protectedProcedure.mutation(
    async ({ ctx }): Promise<SendDigestResult> => sendDigestNow(ctx.user!.id),
  ),
});
