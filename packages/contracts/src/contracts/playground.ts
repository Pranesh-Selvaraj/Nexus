import { z } from 'zod';

/**
 * The playground: a raw completion with no retrieval and no persistence.
 *
 * It exists to tune a prompt before it becomes a saved prompt or a persona —
 * send the exact turns you mean, see the answer, then save the instruction.
 */
export const PLAYGROUND_MAX_TURNS = 20;
export const PLAYGROUND_MAX_MESSAGE_CHARS = 8000;

export const playgroundMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(PLAYGROUND_MAX_MESSAGE_CHARS),
});
export type PlaygroundMessage = z.infer<typeof playgroundMessageSchema>;

export const playgroundRunInputSchema = z.object({
  systemPrompt: z.string().max(PLAYGROUND_MAX_MESSAGE_CHARS).optional(),
  messages: z.array(playgroundMessageSchema).min(1).max(PLAYGROUND_MAX_TURNS),
  /** Overrides the chat model for this run only. */
  model: z.string().min(1).max(120).optional(),
  /** Sampling temperature; omitted means the configured default. */
  temperature: z.number().min(0).max(2).optional(),
});
export type PlaygroundRunInput = z.infer<typeof playgroundRunInputSchema>;

export const playgroundRunResultSchema = z.object({
  content: z.string(),
  model: z.string(),
  usage: z
    .object({
      promptTokens: z.number().int().nonnegative(),
      completionTokens: z.number().int().nonnegative(),
      totalTokens: z.number().int().nonnegative(),
    })
    .nullable(),
});
export type PlaygroundRunResult = z.infer<typeof playgroundRunResultSchema>;
