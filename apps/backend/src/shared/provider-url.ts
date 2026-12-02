/**
 * Endpoint paths that OpenAI-compatible APIs serve *under* a base URL.
 * Nexus (like the OpenAI SDK) appends these itself, so a base URL that
 * already ends in one of them is almost always the full endpoint URL
 * pasted by mistake (e.g. copying `/chat/completions` from a provider
 * dashboard instead of the base URL).
 */
export const PROVIDER_ENDPOINT_PATHS = [
  '/chat/completions',
  '/embeddings',
  '/models',
  '/responses',
  '/messages',
  '/audio/transcriptions',
  '/audio/speech',
] as const;

/** Trailing slashes are semantically meaningless on a base URL. */
const TRAILING_SLASH_RE = /\/+$/;

/** The known endpoint path a base URL ends with, if any. */
export function baseUrlEndpointPath(baseUrl: string): string | null {
  const normalized = baseUrl.trim().replace(TRAILING_SLASH_RE, '');
  for (const path of PROVIDER_ENDPOINT_PATHS) {
    if (normalized.endsWith(path)) return path;
  }
  return null;
}

/** Strip a mistakenly appended endpoint path: full URL -> base URL. */
export function suggestBaseUrl(baseUrl: string): string {
  const normalized = baseUrl.trim().replace(TRAILING_SLASH_RE, '');
  const path = baseUrlEndpointPath(normalized);
  return path ? normalized.slice(0, -path.length) : normalized;
}

/**
 * Base URLs whose provider publishes embeddings from a *different* origin
 * than chat. OpenCode Zen and Zen Go answer chat on `/zen/...`, while every
 * embedding model in their `/models` catalogue declares
 * `api.embeddings.base_url` on `/inference/...`. Pointing the embedding
 * provider at the chat base URL returns 404, which reads like a broken key.
 */
const EMBEDDINGS_ORIGIN_OVERRIDES: Readonly<Record<string, string>> = {
  'https://opencode.ai/zen/v1': 'https://opencode.ai/inference/openai/v1',
  'https://opencode.ai/zen/go/v1': 'https://opencode.ai/inference/go/openai/v1',
};

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(TRAILING_SLASH_RE, '').toLowerCase();
}

/**
 * The embeddings base URL to use instead of a chat-only base URL, or null when
 * the given base URL serves embeddings itself. Trailing slashes and host case
 * are ignored.
 */
export function embeddingsBaseUrlFor(chatBaseUrl: string): string | null {
  const normalized = normalizeBaseUrl(chatBaseUrl);
  if (!normalized) return null;
  return EMBEDDINGS_ORIGIN_OVERRIDES[normalized] ?? null;
}

/** Hostnames that mean "a server on this machine" (no credential expected). */
const LOOPBACK_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '[::1]',
]);

/**
 * Hostnames containers use to reach a server on the host machine: Ollama in
 * Docker with `host.docker.internal`, Podman with `host.containers.internal`.
 * They are local, so a missing API key is still normal there.
 */
const HOST_GATEWAY_NAMES = new Set([
  'host.docker.internal',
  'gateway.docker.internal',
  'host.containers.internal',
]);

/** RFC1918 + link-local IPv4: a server on the local network needs no key. */
function isPrivateIpv4(host: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;
  const [a, b] = [Number(match[1]), Number(match[2])];
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

/**
 * True when a provider base URL points at a local server (this machine, the
 * host gateway, a private address or a `.local` name), where a missing API key
 * is normal (Ollama, LM Studio, the test stub). Used to tell "no key needed"
 * from "your key was never saved" before a probe is sent.
 */
export function isLoopbackProviderUrl(baseUrl: string): boolean {
  const trimmed = baseUrl.trim();
  if (!trimmed) return false;
  try {
    const host = new URL(trimmed).hostname.toLowerCase();
    return (
      LOOPBACK_HOSTS.has(host) ||
      host.endsWith('.localhost') ||
      HOST_GATEWAY_NAMES.has(host) ||
      host.endsWith('.local') ||
      isPrivateIpv4(host)
    );
  } catch {
    return false;
  }
}
