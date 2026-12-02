import OpenAI from 'openai';

import { friendlyErrorMessage } from '../../platform/errors.js';
import {
  embeddingsBaseUrlFor,
  isLoopbackProviderUrl,
} from '../../shared/provider-url.js';
import {
  embedText,
  getEmbeddingDimensions,
} from '../ingestion/embedding.service.js';
import { defaultProviderHeaders } from '../chat/openai-client.js';
import type { ProviderConfig } from '../chat/openai-client.js';
import {
  providerFailure,
  type ProviderFailure,
  type ProviderRole,
  type ResolvedConnection,
  ROLE_SPECS,
} from './providers.js';

/**
 * One probe = one ordered list of steps, so the settings panel can say *which*
 * part of a connection failed instead of collapsing everything into "invalid
 * credential". A step is a claim Nexus verified, not a guess.
 */
export interface ProbeStep {
  id: 'endpoint' | 'credential' | 'model' | 'embedding';
  label: string;
  ok: boolean;
  /** Why it failed, in the user's terms. */
  detail?: string;
  /** Machine-readable cause for the UI to pick an icon/action. */
  failure?: ProviderFailure;
}

export interface RoleProbeResult {
  role: ProviderRole;
  ok: boolean;
  steps: ProbeStep[];
  /** Effective endpoint the probe talked to. */
  baseUrl: string;
  model: string;
}

/** Short timeout + one retry: panel probes must stay snappy while surviving DNS blips. */
const PROBE_TIMEOUT_MS = 15_000;

export function probeClient(config: ProviderConfig): OpenAI {
  return new OpenAI({
    apiKey: config.apiKey || 'local',
    baseURL: config.baseUrl || undefined,
    defaultHeaders: defaultProviderHeaders(),
    timeout: PROBE_TIMEOUT_MS,
    maxRetries: 1,
  });
}

function errStatus(err: unknown): number | undefined {
  return err instanceof OpenAI.APIError ? err.status : undefined;
}

function errMessage(err: unknown): string {
  return friendlyErrorMessage(err);
}

export function providerLabel(baseUrl: string): string {
  return baseUrl || 'api.openai.com';
}

/**
 * The credential step, shared by every role. Fails before any request is sent
 * when a remote endpoint has no usable key: the SDK would otherwise send the
 * `.env.example` placeholder and the provider's 401 would be reported as if the
 * user's own key were wrong.
 */
function credentialStep(conn: ResolvedConnection): ProbeStep | null {
  if (conn.keyConfigured) {
    return {
      id: 'credential',
      label: conn.apiKeyInherited
        ? 'API key (inherited from the chat connection)'
        : 'API key',
      ok: true,
    };
  }
  if (isLoopbackProviderUrl(conn.baseUrl)) return null;
  return {
    id: 'credential',
    label: 'API key',
    ok: false,
    failure: 'auth',
    detail: `No API key is configured for ${providerLabel(conn.baseUrl)}. Paste the key for this endpoint and press Save changes. If you already saved one, SETTINGS_SECRET in .env is missing or was changed, so the stored key cannot be decrypted.`,
  };
}

function endpointHint(
  conn: ResolvedConnection,
  failure: ProviderFailure,
): string {
  const alternate = embeddingsBaseUrlFor(conn.baseUrl);
  if (failure === 'endpoint' && alternate) {
    return `This provider serves embeddings at ${alternate} — set the Embedding base URL to that value (same key). The chat base URL stays ${conn.baseUrl}.`;
  }
  if (failure === 'endpoint') {
    return 'Check the base URL: Nexus appends /models, /chat/completions and /embeddings itself, so the field must be the API root.';
  }
  if (failure === 'auth') {
    return 'The provider rejected this key. Re-enter it for this endpoint; a key saved from the panel also needs SETTINGS_SECRET in .env.';
  }
  if (failure === 'plan') {
    return 'The provider refused this key or plan. Plan-scoped keys (for example a Go key on a pay-as-you-go endpoint) only work on their own endpoint.';
  }
  return 'The endpoint did not answer. Check the URL, the network and provider status.';
}

async function listModels(conn: ResolvedConnection): Promise<ProbeStep> {
  const client = probeClient(conn);
  try {
    const list = await client.models.list();
    const count = list.data.length;
    return {
      id: 'endpoint',
      label: 'Endpoint reachable',
      ok: true,
      detail:
        count > 0
          ? `${count} model${count === 1 ? '' : 's'} advertised`
          : 'reachable',
    };
  } catch (err) {
    const failure = providerFailure(errStatus(err));
    return {
      id: 'endpoint',
      label: 'Endpoint reachable',
      ok: false,
      failure,
      detail: `${errMessage(err)}. ${endpointHint(conn, failure)}`,
    };
  }
}

