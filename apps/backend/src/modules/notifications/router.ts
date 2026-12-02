import { z } from 'zod';

import type { NotificationDTO } from '@nexus/contracts';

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
});
