/**
 * Provider presets for the settings panel.
 *
 * A preset is data, not behaviour, so the endpoint knowledge lives here and is
 * unit-tested. It says what an endpoint is, what it needs, and - for providers
 * that publish embeddings from a different origin than chat - which base URL
 * embeddings actually live on.
 *
 * OpenCode Zen and Zen Go answer chat on `/zen/...`; every embedding model in
 * their `/models` catalogue declares `api.embeddings.base_url` on
 * `/inference/...`. Without that second base URL Nexus routes embedding calls
 * to the chat endpoint, which 404s and reads like a rejected key (issue #175).
 */
export interface ProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  /** Guidance shown after the preset is applied. */
  note?: string;
  /** Embeddings base URL, when the provider serves them from another origin. */
  embeddingBaseUrl?: string;
  /**
   * Embedding model to suggest. Applied only when no embedding model is
   * configured yet, so a deliberate choice is never overwritten.
   */
  embeddingModel?: string;
  /** Dimensions the suggested embedding model returns. */
  embeddingDimensions?: number;
}

/** Providers that answer chat questions (text model). */
export const CHAT_PRESETS: readonly ProviderPreset[] = [
  { id: 'openai', label: 'OpenAI', baseUrl: '' },
  {
    id: 'opencode-go',
    label: 'OpenCode Zen Go',
    baseUrl: 'https://opencode.ai/zen/go/v1',
    note: 'chat works on this base; embeddings are served at https://opencode.ai/inference/go/openai/v1 and are filled in below for you.',
    embeddingBaseUrl: 'https://opencode.ai/inference/go/openai/v1',
    embeddingModel: 'text-embedding-3-small',
    embeddingDimensions: 1536,
  },
  {
    id: 'opencode',
    label: 'OpenCode Zen',
    baseUrl: 'https://opencode.ai/zen/v1',
    note: 'chat works on this base; embeddings are served at https://opencode.ai/inference/openai/v1 and are filled in below for you. Zen is billed pay-as-you-go.',
    embeddingBaseUrl: 'https://opencode.ai/inference/openai/v1',
    embeddingModel: 'text-embedding-3-small',
    embeddingDimensions: 1536,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
  },
  { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1' },
  {
    id: 'ollama',
    label: 'Ollama (local)',
    baseUrl: 'http://localhost:11434/v1',
    note: 'no key needed — e.g. llama3.1 for chat.',
  },
  {
    id: 'lmstudio',
    label: 'LM Studio (local)',
    baseUrl: 'http://localhost:1234/v1',
    note: 'no key needed.',
  },
];

/** Providers that turn documents and questions into vectors. */
export const EMBEDDING_PRESETS: readonly ProviderPreset[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    note: 'e.g. text-embedding-3-small (1536 dims).',
  },
  {
    id: 'opencode-go',
    label: 'OpenCode Zen Go',
    baseUrl: 'https://opencode.ai/inference/go/openai/v1',
    note: 'same Zen Go key; e.g. text-embedding-3-small (1536 dims) or qwen3-embedding-8b.',
  },
  {
    id: 'opencode',
    label: 'OpenCode Zen',
    baseUrl: 'https://opencode.ai/inference/openai/v1',
    note: 'same Zen key; pay-as-you-go credits cover embeddings.',
  },
  {
    id: 'ollama',
    label: 'Ollama (local)',
    baseUrl: 'http://localhost:11434/v1',
    note: 'no key needed — e.g. qwen3-embedding:4b (2560 dims) or nomic-embed-text (768 dims).',
  },
  {
    id: 'jina',
    label: 'Jina',
    baseUrl: 'https://api.jina.ai/v1',
    note: 'e.g. jina-embeddings-v3 (1024 dims).',
  },
  {
    id: 'mistral',
    label: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    note: 'e.g. mistral-embed (1024 dims).',
  },
];

/**
 * The settings a chat preset writes. The chat base URL always applies; the
 * embedding base URL applies when the provider serves embeddings from another
 * origin, and the embedding model only when the instance has none configured.
 *
 * Pure so the panel's behaviour is testable without rendering tRPC.
 */
export function presetValuesFor(
  preset: ProviderPreset,
  current: { embeddingModel?: string },
): Record<string, string> {
  const values: Record<string, string> = { 'openai.baseUrl': preset.baseUrl };
  if (preset.embeddingBaseUrl) {
    values['openai.embeddingBaseUrl'] = preset.embeddingBaseUrl;
  }
  const configuredModel = (current.embeddingModel ?? '').trim();
  if (preset.embeddingModel && configuredModel === '') {
    values['openai.embeddingModel'] = preset.embeddingModel;
  }
  return values;
}
