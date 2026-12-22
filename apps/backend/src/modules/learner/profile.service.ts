import { and, eq } from 'drizzle-orm';

import {
  PROACTIVE_DEFAULTS,
  TUTOR_SESSION_MINUTES,
  type TutorProactiveSettings,
  type TutorSessionMinutes,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { learnerProfiles, topicGoals } from '../../platform/db/schema/index.js';
import { ApiError } from '../../platform/errors.js';
import { isValidTimeZone } from '../tutor/cadence.js';

export const DEFAULT_SESSION_MINUTES: TutorSessionMinutes = 15;

function asSessionMinutes(value: unknown): TutorSessionMinutes {
  return (TUTOR_SESSION_MINUTES as readonly number[]).includes(Number(value))
    ? (Number(value) as TutorSessionMinutes)
    : DEFAULT_SESSION_MINUTES;
}

/** The caller's pacing preference; a missing row means the default, not a write. */
export async function getSessionMinutes(
  userId: string,
): Promise<TutorSessionMinutes> {
  const [row] = await db
    .select({ sessionMinutes: learnerProfiles.sessionMinutes })
    .from(learnerProfiles)
    .where(eq(learnerProfiles.userId, userId))
    .limit(1);
  return asSessionMinutes(row?.sessionMinutes);
}

export async function setSessionMinutes(
  userId: string,
  minutes: TutorSessionMinutes,
): Promise<TutorSessionMinutes> {
  const now = new Date();
  await db
    .insert(learnerProfiles)
    .values({ userId, sessionMinutes: minutes, updatedAt: now })
    .onConflictDoUpdate({
      target: learnerProfiles.userId,
      set: { sessionMinutes: minutes, updatedAt: now },
    });
  return minutes;
}

/** The caller's proactive cadence preferences; missing row means defaults. */
export async function getProactiveSettings(
  userId: string,
): Promise<TutorProactiveSettings> {
  const [row] = await db
    .select({
      enabled: learnerProfiles.proactiveEnabled,
      dailyCap: learnerProfiles.proactiveDailyCap,
      quietStartMinute: learnerProfiles.quietStartMinute,
      quietEndMinute: learnerProfiles.quietEndMinute,
      timezone: learnerProfiles.timezone,
    })
    .from(learnerProfiles)
    .where(eq(learnerProfiles.userId, userId))
    .limit(1);
  if (!row) return { ...PROACTIVE_DEFAULTS };
  return {
    enabled: row.enabled,
    dailyCap: Math.min(3, Math.max(1, row.dailyCap)),
    quietStartMinute: Math.min(1439, Math.max(0, row.quietStartMinute)),
    quietEndMinute: Math.min(1439, Math.max(0, row.quietEndMinute)),
    timezone: isValidTimeZone(row.timezone) ? row.timezone : 'UTC',
  };
}

export async function setProactiveSettings(
  userId: string,
  settings: TutorProactiveSettings,
): Promise<TutorProactiveSettings> {
  if (!isValidTimeZone(settings.timezone)) {
    throw new ApiError(`Unknown time zone: ${settings.timezone}`, 400);
  }
  const now = new Date();
  await db
    .insert(learnerProfiles)
    .values({
      userId,
      proactiveEnabled: settings.enabled,
      proactiveDailyCap: settings.dailyCap,
      quietStartMinute: settings.quietStartMinute,
      quietEndMinute: settings.quietEndMinute,
      timezone: settings.timezone,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: learnerProfiles.userId,
      set: {
        proactiveEnabled: settings.enabled,
        proactiveDailyCap: settings.dailyCap,
        quietStartMinute: settings.quietStartMinute,
        quietEndMinute: settings.quietEndMinute,
        timezone: settings.timezone,
        updatedAt: now,
      },
    });
  return settings;
}

/** This member's goal for one topic, or null when they have not set one. */
export async function getTopicGoal(
  userId: string,
  workspaceId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ goal: topicGoals.goal })
    .from(topicGoals)
    .where(
      and(
        eq(topicGoals.workspaceId, workspaceId),
        eq(topicGoals.userId, userId),
      ),
    )
    .limit(1);
  return row?.goal ?? null;
}

/**
 * Set or clear this member's goal for a topic. Goals are personal: a reader in
 * a shared topic can set their own without edit rights on the shared content.
 */
export async function setTopicGoal(
  userId: string,
  workspaceId: string,
  goal: string | null,
): Promise<string | null> {
  const cleaned = goal?.replace(/\s+/g, ' ').trim() ?? '';
  if (cleaned.length === 0) {
    await db
      .delete(topicGoals)
      .where(
        and(
          eq(topicGoals.workspaceId, workspaceId),
          eq(topicGoals.userId, userId),
        ),
      );
    return null;
  }
  const now = new Date();
  await db
    .insert(topicGoals)
    .values({ workspaceId, userId, goal: cleaned, updatedAt: now })
    .onConflictDoUpdate({
      target: [topicGoals.workspaceId, topicGoals.userId],
      set: { goal: cleaned, updatedAt: now },
    });
  return cleaned;
}
