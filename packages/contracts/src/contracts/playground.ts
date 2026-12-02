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

/** Comparing answers: the same turns sent to several models at once. */
export const PLAYGROUND_MAX_MODELS = 4;

export const playgroundCompareInputSchema = playgroundRunInputSchema
  .omit({
    model: true,
  })
  .extend({
    models: z
      .array(z.string().min(1).max(120))
      .min(2)
      .max(PLAYGROUND_MAX_MODELS),
  });
export type PlaygroundCompareInput = z.infer<
  typeof playgroundCompareInputSchema
>;

export const playgroundCompareResultSchema = z.object({
  /**
   * One entry per requested model, in request order. A failed model carries
   * `error` instead of `content`, so one bad model cannot hide the others.
   */
  results: z.array(
    z.object({
      model: z.string(),
      content: z.string().nullable(),
      usage: playgroundRunResultSchema.shape.usage,
      error: z.string().nullable(),
    }),
  ),
});
export type PlaygroundCompareResult = z.infer<
  typeof playgroundCompareResultSchema
>;

/** Trimmed, de-duplicated model names, in request order. */
export function normalizeModels(models: readonly string[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of models) {
    const model = raw.trim();
    if (model === '' || seen.has(model)) continue;
    seen.add(model);
    names.push(model);
    if (names.length >= PLAYGROUND_MAX_MODELS) break;
  }
  return names;
}
