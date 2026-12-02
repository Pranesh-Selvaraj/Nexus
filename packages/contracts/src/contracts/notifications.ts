import { z } from 'zod';

/** An in-app notification: something happened while you were elsewhere. */
export const notificationSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(['comment', 'document', 'membership', 'system']),
  title: z.string(),
  body: z.string().nullable().optional(),
  /** In-app link the notification opens. */
  href: z.string().nullable().optional(),
  read: z.boolean(),
  createdAt: z.string(),
});
export type NotificationDTO = z.infer<typeof notificationSchema>;
