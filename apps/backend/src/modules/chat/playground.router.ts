import { TRPCError } from '@trpc/server';

import {
  playgroundRunInputSchema,
  type PlaygroundRunResult,
} from '@nexus/contracts';

import { getOpenAIClient } from './openai-client.js';
import { assertChatConfigured } from '../ingestion/embedding.service.js';
import { getSetting, getSettingNumber } from '../settings/settings.service.js';
import { friendlyErrorMessage } from '../../platform/errors.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';

/**
 * The playground.
 *
 * A single raw completion against the configured chat provider: no retrieval, no
 * conversation, nothing stored. It is where a prompt is tuned before it becomes
 * a saved prompt or a persona, so it must send *exactly* the turns the caller
 * wrote — no history assembly, no system prompt of our own beyond the one given.
 */
export const playgroundRouter = t.router({
  run: protectedProcedure
    .input(playgroundRunInputSchema)
    .mutation(async ({ input }): Promise<PlaygroundRunResult> => {
      await assertChatConfigured();
      const model = input.model?.trim() || (await getSetting('openai.model'));
      const temperature =
        input.temperature ?? (await getSettingNumber('openai.temperature'));

      try {
        const client = await getOpenAIClient('chat');
        const completion = await client.chat.completions.create({
          model,
          temperature,
          messages: [
            ...(input.systemPrompt?.trim()
              ? [{ role: 'system' as const, content: input.systemPrompt }]
              : []),
            ...input.messages.map((message) => ({
              role: message.role,
              content: message.content,
            })),
          ],
        });
        const usage = completion.usage;
        return {
          content: completion.choices[0]?.message?.content ?? '',
          model: completion.model ?? model,
          usage: usage
            ? {
                promptTokens: usage.prompt_tokens,
                completionTokens: usage.completion_tokens,
                totalTokens: usage.total_tokens,
              }
            : null,
        };
      } catch (error) {
        // The provider's own message is the useful part; keep it readable.
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: friendlyErrorMessage(error),
        });
      }
    }),
});
