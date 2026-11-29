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
