import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';

import { eq } from 'drizzle-orm';

import { db } from '../../platform/db/index.js';
import { sessions, users } from '../../platform/db/schema/index.js';
import { getSettingNumber } from '../../modules/settings/settings.service.js';
import { config } from '../config.js';

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: string,
  keylen: number,
) => Promise<Buffer>;

export const SESSION_COOKIE = 'nexus_session';

/**
 * The one place that renders the session cookie, so login, registration and
 * invitation redemption cannot disagree about HttpOnly/SameSite/Secure.
 */
export function sessionCookieHeader(token: string, maxAgeSec: number): string {
  const secure = config.auth.secureCookie ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

/** Effective session lifetime; read per login so UI settings apply live. */
export async function sessionTtlMs(): Promise<number> {
  return (await getSettingNumber('auth.sessionTtlDays')) * 24 * 60 * 60 * 1000;
}

// ---------------------------------------------------------------------------
// Password hashing (node:crypto scrypt - no native dependencies)
// ---------------------------------------------------------------------------

const SCRYPT_KEYLEN = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, SCRYPT_KEYLEN);
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [scheme, salt, hash] = stored.split(':');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const derived = await scryptAsync(password, salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(hash, 'hex');
  return (
    derived.length === expected.length && timingSafeEqual(derived, expected)
  );
}

// ---------------------------------------------------------------------------
// Sessions (token in an httpOnly cookie, sha256 hash at rest)
// ---------------------------------------------------------------------------

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
}

export async function createSession(
  userId: string,
  meta: { userAgent?: string | null; ip?: string | null } = {},
): Promise<{
  token: string;
  expiresAt: Date;
}> {
  const token =
    randomUUID().replace(/-/g, '') + randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + (await sessionTtlMs()));
  await db.insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
    userAgent: meta.userAgent?.slice(0, 300) ?? null,
    ip: meta.ip?.slice(0, 60) ?? null,
    lastSeenAt: new Date(),
  });
  return { token, expiresAt };
}

/** Resolves a session token to its user, pruning expired rows lazily. */
export async function getUserBySessionToken(
  token: string | undefined,
): Promise<SessionUser | null> {
  if (!token) return null;

  const [session] = await db
    .select({
      id: sessions.id,
      userId: sessions.userId,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      email: users.email,
      name: users.name,
      disabledAt: users.disabledAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, hashToken(token)))
    .limit(1);
  if (!session) return null;

  // Disabling an account must take effect at once, not when its sessions expire:
  // drop them and treat the request as unauthenticated.
  if (session.disabledAt) {
    await db.delete(sessions).where(eq(sessions.userId, session.userId));
    return null;
  }

  // Touch the row at most hourly: the list is ordered by "last used", and a
  // write on every request would be a cost with no benefit.
  if (
    !session.lastSeenAt ||
    Date.now() - new Date(session.lastSeenAt).getTime() > 60 * 60 * 1000
  ) {
    await db
      .update(sessions)
      .set({ lastSeenAt: new Date() })
      .where(eq(sessions.id, session.id))
      .catch(() => undefined);
  }

  if (session.expiresAt.getTime() < Date.now()) {
    await db
      .delete(sessions)
      .where(eq(sessions.id, session.id))
      .catch(() => undefined);
    return null;
  }

  return { id: session.userId, email: session.email, name: session.name };
}

export async function deleteSession(token: string | undefined): Promise<void> {
  if (!token) return;
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

/** The current request's session id, for "this device" markers. */
export async function sessionIdForToken(
  token: string | undefined,
): Promise<string | null> {
  if (!token) return null;
  const [row] = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(eq(sessions.tokenHash, hashToken(token)))
    .limit(1);
  return row?.id ?? null;
}
