/**
 * Provider capabilities as data.
 *
 * Nexus talks to OpenAI-compatible endpoints for five different jobs. Each one
 * is a *role* with its own settings, its own model and - for some providers -
 * its own base URL (OpenCode Zen/Go publish embeddings on another origin). The
 * registry below is the single place that knows which keys belong to which
 * role and whether a role may inherit the chat connection.
 *
 * Everything here is pure: the router reads settings and hands the values in,
 * so the resolution rules can be unit-tested without a database.
 */

export const PROVIDER_ROLES = [
  'chat',
  'embeddings',
  'vision',
  'stt',
  'tts',
] as const;

export type ProviderRole = (typeof PROVIDER_ROLES)[number];

export interface RoleSpec {
  role: ProviderRole;
  /** Human label used in the UI and in probe messages. */
  label: string;
  /** What this role is for, in one sentence. */
  purpose: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  /** True when an empty base URL/key means "use the chat connection". */
  inheritsChat: boolean;
  /** Roles that only need a reachable model list, not a real generation. */
  probe: 'generation' | 'embedding' | 'models';
}

export const ROLE_SPECS: Readonly<Record<ProviderRole, RoleSpec>> = {
  chat: {
    role: 'chat',
    label: 'Chat',
    purpose: 'answers questions and streams tutor replies',
    apiKey: 'openai.apiKey',
    baseUrl: 'openai.baseUrl',
    model: 'openai.model',
    inheritsChat: false,
    probe: 'generation',
  },
  embeddings: {
    role: 'embeddings',
    label: 'Embeddings',
    purpose: 'indexes sources and encodes every question',
    apiKey: 'openai.embeddingApiKey',
    baseUrl: 'openai.embeddingBaseUrl',
    model: 'openai.embeddingModel',
    inheritsChat: true,
    probe: 'embedding',
  },
  vision: {
    role: 'vision',
    label: 'Vision',
    purpose: 'describes images and reads diagrams',
    apiKey: 'vision.apiKey',
    baseUrl: 'vision.baseUrl',
    model: 'vision.model',
    inheritsChat: true,
    probe: 'models',
  },
  stt: {
    role: 'stt',
    label: 'Dictation',
    purpose: 'transcribes recorded speech',
    apiKey: 'voice.sttApiKey',
    baseUrl: 'voice.sttBaseUrl',
    model: 'voice.sttModel',
    inheritsChat: true,
    probe: 'models',
  },
  tts: {
    role: 'tts',
    label: 'Read aloud',
    purpose: 'speaks answers and examples',
    apiKey: 'voice.ttsApiKey',
    baseUrl: 'voice.ttsBaseUrl',
    model: 'voice.ttsModel',
    inheritsChat: true,
    probe: 'models',
  },
};

export interface RoleSettings {
  /** Effective chat connection, used for inheritance. */
  chat: { apiKey: string; baseUrl: string; model: string };
  /** Raw values for this role's three keys. */
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface ResolvedConnection {
  role: ProviderRole;
  /** Endpoint requests actually go to (after inheritance). */
  baseUrl: string;
  /** Key requests actually authenticate with (after inheritance). */
  apiKey: string;
  model: string;
  /** True when the base URL came from the chat connection. */
  baseUrlInherited: boolean;
  /** True when the key came from the chat connection. */
  apiKeyInherited: boolean;
  /** True when a non-placeholder key is available at all. */
  keyConfigured: boolean;
  /** True when the role needs no key (local/loopback endpoint). */
  keyOptional: boolean;
}

/** The `.env.example` placeholder is not a credential. */
const PLACEHOLDER_KEYS = new Set(['sk-your-key-here']);

export function isRealApiKey(apiKey: string): boolean {
  const value = apiKey.trim();
  return value !== '' && !PLACEHOLDER_KEYS.has(value);
}

/**
 * Resolve one role's effective connection. Roles that inherit the chat
 * connection borrow its base URL, key and (when their own model is empty) its
 * model — that is what the UI promises with "leave empty to reuse the chat
 * provider". A role with its own model never borrows it.
 */
export function resolveConnection(
  spec: RoleSpec,
  settings: RoleSettings,
): ResolvedConnection {
  const ownBaseUrl = settings.baseUrl.trim();
  const ownKey = settings.apiKey.trim();
  const baseUrl =
    ownBaseUrl || (spec.inheritsChat ? settings.chat.baseUrl : '');
  const apiKey = ownKey || (spec.inheritsChat ? settings.chat.apiKey : '');
  const ownModel = settings.model.trim();
  const model =
    ownModel || (spec.inheritsChat ? settings.chat.model.trim() : '');
  return {
    role: spec.role,
    baseUrl,
    apiKey,
    model,
    baseUrlInherited: ownBaseUrl === '' && spec.inheritsChat && baseUrl !== '',
    apiKeyInherited: ownKey === '' && spec.inheritsChat && apiKey !== '',
    keyConfigured: isRealApiKey(apiKey),
    keyOptional: false,
  };
}

export type ProviderFailure =
  'auth' | 'plan' | 'model' | 'endpoint' | 'unreachable' | 'unknown';

/**
 * Map an HTTP status from a provider onto the thing the user can act on. A 401
 * is about the key, a 402/403 about the plan, 404/422 about the endpoint or
 * model - collapsing them made a wrong embedding origin look like a bad key.
 */
export function providerFailure(status: number | undefined): ProviderFailure {
  if (status === 401) return 'auth';
  if (status === 402 || status === 403) return 'plan';
  if (status === 404 || status === 422) return 'endpoint';
  if (status === 429) return 'plan';
  if (status == null || status >= 500) return 'unreachable';
  return 'unknown';
}
