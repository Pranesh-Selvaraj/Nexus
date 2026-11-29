import { z } from 'zod';
export const workspacePlanSchema = z.object({
  title: z.string(),
  steps: z.array(z.string()),
});
export type WorkspacePlan = z.infer<typeof workspacePlanSchema>;

export const workspaceRoleSchema = z.enum(['owner', 'editor', 'reader']);
export type WorkspaceRole = z.infer<typeof workspaceRoleSchema>;

export const workspaceMemberSchema = z.object({
  userId: z.string().uuid(),
  email: z.string(),
  name: z.string().nullable(),
  role: workspaceRoleSchema,
  createdAt: z.string(),
});
export type WorkspaceMemberDTO = z.infer<typeof workspaceMemberSchema>;

export const addWorkspaceMemberInputSchema = z.object({
  workspaceId: z.string().uuid(),
  email: z.string().trim().email().max(200),
  role: z.enum(['editor', 'reader']),
});
export type AddWorkspaceMemberInput = z.infer<
  typeof addWorkspaceMemberInputSchema
>;

export const updateWorkspaceMemberInputSchema = z.object({
  workspaceId: z.string().uuid(),
  userId: z.string().uuid(),
  role: z.enum(['editor', 'reader']),
});

export const removeWorkspaceMemberInputSchema = z.object({
  workspaceId: z.string().uuid(),
  userId: z.string().uuid(),
});

/**
 * What a topic *is*. The kind decides which features exist for it: a Python
 * topic has no pronunciation drills, a language topic has no CEFR-free zone.
 * Chosen when the topic is created and changeable by its owner (issue #150).
 */
export const topicKindSchema = z.enum([
  'language',
  'technology',
  'science',
  'art',
  'music',
  'general',
]);
export type TopicKind = z.infer<typeof topicKindSchema>;

/**
 * Feature set for one kind. One source of truth: the server refuses an endpoint
 * a kind does not have, and the UI does not render it, from the same map.
 *
 * `chat`, `practice` and `notes` are on for every kind — grounded questions,
 * spaced repetition and writing things down are the product, not a specialty.
 * The rest are genuinely language-specific: a vocabulary miner or a CEFR
 * estimate has no meaning for a music-theory topic.
 */
export const topicCapabilitiesSchema = z.object({
  /** Ask grounded questions with citations. */
  chat: z.boolean(),
  /** Flashcards, quizzes, studio artifacts and review scheduling. */
  practice: z.boolean(),
  /** Notes and highlights. */
  notes: z.boolean(),
  /** Read an answer aloud (TTS) — useful for every subject. */
  readAloud: z.boolean(),
  /** Push-to-talk tutor with spoken corrections. */
  voiceTutor: z.boolean(),
  /** Word mining into a vocabulary list. */
  vocabulary: z.boolean(),
  /** Speech-to-text drills. */
  dictation: z.boolean(),
  /** Pronunciation scoring. */
  pronunciation: z.boolean(),
  /** CEFR level estimate and progress. */
  cefr: z.boolean(),
});
export type TopicCapabilities = z.infer<typeof topicCapabilitiesSchema>;

const BASE: TopicCapabilities = {
  chat: true,
  practice: true,
  notes: true,
  readAloud: true,
  voiceTutor: false,
  vocabulary: false,
  dictation: false,
  pronunciation: false,
  cefr: false,
};

export const TOPIC_CAPABILITIES: Record<TopicKind, TopicCapabilities> = {
  language: {
    ...BASE,
    voiceTutor: true,
    vocabulary: true,
    dictation: true,
    pronunciation: true,
    cefr: true,
  },
  technology: BASE,
  science: BASE,
  art: BASE,
  music: BASE,
  general: BASE,
};

/** Capabilities for a kind, tolerant of an unknown stored value. */
export function capabilitiesForKind(
  kind: string | null | undefined,
): TopicCapabilities {
  return (
    TOPIC_CAPABILITIES[(kind ?? 'general') as TopicKind] ??
    TOPIC_CAPABILITIES.general
  );
}

/** Human labels for the picker, in the interface's language-neutral order. */
export const TOPIC_KIND_LABELS: Record<
  TopicKind,
  { label: string; hint: string }