/** Chat: a real completion, because a model list can be public. */
async function chatSteps(conn: ResolvedConnection): Promise<ProbeStep[]> {
  const credential = credentialStep(conn);
  if (credential && !credential.ok) return [credential];

  const reachable = await listModels(conn);
  if (!reachable.ok) return [reachable];

  const client = probeClient(conn);
  try {
    await client.chat.completions.create({
      model: conn.model,
      messages: [{ role: 'user', content: 'Reply with exactly: OK' }],
    });
    return [
      reachable,
      {
        id: 'model',
        label: `Model "${conn.model}" answered`,
        ok: true,
      },
    ];
  } catch (err) {
    const failure = providerFailure(errStatus(err));
    return [
      reachable,
      {
        id: 'model',
        label: `Model "${conn.model}" answered`,
        ok: false,
        failure,
        detail:
          failure === 'endpoint'
            ? `The endpoint does not serve "${conn.model}". Use Fetch models to pick one it does.`
            : `${errMessage(err)}. ${endpointHint(conn, failure)}`,
      },
    ];
  }
}

/** Embeddings: a real embedding, checked against the configured dimensions. */
async function embeddingSteps(conn: ResolvedConnection): Promise<ProbeStep[]> {
  const credential = credentialStep(conn);
  if (credential && !credential.ok) return [credential];

  try {
    const [vector, expectedDims] = await Promise.all([
      embedText('nexus connection test'),
      getEmbeddingDimensions(),
    ]);
    if (vector.length !== expectedDims) {
      return [
        {
          id: 'embedding',
          label: 'Embedding model returns vectors',
          ok: false,
          failure: 'model',
          detail: `The model returned ${vector.length} dimensions but the Embedding dimensions setting is ${expectedDims}. Change the setting (then re-index) or pick another model.`,
        },
      ];
    }
    return [
      {
        id: 'embedding',
        label: `Embedding model returns ${vector.length} dimensions`,
        ok: true,
      },
    ];
  } catch (err) {
    const failure = providerFailure(errStatus(err));
    return [
      {
        id: 'embedding',
        label: 'Embedding model returns vectors',
        ok: false,
        failure,
        detail: `${errMessage(err)}. ${endpointHint(conn, failure)}`,
      },
    ];
  }
}

/**
 * Roles that are only usable if the endpoint advertises the configured model
 * (vision, dictation, read-aloud). Listing models is the cheapest check that
 * proves both the credential and the model name.
 */
async function modelSteps(conn: ResolvedConnection): Promise<ProbeStep[]> {
  const credential = credentialStep(conn);
  if (credential && !credential.ok) return [credential];

  const client = probeClient(conn);
  try {
    const list = await client.models.list();
    const ids = list.data.map((model) => model.id);
    const served = ids.includes(conn.model);
    return [
      {
        id: 'endpoint',
        label: 'Endpoint reachable',
        ok: true,
        detail: `${ids.length} models advertised`,
      },
      {
        id: 'model',
        label: served
          ? `Model "${conn.model}" is served`
          : `Model "${conn.model}" is served`,
        ok: served,
        ...(served
          ? {}
          : {
              failure: 'model' as const,
              detail: `The endpoint does not advertise "${conn.model}". Pick a served model (Fetch models) or clear the setting to reuse the chat model.`,
            }),
      },
    ];
  } catch (err) {
    const failure = providerFailure(errStatus(err));
    return [
      {
        id: 'endpoint',
        label: 'Endpoint reachable',
        ok: false,
        failure,
        detail: `${errMessage(err)}. ${endpointHint(conn, failure)}`,
      },
    ];
  }
}

/** Run the probe that matches a role's capability. */
export async function runRoleProbe(
  role: ProviderRole,
  conn: ResolvedConnection,
): Promise<RoleProbeResult> {
  const spec = ROLE_SPECS[role];
  let steps: ProbeStep[];
  if (spec.probe === 'generation') steps = await chatSteps(conn);
  else if (spec.probe === 'embedding') steps = await embeddingSteps(conn);
  else steps = await modelSteps(conn);

  return {
    role,
    ok: steps.every((step) => step.ok),
    steps,
    baseUrl: providerLabel(conn.baseUrl),
    model: conn.model,
  };
}

/** One readable sentence for a probe, used where a single message is enough. */
export function summariseProbe(result: RoleProbeResult): string {
  const failed = result.steps.find((step) => !step.ok);
  if (!failed) {
    return `Connected to ${result.baseUrl}${result.model ? ` · ${result.model}` : ''}.`;
  }
  return `${failed.label} failed: ${failed.detail ?? 'unknown error'}`;
}
