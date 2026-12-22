import { z } from 'zod';
export const chatRoleSchema = z.enum(['user', 'assistant']);
export type ChatRole = z.infer<typeof chatRoleSchema>;

export const messageKindSchema = z.enum(['answer', 'error']);
export type MessageKind = z.infer<typeof messageKindSchema>;

export const chatHistoryMessageSchema = z.object({
  role: chatRoleSchema,
  content: z.string().min(1).max(8000),
});
export type ChatHistoryMessage = z.infer<typeof chatHistoryMessageSchema>;

export const chatStreamInputSchema = z.object({
  workspaceId: z.string().uuid(),
  message: z.string().min(1).max(4000),
  conversationId: z.string().uuid().optional(),
  // Kept for backward compatibility; the server now builds history from the
  // persisted conversation so client-supplied turns can never be trusted.
  history: z.array(chatHistoryMessageSchema).max(20).default([]),
  /** Re-answer the last user message without inserting a duplicate turn. */
  regenerate: z.boolean().optional(),
  /** Tutor persona id (see chat.personas); falls back to the setting. */
  persona: z.string().max(40).optional(),
  /** Image documents attached to this turn (vision chat). */
  imageDocumentIds: z.array(z.string().uuid()).max(4).optional(),
  /** Instruction preset used when images are attached. */
  visionMode: z.enum(['general', 'art', 'diagram', 'equation']).optional(),
  /**
   * Temporary conversations never touch the database: no conversation row, no
   * message rows, no title. The client then owns the history it sends, which is
   * why `history` is honoured for this mode only — and bounded exactly as here.
   */
  temporary: z.boolean().optional(),
  /** Model override for this turn; falls back to the conversation, then settings. */
  model: z.string().min(1).max(120).optional(),
  /** Reasoning effort, only sent when the provider declares support. */
  reasoningEffort: z.string().min(1).max(24).optional(),
  /**
   * Ground the answer in this topic's sources (default true). `false` is a
   * plain assistant chat: retrieval is skipped entirely, no source list is
   * returned and the prompt drops the citation rules.
   */
  grounded: z.boolean().optional(),
  /**
   * Restrict retrieval to these documents (composer `@` mentions). Ids are
   * intersected with the topic on the server, so an id from another topic
   * matches nothing instead of leaking content.
   */
  documentIds: z.array(z.string().uuid()).max(20).optional(),
  /**
   * Restrict retrieval to evidence lanes. Omitted searches both; `['learner']`
   * is the enforceable "my sources only" switch, `['researched']` searches
   * only sources Nexus researched and the learner approved.
   */
  sourceLanes: z
    .array(z.enum(['learner', 'researched']))
    .min(1)
    .max(2)
    .optional(),
});
export type ChatStreamInput = z.infer<typeof chatStreamInputSchema>;

/** One hit from searching message bodies across every topic the caller can read. */
export const messageSearchHitSchema = z.object({
  messageId: z.string().uuid(),
  conversationId: z.string().uuid(),
  conversationTitle: z.string(),
  workspaceId: z.string().uuid(),
  workspaceName: z.string(),
  role: z.enum(['user', 'assistant']),
  /** Plain-text excerpt around the match, with the provider's markup stripped. */
  snippet: z.string(),
  createdAt: z.string(),
});
export type MessageSearchHit = z.infer<typeof messageSearchHitSchema>;

export const MAX_TAGS_PER_CONVERSATION = 8;
export const MAX_TAG_LENGTH = 24;

/**
 * Normalise a tag list for storage: trim, drop empties, collapse case-insensitive
 * duplicates (keeping the first spelling), cap the count and each length. Pure,
 * because the same rules must apply in the composer and on the server.
 */
export function normalizeTags(input: readonly string[]): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of input) {
    const tag = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_TAG_LENGTH);
    if (tag === '') continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length >= MAX_TAGS_PER_CONVERSATION) break;
  }
  return tags;
}

export const tagsInputSchema = z.object({
  conversationId: z.string().uuid(),
  tags: z.array(z.string().max(60)).max(50),
});

export const tagCountSchema = z.object({
  tag: z.string(),
  conversations: z.number().int().positive(),
});
export type TagCount = z.infer<typeof tagCountSchema>;

export const conversationIdSchema = z.object({
  conversationId: z.string().uuid(),
});

/** Ask for follow-up suggestions under one finished answer. */
export const followUpsInputSchema = z.object({
  conversationId: z.string().uuid(),
  messageId: z.string().uuid(),
});
export interface FollowUpsResult {
  items: string[];
}

