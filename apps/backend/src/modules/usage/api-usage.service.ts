import { db } from '../../platform/db/index.js';
import { apiUsage } from '../../platform/db/schema/index.js';
import { sanitizeForLog } from '../../shared/multer.js';

/**
 * Record what one API call cost.
 *
 * Best-effort: a bookkeeping insert must never fail the answer the caller is
 * waiting for. A missing row is a gap in a report; a failed request is a bug.
 */
export async function recordApiUsage(params: {
  userId: string;
  workspaceId: string | null;
  endpoint: 'ask' | 'chat.completions';
  model?: string | null;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  } | null;
}): Promise<void> {
  if (!params.usage) return;
  try {
    await db.insert(apiUsage).values({
      userId: params.userId,
      workspaceId: params.workspaceId,
      endpoint: params.endpoint,
      model: params.model ?? null,
      promptTokens: params.usage.promptTokens,
      completionTokens: params.usage.completionTokens,
      totalTokens: params.usage.totalTokens,
    });
  } catch (error) {
    console.warn('[usage] could not record API usage:', sanitizeForLog(error));
  }
}
