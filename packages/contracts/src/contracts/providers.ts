import { z } from 'zod';

/**
 * Provider connections as the settings panel sees them.
 *
 * The server resolves inheritance (a role with an empty endpoint reuses the
 * chat connection) and reports what it actually resolved. The browser never
 * re-derives the rules, and never receives key material.
 */
export const providerRoleSchema = z.enum([
  'chat',
  'embeddings',
  'vision',
  'stt',
  'tts',
]);
export type ProviderRole = z.infer<typeof providerRoleSchema>;

export const connectionViewSchema = z.object({
  role: providerRoleSchema,
  label: z.string(),
  /** What the role is for, in one sentence. */
  purpose: z.string(),
  baseUrl: z.string(),
  model: z.string(),
  /** A usable (non-placeholder) key is available for this role. */
  keyConfigured: z.boolean(),
  /** The endpoint came from the chat connection. */
  baseUrlInherited: z.boolean(),
  /** The key came from the chat connection. */
  apiKeyInherited: z.boolean(),
  /** False only when a remote endpoint has no usable key. */
  ready: z.boolean(),
  modelRequired: z.boolean(),
});
export type ConnectionView = z.infer<typeof connectionViewSchema>;

export const connectionsViewSchema = z.object({
  roles: z.array(connectionViewSchema),
  /** False when SETTINGS_SECRET is missing, so keys cannot be saved yet. */
  secretsAvailable: z.boolean(),
});
export type ConnectionsView = z.infer<typeof connectionsViewSchema>;

export const probeFailureSchema = z.enum([
  'auth',
  'plan',
  'model',
  'endpoint',
  'unreachable',
  'unknown',
]);
export type ProbeFailure = z.infer<typeof probeFailureSchema>;

export const probeStepSchema = z.object({
  id: z.enum(['endpoint', 'credential', 'model', 'embedding']),
  label: z.string(),
  ok: z.boolean(),
  detail: z.string().optional(),
  failure: probeFailureSchema.optional(),
});
export type ProbeStep = z.infer<typeof probeStepSchema>;

export const roleProbeSchema = z.object({
  role: providerRoleSchema,
  ok: z.boolean(),
  baseUrl: z.string(),
  model: z.string(),
  steps: z.array(probeStepSchema),
});
export type RoleProbe = z.infer<typeof roleProbeSchema>;
