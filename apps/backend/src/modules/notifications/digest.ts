import { and, desc, eq, isNull, ne, or, sql } from 'drizzle-orm';

import type { EmailDigestPreference } from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { users } from '../../platform/db/schema/index.js';
import { notifications } from '../../platform/db/schema/index.js';
import { appBaseUrl, mailEnabled, sendMail } from '../../platform/mail.js';
import { logger } from '../../platform/observability/logger.js';

/**
 * Notification email digests.
 *
 * A digest is a courtesy, never a second inbox: it lists what is still unread,
 * sent at most once per interval, and only when there is something to say. Mail
 * is disabled on a fresh install, so every path degrades to "not sent" with a
 * reason the caller can show instead of pretending it went out.
 */
const HOUR_MS = 60 * 60 * 1000;

export const DIGEST_INTERVALS_MS: Record<
  Exclude<EmailDigestPreference, 'off'>,
  number
> = {
  daily: 24 * HOUR_MS,
  weekly: 7 * 24 * HOUR_MS,
};

/** Pure: is a digest due for this preference and last delivery? */
export function isDigestDue(params: {
  preference: EmailDigestPreference;
  lastSentAt: Date | null;
  now: Date;
}): boolean {
  if (params.preference === 'off') return false;
  if (!params.lastSentAt) return true;
  const interval = DIGEST_INTERVALS_MS[params.preference];
  return params.now.getTime() - params.lastSentAt.getTime() >= interval;
}

export interface DigestItem {
  title: string;
  body: string | null;
  href: string | null;
}

/**
 * Pure: the subject and body for a digest. Kept separate from delivery so the
 * wording is testable and one place decides what a digest says.
 */
export function composeDigest(params: {
  name: string | null;
  items: readonly DigestItem[];
  unread: number;
  baseUrl: string;
}): { subject: string; text: string } {
  const count = params.items.length;
  const more =
    params.unread > count ? `\n…and ${params.unread - count} more.\n` : '';
  const lines = params.items.map((item) => {
    const link = item.href
      ? `\n  ${params.baseUrl}${item.href.startsWith('/') ? '' : '/'}${item.href}`
      : '';
    const body = item.body ? `\n  ${item.body}` : '';
    return `- ${item.title}${body}${link}`;
  });
  return {
    subject: `${count === 1 ? '1 unread notification' : `${count} unread notifications`} in Nexus`,
    text: [
      `Hello${params.name ? ` ${params.name}` : ''},`,
      '',
      'Here is what happened while you were away:',
      '',
      ...lines,
      more,
      `Open Nexus: ${params.baseUrl}`,
      '',
      'You are receiving this because you asked for a digest. Change it in Settings → Notifications.',
    ].join('\n'),
  };
}

export interface DigestRunResult {
  sent: number;
  skipped: number;
  failed: number;
}

/**
 * Deliver every due digest. One user's failure never stops the run: a digest is
 * a courtesy, and a bad address must not silence everyone else.
 */
export async function runNotificationDigests(
  now: Date = new Date(),
): Promise<DigestRunResult> {
  const result: DigestRunResult = { sent: 0, skipped: 0, failed: 0 };
  if (!mailEnabled()) return result;

  const candidates = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      preference: users.emailDigest,
      digestSentAt: users.digestSentAt,
    })
    .from(users)
    .where(
      and(
        ne(users.emailDigest, 'off'),
        isNull(users.disabledAt),
        or(
          isNull(users.digestSentAt),
          sql`${users.digestSentAt} < ${now}::timestamptz - interval '24 hours'`,
        ),
      ),
    );

  for (const user of candidates) {
    const preference = user.preference as EmailDigestPreference;
    // The SQL above is a cheap prefilter; the interval decision lives here so a
    // weekly digest cannot be sent hourly.
    if (!isDigestDue({ preference, lastSentAt: user.digestSentAt, now })) {
      result.skipped += 1;
      continue;
    }

    const rows = await db
      .select({
        title: notifications.title,
        body: notifications.body,
        href: notifications.href,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(
        and(eq(notifications.userId, user.id), isNull(notifications.readAt)),
      )
      .orderBy(desc(notifications.createdAt))
      .limit(20);

    if (rows.length === 0) {
      result.skipped += 1;
      continue;
    }

    const unread = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(
        and(eq(notifications.userId, user.id), isNull(notifications.readAt)),
      );
    const unreadCount = Number(unread[0]?.count ?? rows.length);

    const message = composeDigest({
      name: user.name,
      items: rows,
      unread: unreadCount,
      baseUrl: appBaseUrl(),
    });
    const delivery = await sendMail({
      to: user.email,
      subject: message.subject,
      text: message.text,
    });
    if (!delivery.delivered) {
      // Not delivered means not sent: leaving the timestamp alone is what lets
      // the next run try again instead of silently skipping a day.
      result.failed += 1;
      logger.warn(
        { userId: user.id, error: delivery.error },
        'notification digest was not delivered',
      );
      continue;
    }
    await db
      .update(users)
      .set({ digestSentAt: now })
      .where(eq(users.id, user.id));
    result.sent += 1;
  }

  return result;
}

/** One user's digest on demand (a settings button), never advancing the clock twice. */
export async function sendDigestNow(userId: string): Promise<{
  delivered: boolean;
  reason: 'sent' | 'mail_disabled' | 'nothing_unread' | 'failed';
  items: number;
}> {
  const [user] = await db
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return { delivered: false, reason: 'failed', items: 0 };
  if (!mailEnabled()) {
    return { delivered: false, reason: 'mail_disabled', items: 0 };
  }
  const rows = await db
    .select({
      title: notifications.title,
      body: notifications.body,
      href: notifications.href,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
    .orderBy(desc(notifications.createdAt))
    .limit(20);
  if (rows.length === 0) {
    return { delivered: false, reason: 'nothing_unread', items: 0 };
  }
  const unread = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  const message = composeDigest({
    name: user.name,
    items: rows,
    unread: Number(unread[0]?.count ?? rows.length),
    baseUrl: appBaseUrl(),
  });
  const delivery = await sendMail({
    to: user.email,
    subject: message.subject,
    text: message.text,
  });
  return {
    delivered: delivery.delivered,
    reason: delivery.delivered ? 'sent' : 'failed',
    items: rows.length,
  };
}