> = {
  language: {
    label: 'Language',
    hint: 'Vocabulary, dictation, pronunciation and CEFR progress',
  },
  technology: {
    label: 'Technology',
    hint: 'Code, systems and tooling — chat, practice and notes',
  },
  science: {
    label: 'Science',
    hint: 'Papers, textbooks and concepts — chat, practice and notes',
  },
  art: {
    label: 'Art',
    hint: 'Looking practice and visual analysis — chat, practice and notes',
  },
  music: {
    label: 'Music',
    hint: 'Theory, listening and scores — chat, practice and notes',
  },
  general: {
    label: 'General',
    hint: 'Anything else — chat, practice and notes',
  },
};

export const workspaceMetadataSchema = z.object({
  packId: z.string().optional(),
  icon: z.string().optional(),
  personaId: z.string().optional(),
  starterPrompts: z.array(z.string()).optional(),
  plan: workspacePlanSchema.optional(),
});
export type WorkspaceMetadata = z.infer<typeof workspaceMetadataSchema>;

export const workspaceDTOSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  /** What this topic is; decides which features exist for it. */
  kind: topicKindSchema,
  /** Derived from `kind` on the server, so a client cannot drift. */
  capabilities: topicCapabilitiesSchema,
  documentCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  /** Present for topics installed from a domain pack. */
  metadata: workspaceMetadataSchema.nullable().optional(),
  /** The caller's role in this workspace. */
  role: workspaceRoleSchema.optional(),
});
export type WorkspaceDTO = z.infer<typeof workspaceDTOSchema>;

export const createWorkspaceInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240).optional(),
  /** Defaults to `general`; the picker asks, the API does not guess a subject. */
  kind: topicKindSchema.default('general'),
});

export const setWorkspaceKindInputSchema = z.object({
  workspaceId: z.string().uuid(),
  kind: topicKindSchema,
});
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceInputSchema>;

export const updateWorkspaceInputSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(240).optional(),
});
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceInputSchema>;

export const workspaceIdSchema = z.object({
  workspaceId: z.string().uuid(),
});

/**
 * Personal sidebar folders (issue #137). Filing is per user: the topic is
 * shared, the place you keep it is not.
 */
export const folderSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  position: z.number().int(),
  /** Topics filed here by the current user. */
  workspaceIds: z.array(z.string().uuid()),
});
export type FolderDTO = z.infer<typeof folderSchema>;

export const folderNameSchema = z.object({
  name: z.string().trim().min(1).max(60),
});

export const folderIdSchema = z.object({ folderId: z.string().uuid() });

export const assignFolderInputSchema = z.object({
  workspaceId: z.string().uuid(),
  /** `null` files the topic back under "No folder". */
  folderId: z.string().uuid().nullable(),
});

/**
 * Automations (issue #139): "when this happens, do that" inside a topic.
 * Fixed trigger and action sets, validated here rather than in the UI, so an
 * unknown combination cannot reach the runner.
 */
export const automationTriggerSchema = z.enum([
  'document.indexed',
  'document.failed',
  'note.created',
]);
export type AutomationTrigger = z.infer<typeof automationTriggerSchema>;

export const automationActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('note.append'),
    /** Appended to the note with this title, created on first use. */
    noteTitle: z.string().trim().min(1).max(120),
    text: z.string().trim().min(1).max(500),
  }),
  z.object({
    type: z.literal('webhook.deliver'),
    url: z.string().url().max(2048),
    /** Signs the body with HMAC-SHA256 when present. */
    secret: z.string().min(8).max(128).optional(),
  }),
]);
export type AutomationAction = z.infer<typeof automationActionSchema>;

export const automationSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  name: z.string(),
  enabled: z.boolean(),
  trigger: automationTriggerSchema,
  action: automationActionSchema,
  lastRunAt: z.string().nullable(),
  createdAt: z.string(),
});
export type AutomationDTO = z.infer<typeof automationSchema>;

export const createAutomationInputSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(1).max(80),
  trigger: automationTriggerSchema,
  action: automationActionSchema,
});
export type CreateAutomationInput = z.infer<typeof createAutomationInputSchema>;

export const automationIdSchema = z.object({ automationId: z.string().uuid() });

export const automationRunSchema = z.object({
  id: z.string().uuid(),
  trigger: automationTriggerSchema,
  status: z.enum(['ok', 'failed']),
  detail: z.string().nullable(),
  createdAt: z.string(),
});
export type AutomationRunDTO = z.infer<typeof automationRunSchema>;
