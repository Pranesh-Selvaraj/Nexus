import type { ModelCapability, ModelOptions } from '@nexus/contracts';

import { getProviderConfig } from './openai-client.js';

/**
 * Model capability discovery.
 *
 * The OpenAI-compatible contract says nothing about reasoning, so the only
 * honest source is the provider's own model listing. Three providers document
 * something we can read:
 *
 *   - OpenRouter: `supported_parameters` includes `reasoning`/`include_reasoning`
 *   - Ollama:     `/api/show` returns `capabilities: ["thinking", …]`
 *   - OpenAI:     nothing in the listing, but its reasoning families and their
 *                 effort enums are documented and stable
 *
 * Everything else is `unknown`, and an unknown model gets **no effort control** —
 * we never send `reasoning_effort` to a model whose provider did not declare it,
 * because compatible servers reject unknown fields far more often than they
 * ignore them.
 */

const CACHE_TTL_MS = 5 * 60_000;

/**
 * `/v1/models` lists every model the key can see: embeddings, whisper, TTS,
 * image and moderation models included. The chat selector only makes sense for
 * chat-capable models, and choosing the embedding model fails at the first
 * message, so drop the families whose purpose is structural rather than
 * heuristic. Separators are required so a chat model whose name happens to
 * contain "tts" is not hidden by accident.
 */
const NON_CHAT_MODEL =
  /(^|[-_/])(embed|embedding|embeddings|whisper|tts|transcribe|transcription|dall-e|dalle|moderation|rerank|audio)([-_/]|$)/i;

export function isChatModel(id: string): boolean {
  return !NON_CHAT_MODEL.test(id);
}

interface CacheEntry {
  at: number;
  value: ModelOptions;
}

let cache: CacheEntry | null = null;

/**
 * Documented reasoning families for endpoints whose listing is silent (OpenAI
 * and the compatible servers that mirror it). Prefix-matched, longest first, so
 * `gpt-5-mini` beats `gpt-5`. Values are the documented enums; a model that
 * accepts a narrower set simply receives one of these, which the API rejects
 * loudly rather than silently — the error surfaces in the stream.
 */
const OPENAI_REASONING: Array<{
  match: RegExp;
  values: string[];
  default: string;
}> = [
  {
    match: /^gpt-5(\.\d+)?(-|$)/,
    values: ['minimal', 'low', 'medium', 'high'],
    default: 'medium',
  },
  {
    match: /^o[34](-|$)/,
    values: ['low', 'medium', 'high'],
    default: 'medium',
  },
  { match: /^o1(-|$)/, values: ['low', 'medium', 'high'], default: 'medium' },
];

function curatedReasoning(
  id: string,
): ModelCapability['reasoning'] | undefined {
  const hit = OPENAI_REASONING.find((entry) => entry.match.test(id));
  return hit
    ? {
        parameter: 'reasoning_effort',
        values: hit.values,
        default: hit.default,
      }
    : undefined;
}

