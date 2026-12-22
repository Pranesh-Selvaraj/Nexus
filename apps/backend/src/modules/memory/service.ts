import { desc, eq } from 'drizzle-orm';

import { db } from '../../platform/db/index.js';
import { memories } from '../../platform/db/schema/index.js';

/** How many memories one account may keep; enough for a profile, not a diary. */
export const MAX_MEMORIES = 50;
/** How many go into a prompt, newest first, and the character budget for them. */
const PROMPT_MEMORIES = 20;
const PROMPT_CHARS = 2000;

/**
 * Format memories into the block appended to a chat system prompt. Pure so the
 * budget and the "newest first, at most 20" rules are unit-tested without a DB.
 */
export function buildMemoryBlock(contents: readonly string[]): string {
  const lines: string[] = [];
  let used = 0;
  for (const raw of contents.slice(0, PROMPT_MEMORIES)) {
    const content = raw.replace(/\s+/g, ' ').trim();
    if (!content) continue;
    if (used + content.length > PROMPT_CHARS) break;
    used += content.length;
    lines.push(`- ${content}`);
  }
  if (lines.length === 0) return '';
  return [
    'Things the learner asked you to remember about them (use when relevant; do not recite the list unless asked):',
    ...lines,
  ].join('\n');
}

/**
 * The memory block for one user, or an empty string when the account has none.
 * Personal: it reads only this user's rows, and a prompt never carries somebody
 * else's memories even in a shared topic.
 */
export async function memoryPromptBlock(userId: string): Promise<string> {
  const rows = await db
    .select({ content: memories.content })
    .from(memories)
    .where(eq(memories.userId, userId))
    .orderBy(desc(memories.createdAt))
    .limit(PROMPT_MEMORIES);
  return buildMemoryBlock(rows.map((row) => row.content));
}
