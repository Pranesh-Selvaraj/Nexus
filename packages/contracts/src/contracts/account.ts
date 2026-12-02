import { z } from 'zod';

/**
 * Sessions and accounts, as the settings page sees them.
 *
 * A session list is only useful if a row can be recognised, so a row carries the
 * browser label captured at sign-in and when it was last used. The raw token is
 * never exposed: the client only ever sees an opaque session id.
 */
export const sessionViewSchema = z.object({
  id: z.string().uuid(),
  createdAt: z.string(),
  lastSeenAt: z.string().nullable(),
  expiresAt: z.string(),
  /** Raw User-Agent captured at sign-in; the client turns it into a label. */
  userAgent: z.string().nullable(),
  ip: z.string().nullable(),
  /** True for the session making this request. */
  current: z.boolean(),
});
export type SessionView = z.infer<typeof sessionViewSchema>;

export const accountUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string(),
  name: z.string().nullable(),
  createdAt: z.string(),
  /** Sessions that have not expired. */
  sessionCount: z.number().int().nonnegative(),
  /** The account making the request. */
  isSelf: z.boolean(),
  /** A disabled account keeps its data but cannot sign in. */
  disabled: z.boolean(),
});
export type AccountUser = z.infer<typeof accountUserSchema>;

export const sessionIdInputSchema = z.object({ sessionId: z.string().uuid() });
export const userIdInputSchema = z.object({ userId: z.string().uuid() });

/**
 * A readable device label from a User-Agent string, e.g. "Chrome on Linux".
 * Deliberately coarse: the point is to recognise your own session, not to
 * fingerprint the browser.
 */
export function deviceLabel(userAgent: string | null | undefined): string {
  const ua = userAgent ?? '';
  if (ua.trim() === '') return 'Unknown device';

  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\/|CriOS/.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : /curl\//i.test(ua)
              ? 'curl'
              : 'Browser';

  const platform = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';

  return platform ? `${browser} on ${platform}` : browser;
}