/** Shape of one entry in a provider's `/models` response (all optional). */
interface RawModel {
  id?: unknown;
  name?: unknown;
  context_length?: unknown;
  context_window?: unknown;
  supported_parameters?: unknown;
  capabilities?: unknown;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/**
 * Parse one provider model entry. Pure, so every provider shape can be tested
 * without a server: OpenRouter (supported_parameters), Ollama (capabilities)
 * and the silent OpenAI shape.
 */
export function capabilityFromRawModel(
  raw: RawModel,
  fallbackId: string,
): ModelCapability {
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id : fallbackId;
  const label =
    typeof raw.name === 'string' && raw.name.trim() ? raw.name : undefined;
  const contextWindow =
    typeof raw.context_length === 'number'
      ? raw.context_length
      : typeof raw.context_window === 'number'
        ? raw.context_window
        : undefined;

  const params = asStringArray(raw.supported_parameters);
  const caps = asStringArray(raw.capabilities).map((cap) => cap.toLowerCase());

  // OpenRouter: reasoning is a supported parameter; the enum is not published,
  // so offer the documented OpenAI-compatible set.
  const providerReasoning =
    params.includes('reasoning') || params.includes('include_reasoning')
      ? {
          parameter: 'reasoning_effort' as const,
          values: ['low', 'medium', 'high'],
          default: 'medium',
        }
      : caps.includes('thinking')
        ? {
            parameter: 'reasoning_effort' as const,
            values: ['low', 'medium', 'high'],
            default: 'medium',
          }
        : undefined;

  const capability: ModelCapability = {
    id,
    ...(label ? { label } : {}),
    ...(contextWindow && Number.isFinite(contextWindow)
      ? { contextWindow }
      : {}),
    ...((providerReasoning ?? curatedReasoning(id))
      ? { reasoning: providerReasoning ?? curatedReasoning(id)! }
      : {}),
  };
  return capability;
}

/** Human hint at what the provider told us, for the UI's badges. */
export function capabilitySource(
  models: ModelCapability[],
  declared: boolean,
): ModelOptions['source'] {
  if (models.length === 0) return 'unknown';
  if (declared) return 'provider';
  return models.some((model) => model.reasoning) ? 'curated' : 'unknown';
}

/**
 * Fetch the provider's model list and its capability metadata. Uses a raw
 * request rather than the SDK because `openai.models.list()` drops unknown
 * fields — exactly the fields we need.
 */
export async function discoverModelOptions(): Promise<ModelOptions> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.value;

  const options = await loadModelOptions();
  cache = { at: Date.now(), value: options };
  return options;
}

async function loadModelOptions(): Promise<ModelOptions> {
  const config = await getProviderConfig('chat');
  const url = `${config.baseUrl.replace(/\/+$/, '')}/models`;
  let raw: { data?: unknown };
  try {
    const response = await fetch(url, {
      headers: {
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return { models: [], source: 'unknown' };
    raw = (await response.json()) as { data?: unknown };
  } catch {
    // A provider that cannot list models still answers chat requests; the
    // selector simply has nothing to offer.
    return { models: [], source: 'unknown' };
  }

  const entries = Array.isArray(raw.data) ? (raw.data as RawModel[]) : [];
  const models = entries
    .map((entry, index) => capabilityFromRawModel(entry, `model-${index}`))
    .filter((model) => model.id && !model.id.startsWith('model-'))
    .filter((model) => isChatModel(model.id))
    .sort((a, b) => a.id.localeCompare(b.id));

  const declared = entries.some((entry) => {
    const params = asStringArray(entry.supported_parameters);
    return (
      params.includes('reasoning') ||
      params.includes('include_reasoning') ||
      asStringArray(entry.capabilities).length > 0
    );
  });

  return { models, source: capabilitySource(models, declared) };
}

/**
 * Capability for one model id, or `undefined` when the provider said nothing.
 * When discovery fails entirely, the curated table still applies — it only
 * knows families, never inventing support for an unknown id.
 */
export async function capabilityFor(
  modelId: string,
): Promise<ModelCapability | undefined> {
  const options = await discoverModelOptions();
  const known = options.models.find((model) => model.id === modelId);
  if (known) return known;
  const curated = curatedReasoning(modelId);
  return curated ? { id: modelId, reasoning: curated } : undefined;
}

/**
 * The effort value to send, or `undefined` when it must not be sent. Enforces
 * both halves of the rule: the provider must declare the parameter, and the
 * value must be one it lists.
 */
export async function reasoningEffortFor(
  modelId: string,
  requested: string | undefined,
): Promise<
  { parameter: 'reasoning_effort' | 'reasoning'; value: string } | undefined
> {
  if (!requested) return undefined;
  const capability = await capabilityFor(modelId);
  const reasoning = capability?.reasoning;
  if (!reasoning) return undefined;
  const value = reasoning.values.includes(requested)
    ? requested
    : reasoning.default;
  return value ? { parameter: reasoning.parameter, value } : undefined;
}

/** Exposed for tests: the curated table must not leak unknown families. */
export function resetModelCache(): void {
  cache = null;
}
