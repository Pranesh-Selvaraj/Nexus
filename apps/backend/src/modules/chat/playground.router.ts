import { TRPCError } from '@trpc/server';

import {
  normalizeModels,
  playgroundCompareInputSchema,
  playgroundRunInputSchema,
  type PlaygroundCompareResult,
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
 * Raw completions against the configured chat provider: no retrieval, no
 * conversation, nothing stored. It is where a prompt is tuned — and where two
 * models are compared on the *same* turns — before either becomes a saved prompt
 * or a persona.
 */

/** One raw completion with the caller's exact turns. */
async function complete(params: {
  model: string;
  systemPrompt?: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  temperature: number;
}): Promise<PlaygroundRunResult> {
  const client = await getOpenAIClient('chat');
  const completion = await client.chat.completions.create({
    model: params.model,
    temperature: params.temperature,
    messages: [
      ...(params.systemPrompt?.trim()
        ? [{ role: 'system' as const, content: params.systemPrompt }]
        : []),
      ...params.messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
    ],
  });
  const usage = completion.usage;
  return {
    content: completion.choices[0]?.message?.content ?? '',
    model: completion.model ?? params.model,
    usage: usage
      ? {
          promptTokens: usage.prompt_tokens,
          completionTokens: usage.completion_tokens,
          totalTokens: usage.total_tokens,
        }
      : null,
  };
}

export const playgroundRouter = t.router({
  run: protectedProcedure
    .input(playgroundRunInputSchema)
    .mutation(async ({ input }): Promise<PlaygroundRunResult> => {
      await assertChatConfigured();
      const model = input.model?.trim() || (await getSetting('openai.model'));
      try {
        return await complete({
          model,
          systemPrompt: input.systemPrompt,
          messages: input.messages,
          temperature:
            input.temperature ?? (await getSettingNumber('openai.temperature')),
        });
      } catch (error) {
        // The provider's own message is the useful part; keep it readable.
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: friendlyErrorMessage(error),
        });
      }
    }),

  /**
   * The same turns sent to several models at once.
   *
   * One model failing must not hide the others, so each call settles
   * independently and its failure is reported in that entry. The answers are
   * presented side by side; nothing is ranked or merged automatically.
   */
  compare: protectedProcedure
    .input(playgroundCompareInputSchema)
    .mutation(async ({ input }): Promise<PlaygroundCompareResult> => {
      await assertChatConfigured();
      const models = normalizeModels(input.models);
      if (models.length < 2) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Comparing needs at least two different models',
        });
      }
      const temperature =
        input.temperature ?? (await getSettingNumber('openai.temperature'));

      const settled = await Promise.allSettled(
        models.map((model) =>
          complete({
            model,
            systemPrompt: input.systemPrompt,
            messages: input.messages,
            temperature,
          }),
        ),
      );
      return {
        results: settled.map((outcome, index) => {
          const requested = models[index] ?? 'unknown';
          if (outcome.status === 'fulfilled') {
            return {
              model: outcome.value.model,
              content: outcome.value.content,
              usage: outcome.value.usage,
              error: null,
            };
          }
          return {
            model: requested,
            content: null,
            usage: null,
            error: friendlyErrorMessage(outcome.reason),
          };
        }),
      };
    }),
});
