import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import {
  isInstanceOwner,
  ownerProcedure,
  protectedProcedure,
  t,
} from '../../platform/auth/context.js';
import { settingsSecretFromFile } from './secret-key.js';
import {
  assertSecretsAvailable,
  encryptionKeyConfigured,
  isSecretSetting,
  listSettings,
  updateSetting,
  updateSettings,
} from './settings.service.js';
import type { SettingView } from './settings.service.js';
import { getSetting } from './settings.service.js';
import { getProviderConfig } from '../chat/openai-client.js';
import { friendlyErrorMessage } from '../../platform/errors.js';
import {
  baseUrlEndpointPath,
  isLoopbackProviderUrl,
  suggestBaseUrl,
} from '../../shared/provider-url.js';
import {
  PROVIDER_ROLES,
  resolveConnection,
  ROLE_SPECS,
  type ProviderRole,
  type ResolvedConnection,
} from './providers.js';
import type {
  ConnectionsView,
  RoleProbe as RoleProbeView,
} from '@nexus/contracts';
import {
  probeClient,
  providerLabel,
  runRoleProbe,
  type RoleProbeResult,
} from './probe.js';

/**
 * Resolve one role's effective connection from the settings registry. Roles
 * that inherit the chat connection borrow its base URL, key and (when unset)
 * its model, which is what the UI promises with "empty means use the chat
 * provider".
 */
async function readConnection(role: ProviderRole): Promise<ResolvedConnection> {
  const spec = ROLE_SPECS[role];
  const [chatApiKey, chatBaseUrl, chatModel, apiKey, baseUrl, model] =
    await Promise.all([
      getSetting('openai.apiKey'),
      getSetting('openai.baseUrl'),
      getSetting('openai.model'),
      getSetting(spec.apiKey),
      getSetting(spec.baseUrl),
      getSetting(spec.model),
    ]);
  return resolveConnection(spec, {
    chat: { apiKey: chatApiKey, baseUrl: chatBaseUrl, model: chatModel },
    apiKey,
    baseUrl,
    model,
  });
}

/** One readable sentence for a failed probe, used by the single-step callers. */
function describeProbe(role: ProviderRole, result: RoleProbeResult): string {
  const spec = ROLE_SPECS[role];
  const failed = result.steps.find((step) => !step.ok);
  if (!failed) return `${spec.label} verified at ${result.baseUrl}.`;
  return `${spec.label} check failed at ${result.baseUrl}: ${failed.detail ?? 'unknown error'}`;
}

const settingKeySchema = z.object({ key: z.string().min(1).max(64) });

const settingValuesSchema = z.record(
  z.string().min(1).max(64),
  z.string().max(4000),
);

/** True when the batch contains a non-empty value for a secret setting. */
function touchesSecrets(values: Record<string, string>): boolean {
  return Object.entries(values).some(
    ([key, value]) => value !== '' && isSecretSetting(key),
  );
}

function errMessage(err: unknown): string {
  return friendlyErrorMessage(err);
}

/** Clear hint when a base URL already contains an endpoint path. */
function endpointPathHint(baseUrl: string): string | null {
  const path = baseUrlEndpointPath(baseUrl);
  if (!path) return null;
  return `the base URL ends with ${path} — Nexus appends the API paths (e.g. /chat/completions, /models) itself, set it to ${suggestBaseUrl(baseUrl)}`;
}

