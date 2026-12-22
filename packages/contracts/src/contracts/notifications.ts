import { z } from 'zod';

/** An in-app notification: something happened while you were elsewhere. */
export const notificationSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(['comment', 'document', 'membership', 'system', 'tutor']),
  title: z.string(),
  body: z.string().nullable().optional(),
  /** In-app link the notification opens. */
  href: z.string().nullable().optional(),
  read: z.boolean(),
  createdAt: z.string(),
});
export type NotificationDTO = z.infer<typeof notificationSchema>;

/**
 * Email digests of unread notifications.
 *
 * Off by default: a self-hosted install often has no mail provider, and turning
 * mail on for someone is not a preference we get to make.
 */
export const emailDigestPreferenceSchema = z.enum(['off', 'daily', 'weekly']);
export type EmailDigestPreference = z.infer<typeof emailDigestPreferenceSchema>;

export const digestSettingsSchema = z.object({
  preference: emailDigestPreferenceSchema,
  /** Whether this instance can send mail at all. */
  mailEnabled: z.boolean(),
  /** When the last digest was delivered, ISO, null if never. */
  lastSentAt: z.string().nullable(),
});
export type DigestSettings = z.infer<typeof digestSettingsSchema>;

export const sendDigestResultSchema = z.object({
  delivered: z.boolean(),
  reason: z.enum(['sent', 'mail_disabled', 'nothing_unread', 'failed']),
  items: z.number().int().nonnegative(),
});
export type SendDigestResult = z.infer<typeof sendDigestResultSchema>;
