import { z } from 'zod';

/**
 * The OpenAI-compatible chat surface.
 *
 * Integrations already speak `/v1/chat/completions`; this is the shape they
 * send and expect, so an existing client can point at Nexus and get grounded
 * answers from a topic. Nexus-specific extras ride in a `nexus` object that
 * standard clients ignore.
 */
export const openAiChatMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string().max(32000),
});
export type OpenAiChatMessage = z.infer<typeof openAiChatMessageSchema>;

export const openAiChatRequestSchema = z.object({
  /**
   * `topic:<workspaceId>` selects the topic and uses the instance model; any
   * other value is passed to the provider. `X-Nexus-Topic` overrides it.
   */
  model: z.string().max(200).optional(),
  messages: z.array(openAiChatMessageSchema).min(1).max(50),
  stream: z.boolean().optional(),
});
export type OpenAiChatRequest = z.infer<typeof openAiChatRequestSchema>;

/**
 * The topic an OpenAI-shaped request is about: the `X-Nexus-Topic` header, or a
 * `topic:<uuid>` model name. Null when the request names neither.
 */
export function resolveTopicFromRequest(
  model: string | undefined,
  topicHeader: string | undefined,
): { topicId: string | null; model: string | undefined } {
  const header = topicHeader?.trim();
  if (header) return { topicId: header, model };
  const match = /^topic:([0-9a-f-]{36})$/i.exec(model?.trim() ?? '');
  if (match) return { topicId: match[1] ?? null, model: undefined };
  return { topicId: null, model };
}

/** The question and history a chat request carries. */
export function splitChatRequest(messages: readonly OpenAiChatMessage[]): {
  systemPrompt: string | undefined;
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
} {
  const systemPrompt = messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content.trim())
    .filter((content) => content !== '')
    .join('\n\n');
  const turns = messages.filter(
    (message): message is OpenAiChatMessage & { role: 'user' | 'assistant' } =>
      message.role !== 'system',
  );
  const lastUserIndex = turns.map((turn) => turn.role).lastIndexOf('user');
  const question =
    lastUserIndex === -1 ? '' : (turns[lastUserIndex]?.content ?? '');
  return {
    systemPrompt: systemPrompt === '' ? undefined : systemPrompt,
    question,
    history: turns
      .slice(0, Math.max(lastUserIndex, 0))
      .map((turn) => ({ role: turn.role, content: turn.content })),
  };
}