export const conversationDTOSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  title: z.string(),
  messageCount: z.number().int().nonnegative(),
  /** Per-conversation overrides; null means "follow the instance setting". */
  model: z.string().nullable().optional(),
  reasoningEffort: z.string().nullable().optional(),
  /** False for a plain chat with no retrieval (#158). */
  grounded: z.boolean(),
  /** Archived conversations stay in the database but out of the history list. */
  archived: z.boolean().optional(),
  /** Free-form tags for cross-topic recall. */
  tags: z.array(z.string()).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ConversationDTO = z.infer<typeof conversationDTOSchema>;

export const sourceSchema = z.object({
  id: z.string().uuid(),
  documentId: z.string().uuid(),
  title: z.string(),
  content: z.string(),
  /** Detected format of the source document (image/pdf/epub/...). */
  fileType: z.string().nullable().optional(),
  /** True when this source came from an image attached to the question. */
  attached: z.boolean().optional(),
  /** The learner's own library or a source Nexus researched and was approved. */
  lane: z.enum(['learner', 'researched']).optional(),
  page: z.number().nullable(),
  pageEnd: z.number().nullable().optional(),
  headingPath: z.array(z.string()).nullable().optional(),
  /** Displayed relevance (vector cosine similarity, 0..1). */
  similarity: z.number().min(0).max(1),
  /** Raw vector similarity before fusion. */
  vectorScore: z.number().min(0).max(1).optional(),
  /** Keyword (full-text rank) contribution, normalized to 0..1. */
  keywordScore: z.number().min(0).optional(),
  /** Reciprocal-rank-fusion score used for ordering. */
  fusedScore: z.number().min(0).optional(),
  /**
   * True when this source is the document's full text rather than a retrieved
   * passage (a scoped question about a short source).
   */
  fullText: z.boolean().optional(),
  /** True when the final answer cited this source by number. */
  cited: z.boolean().optional(),
  /**
   * Stable per-conversation citation number. A document keeps the number it
   * first received in the conversation, and every passage from it shares that
   * number, so "source 3" still means the same document three answers later.
   */
  citationNumber: z.number().int().positive().optional(),
});
export type Source = z.infer<typeof sourceSchema>;

/**
 * What a model can do, as far as its provider is willing to say. `source`
 * records where the knowledge came from, because "no reasoning control" has
 * three very different causes: the model has none, the provider stayed silent,
 * or we only have a curated guess.
 */
export const modelCapabilitySchema = z.object({
  id: z.string(),
  label: z.string().optional(),
  contextWindow: z.number().int().positive().optional(),
  reasoning: z
    .object({
      /** Provider parameter name the effort maps onto. */
      parameter: z.enum(['reasoning_effort', 'reasoning']),
      values: z.array(z.string()).min(1),
      default: z.string().optional(),
    })
    .optional(),
});
export type ModelCapability = z.infer<typeof modelCapabilitySchema>;

export const modelOptionsSchema = z.object({
  models: z.array(modelCapabilitySchema),
  /** Where the capability data came from. */
  source: z.enum(['provider', 'curated', 'unknown']),
});
export type ModelOptions = z.infer<typeof modelOptionsSchema>;

/** Per-conversation overrides (nullable: clearing falls back to settings). */
export const conversationSettingsInputSchema = z.object({
  conversationId: z.string().uuid(),
  model: z.string().min(1).max(120).nullable().optional(),
  reasoningEffort: z.string().min(1).max(24).nullable().optional(),
});
export type ConversationSettingsInput = z.infer<
  typeof conversationSettingsInputSchema
>;

/**
 * Comparing models inside a conversation.
 *
 * One retrieval pass, then the same grounded question to 2-4 models: the sources
 * and their citation numbers are identical across columns, so a difference is a
 * difference in the answer, not in the evidence. Nothing is stored — keeping an
 * answer sends it again through the normal chat path.
 */
export const CHAT_COMPARE_MAX_MODELS = 4;

export const compareAnswersInputSchema = z.object({
  conversationId: conversationIdSchema.optional(),
  workspaceId: z.string().uuid(),
  question: z.string().trim().min(1).max(8000),
  models: z
    .array(z.string().min(1).max(120))
    .min(2)
    .max(CHAT_COMPARE_MAX_MODELS),
  persona: z.string().max(60).optional(),
  sourceLanes: z
    .array(z.enum(['learner', 'researched']))
    .min(1)
    .max(2)
    .optional(),
});
export type CompareAnswersInput = z.infer<typeof compareAnswersInputSchema>;

export const compareAnswersResultSchema = z.object({
  /** One entry per requested model, in request order. */
  results: z.array(
    z.object({
      model: z.string(),
      content: z.string().nullable(),
      error: z.string().nullable(),
    }),
  ),
  /** The evidence every column was given, with its citation numbers. */
  sources: z.array(sourceSchema),
  query: z.string(),
});
export type CompareAnswersResult = z.infer<typeof compareAnswersResultSchema>;
