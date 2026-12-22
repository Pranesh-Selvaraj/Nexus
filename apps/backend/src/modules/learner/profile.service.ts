import { and, eq } from 'drizzle-orm';

import {
  TUTOR_SESSION_MINUTES,
  type TutorSessionMinutes,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { learnerProfiles, topicGoals } from '../../platform/db/schema/index.js';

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