export const settingsRouter = t.router({
  /** All settings with metadata (secrets masked) for the settings panel. */
  list: protectedProcedure.query(async (): Promise<SettingView[]> => {
    return listSettings();
  }),

  /**
   * What this account may do here. Instance settings are owner-only (they hold
   * provider keys and deployment limits); the UI reads this instead of offering
   * buttons the server will reject.
   */
  permissions: protectedProcedure.query(({ ctx }) => ({
    canEditInstance: isInstanceOwner(ctx.user),
    /**
     * True when the encryption key was generated on this instance rather than
     * supplied through SETTINGS_SECRET, so the panel can say where it lives.
     */
    secretsKeyFromFile: settingsSecretFromFile(),
  })),

  /**
   * Update a single setting. An empty value resets it to the default
   * (env var or registry default). Secret keys require SETTINGS_SECRET.
   */
  update: ownerProcedure
    .input(
      settingKeySchema.extend({
        value: z.string().max(4000),
      }),
    )
    .mutation(async ({ input }): Promise<SettingView> => {
      const defs = await listSettings();
      const def = defs.find((s) => s.key === input.key);
      if (!def) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `Unknown setting: ${input.key}`,
        });
      }
      if (def.def.type === 'secret' && input.value !== '') {
        try {
          assertSecretsAvailable();
        } catch (err) {
          if (err instanceof Error) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
          }
          throw err;
        }
      }
      try {
        return await updateSetting(input.key, input.value);
      } catch (err) {
        if (err instanceof Error) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
        }
        throw err;
      }
    }),

  /**
   * Update several settings in one validated batch. The UI uses this so
   * cross-field invariants (chunk overlap < chunk size) are checked against
   * the final state rather than per-field save order.
   */
  updateMany: ownerProcedure
    .input(z.object({ values: settingValuesSchema }))
    .mutation(async ({ input }): Promise<SettingView[]> => {
      if (touchesSecrets(input.values)) {
        try {
          assertSecretsAvailable();
        } catch (err) {
          if (err instanceof Error) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
          }
          throw err;
        }
      }
      try {
        return await updateSettings(input.values);
      } catch (err) {
        if (err instanceof Error) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
        }
        throw err;
      }
    }),

  /**
   * List models served by the configured chat provider (OpenAI-compatible
   * `GET {baseUrl}/models`). Returns ids for the settings panel.
   *
   * Optional overrides let the setup wizard probe an endpoint *before* saving
   * it, so a wrong URL fails while the user is still looking at the field. They
   * are owner-only: they make the server call an arbitrary URL with an arbitrary
   * key, which is a credential-spending action.
   */
  listModels: protectedProcedure
    .input(
      z
        .object({
          baseUrl: z.string().max(500).optional(),
          apiKey: z.string().max(4000).optional(),
        })
        .optional(),
    )
    .mutation(
      async ({
        ctx,
        input,
      }): Promise<{ models: string[]; error: string | null }> => {
        if (
          (input?.baseUrl !== undefined || input?.apiKey !== undefined) &&
          !isInstanceOwner(ctx.user)
        ) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Only the instance owner can probe a draft endpoint',
          });
        }
        const saved = await getProviderConfig('chat');
        const config = {
          baseUrl: input?.baseUrl?.trim() ?? saved.baseUrl,
          apiKey: input?.apiKey?.trim() || saved.apiKey,
        };
        const hint = endpointPathHint(config.baseUrl);
        try {
          const client = probeClient(config);
          const list = await client.models.list();
          return {
            models: list.data.map((m) => m.id).sort(),
            error: null,
          };
        } catch (err) {
          return {
            models: [],
            error: `Could not reach ${providerLabel(config.baseUrl)}: ${errMessage(err)}${hint ? ` (${hint})` : ''}`,
          };
        }
      },
    ),

  /**
   * List models served by the embedding provider (dedicated embedding
   * settings, falling back to the main provider).
   */
  listEmbeddingModels: protectedProcedure.mutation(
    async (): Promise<{ models: string[]; error: string | null }> => {
      const config = await getProviderConfig('embedding');
      const hint = endpointPathHint(config.baseUrl);
      try {
        const client = probeClient(config);
        const list = await client.models.list();
        return {
          models: list.data.map((m) => m.id).sort(),
          error: null,
        };
      } catch (err) {
        return {
          models: [],
          error: `Could not reach ${providerLabel(config.baseUrl)}: ${errMessage(err)}${hint ? ` (${hint})` : ''}`,
        };
      }
    },
  ),

  /**
   * Validate the effective provider configuration end to end:
   *
   *   1. chat endpoint  - reachable (models) + authenticated with the
   *      configured chat model (tiny completion)
   *   2. embedding endpoint - real embedding request against the effective
   *      embedding provider, verifying the returned vector dimensions
   *
   * Every check targets the configured base URLs, so non-OpenAI providers
   * (OpenCode Zen, OpenRouter, Ollama, ...) are tested correctly.
   */
  /**
   * Every provider role with what the instance actually resolved: endpoint,
   * model, whether a key is available (never the key itself) and whether that
   * key/endpoint is inherited from the chat connection.
   *
   * The panel renders this instead of re-deriving the rules in the browser.
   */
  connections: protectedProcedure.query(async (): Promise<ConnectionsView> => {
    const roles = await Promise.all(
      PROVIDER_ROLES.map(async (role) => {
        const conn = await readConnection(role);
        const spec = ROLE_SPECS[role];
        return {
          role,
          label: spec.label,
          purpose: spec.purpose,
          baseUrl: conn.baseUrl,
          model: conn.model,
          keyConfigured: conn.keyConfigured,
          baseUrlInherited: conn.baseUrlInherited,
          apiKeyInherited: conn.apiKeyInherited,
          /** A remote endpoint with no key can never work. */
          ready: conn.keyConfigured || isLoopbackProviderUrl(conn.baseUrl),
          modelRequired: role !== 'chat',
        };
      }),
    );
    return {
      roles,
      secretsAvailable: encryptionKeyConfigured(),
    };
  }),

  /**
   * Probe one role end to end and return the steps, not a single opaque
   * message: which endpoint answered, whether the credential was accepted and
   * whether the configured model is actually served.
   */
  testRole: ownerProcedure
    .input(z.object({ role: z.enum(PROVIDER_ROLES) }))
    .mutation(async ({ input }): Promise<RoleProbeView> => {
      const conn = await readConnection(input.role);
      const misconfigured = endpointPathHint(conn.baseUrl);
      if (misconfigured) {
        return {
          role: input.role,
          ok: false,
          baseUrl: providerLabel(conn.baseUrl),
          model: conn.model,
          steps: [
            {
              id: 'endpoint',
              label: 'Base URL',
              ok: false,
              failure: 'endpoint',
              detail: `The base URL ends with an endpoint path — ${misconfigured} and save.`,
            },
          ],
        };
      }
      return runRoleProbe(input.role, conn);
    }),

  /**
   * Validate the whole provider configuration (chat + embeddings), kept as one
   * call for the single "Test connection" affordance and for scripts.
   */
  testOpenAI: protectedProcedure.mutation(
    async (): Promise<{ ok: boolean; message: string }> => {
      const chat = await readConnection('chat');
      const chatHint = endpointPathHint(chat.baseUrl);
      if (chatHint) {
        return {
          ok: false,
          message: `API base URL misconfigured: ${chatHint} and save.`,
        };
      }
      const chatProbe = await runRoleProbe('chat', chat);
      if (!chatProbe.ok) {
        return { ok: false, message: describeProbe('chat', chatProbe) };
      }

      const embedding = await readConnection('embeddings');
      const embeddingHint = endpointPathHint(embedding.baseUrl);
      if (embeddingHint) {
        return {
          ok: false,
          message: `Embedding base URL misconfigured: ${embeddingHint} and save.`,
        };
      }
      const embeddingProbe = await runRoleProbe('embeddings', embedding);
      if (!embeddingProbe.ok) {
        return {
          ok: false,
          message: describeProbe('embeddings', embeddingProbe),
        };
      }

      return {
        ok: true,
        message:
          chatProbe.baseUrl === embeddingProbe.baseUrl
            ? `Connected to ${chatProbe.baseUrl} - chat and embeddings verified.`
            : `Chat verified at ${chatProbe.baseUrl}; embeddings verified at ${embeddingProbe.baseUrl}.`,
      };
    },
  ),
});
