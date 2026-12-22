import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

import { eq } from 'drizzle-orm';

import { db } from '../../platform/db/index.js';
import { settings } from '../../platform/db/schema/index.js';
import {
  baseUrlEndpointPath,
  suggestBaseUrl,
} from '../../shared/provider-url.js';
import { PERSONA_IDS } from '../chat/personas.js';

// ---------------------------------------------------------------------------
// Settings registry
//
// Every configurable setting is declared here with its metadata. The UI is
// rendered generically from these definitions (label, type, bounds, group)
// and the effective value is: DB (set from the UI) -> env var -> default.
// ---------------------------------------------------------------------------

export type SettingType =
  'text' | 'textarea' | 'secret' | 'number' | 'slider' | 'select' | 'boolean';

export interface SettingDef {
  key: string;
  label: string;
  description: string;
  type: SettingType;
  env: string | null;
  default: string | number;
  group:
    | 'openai'
    | 'retrieval'
    | 'server'
    | 'storage'
    | 'auth'
    | 'ui'
    | 'voice'
    | 'vision'
    | 'language'
    | 'usage'
    | 'features'
    | 'study';
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  /** Input hint shown when the field is empty (text inputs only). */
  placeholder?: string;
}

export const SETTING_DEFS: SettingDef[] = [
  {
    key: 'openai.baseUrl',
    label: 'API base URL',
    description:
      'OpenAI-compatible base URL for chat — any custom endpoint works. Leave empty for OpenAI. Examples: https://opencode.ai/zen/go/v1 (OpenCode Zen Go), http://localhost:11434/v1 (Ollama)',
    type: 'text',
    env: 'OPENAI_BASE_URL',
    default: '',
    group: 'openai',
    placeholder: 'Custom endpoint, e.g. https://opencode.ai/zen/go/v1',
  },
  {
    key: 'openai.apiKey',
    label: 'API key',
    description:
      'API key for the chat provider. Stored encrypted; leave empty to keep the env value.',
    type: 'secret',
    env: 'OPENAI_API_KEY',
    default: '',
    group: 'openai',
  },
  {
    key: 'openai.model',
    label: 'Chat model',
    description: 'Model used for grounded answers.',
    type: 'text',
    env: 'OPENAI_MODEL',
    default: 'gpt-4o-mini',
    group: 'openai',
    placeholder: 'e.g. kimi-k3, gpt-4o-mini',
  },
  {
    key: 'openai.embeddingModel',
    label: 'Embedding model',
    description:
      'Embedding model name at the embedding provider. Must match the dimensions setting below.',
    type: 'text',
    env: 'OPENAI_EMBEDDING_MODEL',
    default: 'text-embedding-3-small',
    group: 'openai',
    placeholder: 'e.g. text-embedding-3-small, nomic-embed-text',
  },
  {
    key: 'openai.embeddingBaseUrl',
    label: 'Embedding base URL',
    description:
      'Embedding endpoint when the provider serves embeddings from another origin: OpenCode Zen uses https://opencode.ai/inference/openai/v1 and Zen Go https://opencode.ai/inference/go/openai/v1 (same key). Leave empty to use the main API base URL.',
    type: 'text',
    env: 'OPENAI_EMBEDDING_BASE_URL',
    default: '',
    group: 'openai',
    placeholder: 'e.g. https://api.openai.com/v1 or http://localhost:11434/v1',
  },
  {
    key: 'openai.embeddingApiKey',
    label: 'Embedding API key',
    description:
      'API key for the embedding provider. Stored encrypted; leave empty to use the main API key.',
    type: 'secret',
    env: 'OPENAI_EMBEDDING_API_KEY',
    default: '',
    group: 'openai',
  },
  {
    key: 'embedding.dimensions',
    label: 'Embedding dimensions',
    description:
      'Vector dimensions produced by the embedding model (match the model: 1536 text-embedding-3-small, 768 nomic-embed-text, 1024 bge-m3/mistral-embed, 2560 qwen3-embedding:4b, 3072 text-embedding-3-large). Documents indexed earlier must be re-uploaded after a change.',
    type: 'number',
    env: null,
    default: 1536,
    min: 1,
    max: 16000,
    group: 'openai',
  },
  {
    key: 'openai.temperature',
    label: 'Temperature',
    description: 'LLM sampling temperature for chat.',
    type: 'slider',
    env: 'OPENAI_TEMPERATURE',
    default: 0.2,
    min: 0,
    max: 2,
    step: 0.1,
    group: 'openai',
  },
  {
    key: 'rag.chunkSize',
    label: 'Chunk size',
    description: 'Target characters per indexed chunk.',
    type: 'number',
    env: null,
    default: 1000,
    min: 200,
    max: 4000,
    group: 'retrieval',
  },
  {
    key: 'rag.chunkOverlap',
    label: 'Chunk overlap',
    description: 'Overlap between consecutive chunks (must be < chunk size).',
    type: 'number',
    env: null,
    default: 200,
    min: 0,
    max: 1000,
    group: 'retrieval',
  },
  {
    key: 'rag.topK',
    label: 'Sources retrieved',
    description: 'How many chunks are retrieved per question.',
    type: 'number',
    env: null,
    default: 6,
    min: 1,
    max: 20,
    group: 'retrieval',
  },
  {
    key: 'retrieval.language',
    label: 'Search language',
    description:
      'Full-text search language (PostgreSQL text search config) used for keyword retrieval.',
    type: 'select',
    env: 'RETRIEVAL_LANGUAGE',
    default: 'english',
    group: 'retrieval',
    options: [
      'simple',
      'english',
      'danish',
      'dutch',
      'finnish',
      'french',
      'german',
      'hungarian',
      'italian',
      'norwegian',
      'portuguese',
      'romanian',
      'russian',
      'spanish',
      'swedish',
      'turkish',
      'arabic',
      'greek',
      'hindi',
      'indonesian',
      'irish',
      'japanese',
      'korean',
      'nepali',
      'tamil',
      'thai',
      'catalan',
      'lithuanian',
      'serbian',
    ],
  },
  {
    key: 'rag.profile',
    label: 'Retrieval profile',
    description:
      'Fast: vector + keyword fusion only. Balanced: also rewrites follow-up questions and budgets the context. Thorough: also reranks candidates with the text model.',
    type: 'select',
    env: null,
    default: 'balanced',
    group: 'retrieval',
    options: ['fast', 'balanced', 'thorough'],
  },
  {
    key: 'rag.queryRewrite',
    label: 'Rewrite follow-up questions',
    description:
      'Use the chat model to turn a follow-up into a standalone search query before retrieval (ignored by the Fast profile).',
    type: 'boolean',
    env: null,
    default: 'true',
    group: 'retrieval',
  },
  {
    key: 'rag.rerank',
    label: 'Rerank candidates',
    description:
      'Ask the text model to reorder the top candidates by relevance. Adds one model call per answer; the Thorough profile always enables it.',
    type: 'boolean',
    env: null,
    default: 'false',
    group: 'retrieval',
  },
  {
    key: 'rag.minScore',
    label: 'Minimum vector score',
    description:
      'Drop sources whose vector similarity is below this value (0 disables). Keyword matches are always kept so exact terms still surface.',
    type: 'slider',
    env: null,
    default: 0,
    min: 0,
    max: 1,
    step: 0.05,
    group: 'retrieval',
  },
  {
    key: 'rag.fullTextMaxChars',
    label: 'Whole-document cutoff (characters)',
    description:
      'When a question is scoped to named sources and they fit within this many characters, their full text is sent instead of retrieved passages — complete and cheaper. 0 disables it and always uses retrieval.',
    type: 'number',
    env: null,
    default: 50000,
    min: 0,
    max: 500000,
    group: 'retrieval',
  },
  {
    key: 'rag.maxContextTokens',
    label: 'Context budget (tokens)',
    description:
      'Maximum estimated tokens of retrieved sources injected into the prompt. Sources beyond the budget are dropped.',
    type: 'number',
    env: null,
    default: 6000,
    min: 500,
    max: 100000,
    group: 'retrieval',
  },
  {
    key: 'job.queryRewrite.model',
    label: 'Query rewrite model',
    description:
      'Model used to rewrite follow-up questions for retrieval. Empty uses the chat model.',
    type: 'text',
    env: null,
    default: '',
    group: 'openai',
    placeholder: 'e.g. a cheap fast model',
  },
  {
    key: 'job.rerank.model',
    label: 'Rerank model',
    description:
      'Model used to rerank retrieval candidates. Empty uses the chat model.',
    type: 'text',
    env: null,
    default: '',
    group: 'openai',
    placeholder: 'e.g. a cheap fast model',
  },
  {
    key: 'rag.similarityWeight',
    label: 'Vector weight',
    description: 'Weight of semantic (vector) similarity in hybrid ranking.',
    type: 'slider',
    env: null,
    default: 0.6,
    min: 0,
    max: 1,
    step: 0.05,
    group: 'retrieval',
  },
  {
    key: 'rag.keywordWeight',
    label: 'Keyword weight',
    description: 'Weight of keyword (full-text) matching in hybrid ranking.',
    type: 'slider',
    env: null,
    default: 0.4,
    min: 0,
    max: 1,
    step: 0.05,
    group: 'retrieval',
  },
  {
    key: 'server.maxUploadMb',
    label: 'Max upload size (MB)',
    description: 'Largest allowed document upload.',
    type: 'number',
    env: 'MAX_UPLOAD_MB',
    default: 25,
    min: 1,
    max: 100,
    group: 'server',
  },
  {
    key: 'storage.quotaMb',
    label: 'Storage quota (MB)',
    description:
      'Total stored bytes per user, including documents in the trash. 0 disables the limit. Uploads above the quota are refused.',
    type: 'number',
    env: 'STORAGE_QUOTA_MB',
    default: 5120,
    min: 0,
    max: 1024000,
    group: 'storage',
  },
  {
    key: 'storage.trashDays',
    label: 'Trash retention (days)',
    description:
      'Deleted documents stay in the trash (and still count toward the quota) for this many days before the maintenance job purges them. Restoring a document re-indexes it.',
    type: 'number',
    env: 'STORAGE_TRASH_DAYS',
    default: 30,
    min: 0,
    max: 365,
    group: 'storage',
  },
  {
    key: 'usage.pricePromptPer1k',
    label: 'Prompt price (USD per 1k tokens)',
    description:
      'Used only to estimate spend on the usage dashboard. Leave 0 to show tokens without a cost — Nexus does not ship provider prices.',
    type: 'number',
    env: 'USAGE_PRICE_PROMPT_PER_1K',
    default: 0,
    min: 0,
    max: 1000,
    group: 'usage',
  },
  {
    key: 'usage.priceCompletionPer1k',
    label: 'Completion price (USD per 1k tokens)',
    description:
      'Used only to estimate spend on the usage dashboard. Leave 0 to show tokens without a cost.',
    type: 'number',
    env: 'USAGE_PRICE_COMPLETION_PER_1K',
    default: 0,
    min: 0,
    max: 1000,
    group: 'usage',
  },
  {
    key: 'usage.modelCallsPerDay',
    label: 'Model-call budget (per account per day)',
    description:
      'Caps paid model actions for one account each UTC day: chat answers, model comparisons, follow-ups, image analysis, vocabulary mining and study generation. 0 turns the limit off; usage is still counted.',
    type: 'number',
    env: 'MODEL_CALLS_PER_DAY',
    default: 2000,
    min: 0,
    max: 100000,
    group: 'usage',
  },
  {
    key: 'usage.researchProposalsPerDay',
    label: 'Research budget (proposals per account per day)',
    description:
      'Caps how many source-scout proposals one account can request each UTC day. Proposing never ingests or refreshes a source. 0 turns the limit off; usage is still counted.',
    type: 'number',
    env: 'RESEARCH_PROPOSALS_PER_DAY',
    default: 100,
    min: 0,
    max: 1000,
    group: 'usage',
  },
  {
    key: 'features.sharing',
    label: 'Collaboration & sharing',
    description:
      'Members, invitations, public share links and using another topic’s sources. Off by default: Nexus works as a single-person workspace, and opening it up is a decision, not a discovery.',
    type: 'boolean',
    env: 'FEATURES_SHARING',
    default: 'false',
    group: 'features',
  },
  {
    key: 'study.dailyGoal',
    label: 'Daily review goal',
    description:
      'How many card reviews count as a full study day. Shown as progress on Home and the Practice dashboard; a streak is one day with at least one review.',
    type: 'number',
    env: 'STUDY_DAILY_GOAL',
    default: 20,
    min: 1,
    max: 500,
    group: 'study',
  },
  {
    key: 'study.streakGrace',
    label: 'Streak grace day',
    description:
      'When on, one missed day inside a streak run is bridged instead of breaking the streak — once per run, not per week.',
    type: 'boolean',
    env: 'STUDY_STREAK_GRACE',
    default: 'true',
    group: 'study',
  },
  {
    key: 'auth.sessionTtlDays',
    label: 'Session lifetime (days)',
    description: 'How long login sessions stay valid.',
    type: 'number',
    env: 'SESSION_TTL_DAYS',
    default: 30,
    min: 1,
    max: 365,
    group: 'auth',
  },
  {
    key: 'chat.persona',
    label: 'Default tutor persona',
    description:
      'Persona used for new chats: Socratic tutor, patient explainer, exam coach, writing coach, debate partner, language partner or code mentor. Can be overridden per chat in the composer.',
    type: 'select',
    env: null,
    default: 'default',
    group: 'ui',
    options: PERSONA_IDS,
  },
  {
    key: 'chat.followUps',
    label: 'Suggest follow-up questions',
    description:
      'After an answer, ask the chat model for up to three short follow-up questions and show them under the reply. Suggestions are generated, never stored; if the request fails or the model returns nothing usable, nothing is shown.',
    type: 'boolean',
    env: 'CHAT_FOLLOW_UPS',
    default: 'true',
    group: 'ui',
  },
  {
    key: 'prompt.system',
    label: 'System prompt',
    description:
      'Instructions prepended to every chat request. Leave empty for the built-in default.',
    type: 'textarea',
    env: 'PROMPT_SYSTEM',
    default: '',
    group: 'ui',
    max: 4000,
  },
  {
    key: 'ui.appName',
    label: 'App name',
    description: 'Name shown in the sidebar and browser title.',
    type: 'text',
    env: null,
    default: 'Nexus',
    max: 40,
    group: 'ui',
  },
  // --- Voice (speech-to-text, text-to-speech, retention) ----------------
  {
    key: 'voice.sttMode',
    label: 'Speech-to-text engine',
    description:
      'Browser uses the Web Speech API (fast, free, Chromium/Edge/Safari). Server records audio and sends it to the configured STT provider for higher accuracy and all browsers.',
    type: 'select',
    env: null,
    default: 'browser',
    group: 'voice',
    options: ['browser', 'server'],
  },
  {
    key: 'voice.sttModel',
    label: 'Transcription model',
    description:
      'Provider model for server transcription, e.g. whisper-1 or gpt-4o-transcribe.',
    type: 'text',
    env: 'OPENAI_STT_MODEL',
    default: 'whisper-1',
    group: 'voice',
    placeholder: 'whisper-1',
  },
  {
    key: 'voice.sttBaseUrl',
    label: 'Transcription base URL',
    description:
      'Optional OpenAI-compatible endpoint dedicated to transcription. Empty uses the main API base URL.',
    type: 'text',
    env: 'OPENAI_STT_BASE_URL',
    default: '',
    group: 'voice',
    placeholder: 'e.g. https://api.openai.com/v1',
  },
  {
    key: 'voice.sttApiKey',
    label: 'Transcription API key',
    description:
      'Optional key for the transcription provider. Stored encrypted; empty uses the main API key.',
    type: 'secret',
    env: 'OPENAI_STT_API_KEY',
    default: '',
    group: 'voice',
  },
  {
    key: 'voice.sttLanguage',
    label: 'Dictation language',
    description:
      'BCP-47 language tag for dictation (e.g. en-US, es-ES), or “auto” to let the provider detect it.',
    type: 'text',
    env: 'STT_LANGUAGE',
    default: 'auto',
    max: 20,
    group: 'voice',
    placeholder: 'auto',
  },
  {
    key: 'voice.ttsProvider',
    label: 'Text-to-speech engine',
    description:
      'Server uses the configured TTS provider and caches audio (needed for download and karaoke highlighting). Browser uses the operating system voices and never leaves the device.',
    type: 'select',
    env: null,
    default: 'server',
    group: 'voice',
    options: ['browser', 'server'],
  },
  {
    key: 'voice.ttsModel',
    label: 'Speech model',
    description: 'Provider model for read-aloud, e.g. tts-1.',
    type: 'text',
    env: 'OPENAI_TTS_MODEL',
    default: 'tts-1',
    group: 'voice',
    placeholder: 'tts-1',
  },
  {
    key: 'voice.ttsVoice',
    label: 'Default voice',
    description: 'Voice used when a message or document is read aloud.',
    type: 'select',
    env: 'OPENAI_TTS_VOICE',
    default: 'alloy',
    group: 'voice',
    options: ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'],
  },
  {
    key: 'voice.ttsSpeed',
    label: 'Default speed',
    description: 'Playback speed multiplier for read-aloud (0.5×–2×).',
    type: 'slider',
    env: null,
    default: 1,
    min: 0.5,
    max: 2,
    step: 0.05,
    group: 'voice',
  },
  {
    key: 'voice.ttsBaseUrl',
    label: 'Speech base URL',
    description:
      'Optional OpenAI-compatible endpoint dedicated to text-to-speech. Empty uses the main API base URL.',
    type: 'text',
    env: 'OPENAI_TTS_BASE_URL',
    default: '',
    group: 'voice',
    placeholder: 'e.g. https://api.openai.com/v1',
  },
  {
    key: 'voice.ttsApiKey',
    label: 'Speech API key',
    description:
      'Optional key for the speech provider. Stored encrypted; empty uses the main API key.',
    type: 'secret',
    env: 'OPENAI_TTS_API_KEY',
    default: '',
    group: 'voice',
  },
  {
    key: 'voice.autoSend',
    label: 'Send after dictation',
    description:
      'Automatically send the message once dictation finishes and silence is detected.',
    type: 'boolean',
    env: null,
    default: 'false',
    group: 'voice',
  },
  {
    key: 'voice.correctionPolicy',
    label: 'Correction policy',
    description:
      'How the tutor corrects spoken language: interrupt immediately, recap gently at the end, or only when asked.',
    type: 'select',
    env: null,
    default: 'recap',
    group: 'voice',
    options: ['immediate', 'recap', 'asked'],
  },
  {
    key: 'voice.retentionDays',
    label: 'Audio retention (days)',
    description:
      'Delete cached speech and retained recordings after this many days (0 keeps them until the storage quota forces eviction).',
    type: 'number',
    env: 'AUDIO_RETENTION_DAYS',
    default: 7,
    min: 0,
    max: 365,
    group: 'voice',
  },
  {
    key: 'voice.maxStorageMb',
    label: 'Audio storage cap (MB)',
    description:
      'Total audio bytes kept per user; the oldest assets are evicted when the cap is exceeded.',
    type: 'number',
    env: 'AUDIO_MAX_STORAGE_MB',
    default: 200,
    min: 10,
    max: 5000,
    group: 'voice',
  },
  // --- Vision (image ingestion, image chat, art/diagram analysis) -------
  {
    key: 'vision.enabled',
    label: 'Enable vision',
    description:
      'Describe uploaded images with a vision model and let chat discuss them. When off, images are still indexed through OCR text only.',
    type: 'boolean',
    env: null,
    default: 'true',
    group: 'vision',
  },
  {
    key: 'vision.model',
    label: 'Vision model',
    description:
      'Model used for image requests (must accept images), e.g. a multimodal chat model. Empty uses the chat model.',
    type: 'text',
    env: 'OPENAI_VISION_MODEL',
    default: '',
    group: 'vision',
    placeholder: 'e.g. gpt-4o-mini, qwen2.5-vl',
  },
  {
    key: 'vision.baseUrl',
    label: 'Vision base URL',
    description:
      'Optional OpenAI-compatible endpoint dedicated to image requests. Empty uses the main chat provider.',
    type: 'text',
    env: 'OPENAI_VISION_BASE_URL',
    default: '',
    group: 'vision',
    placeholder: 'e.g. https://api.openai.com/v1',
  },
  {
    key: 'vision.apiKey',
    label: 'Vision API key',
    description:
      'Optional key for the vision provider. Stored encrypted; empty uses the main API key.',
    type: 'secret',
    env: 'OPENAI_VISION_API_KEY',
    default: '',
    group: 'vision',
  },
  {
    key: 'vision.maxImageMb',
    label: 'Max image size (MB)',
    description:
      'Largest image accepted for vision analysis. Also caps the bytes sent to the provider per request.',
    type: 'number',
    env: 'VISION_MAX_IMAGE_MB',
    default: 10,
    min: 1,
    max: 50,
    group: 'vision',
  },
  {
    key: 'vision.ocrEnabled',
    label: 'OCR for scanned files',
    description:
      'Run tesseract on images and PDFs without a text layer. Requires tesseract-ocr (and poppler-utils for PDFs) in the backend image.',
    type: 'boolean',
    env: 'OCR_ENABLED',
    default: 'true',
    group: 'vision',
  },
  {
    key: 'vision.ocrLanguages',
    label: 'OCR languages',
    description:
      'Tesseract language codes separated by + (e.g. eng, deu, spa, or eng+deu). Extra languages need the matching traineddata installed.',
    type: 'text',
    env: 'OCR_LANGUAGES',
    default: 'eng',
    max: 80,
    group: 'vision',
    placeholder: 'eng',
  },

  // --- Language learning -----------------------------------------------
  {
    key: 'language.target',
    label: 'Target language',
    description:
      'Language being learned (used for vocabulary translation, dictation and pronunciation).',
    type: 'text',
    env: null,
    default: '',
    max: 40,
    group: 'language',
    placeholder: 'e.g. German',
  },
  {
    key: 'language.native',
    label: 'Native language',
    description: 'Language translations and explanations are given in.',
    type: 'text',
    env: null,
    default: 'English',
    max: 40,
    group: 'language',
  },
  {
    key: 'language.level',
    label: 'Starting level',
    description:
      'CEFR level used to seed the estimate before enough practice has been recorded.',
    type: 'select',
    env: null,
    default: 'B1',
    group: 'language',
    options: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  },
];

const defByKey = new Map(SETTING_DEFS.map((d) => [d.key, d]));

/** True when the key is declared as a secret setting in the registry. */
export function isSecretSetting(key: string): boolean {
  return defByKey.get(key)?.type === 'secret';
}

// ---------------------------------------------------------------------------
// Read cache
//
// getSetting() is called several times per chat message and per worker job
// (model, temperature, baseUrl, chunk size, dimensions, ...). A short TTL
// cache avoids the Postgres round-trip on the hot path while keeping runtime
// edits visible within a few seconds; updateSetting() invalidates the key
// immediately so UI saves apply instantly. Secrets are cached decrypted for
// the same TTL - no worse than the previous per-call in-memory decryption.
// ---------------------------------------------------------------------------

const CACHE_TTL_MS = 5_000;

const settingCache = new Map<string, { value: string; at: number }>();

/** Forget cached values for one key, or the whole cache when omitted. */
export function invalidateSettingsCache(key?: string): void {
  if (key) {
    settingCache.delete(key);
  } else {
    settingCache.clear();
  }
}

function readCachedSetting(key: string): string | null {
  const hit = settingCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at >= CACHE_TTL_MS) {
    settingCache.delete(key);
    return null;
  }
  return hit.value;
}

import { resolveSettingsSecret } from './secret-key.js';

// ---------------------------------------------------------------------------
// Secret encryption (AES-256-GCM; key from SETTINGS_SECRET, or generated)
// ---------------------------------------------------------------------------

export function encryptionKeyConfigured(): boolean {
  return resolveSettingsSecret() !== null;
}

/**
 * The key itself: `SETTINGS_SECRET` when set, otherwise the generated key next to
 * the uploads (see secret-key.ts). Throwing is now reserved for the one case the
 * user cannot fix in the UI — a read-only filesystem with no env value.
 */
function encryptionKey(): Buffer {
  const secret = resolveSettingsSecret();
  if (!secret) {
    throw new Error(
      'Secret settings cannot be stored: SETTINGS_SECRET is not set and the key file could not be written. Set SETTINGS_SECRET in .env, or point SETTINGS_SECRET_FILE at a writable path.',
    );
  }
  return createHash('sha256').update(secret).digest();
}

export function encryptSecret(value: string): string {
  const key = encryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(value, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${ciphertext.toString('base64')}`;
}

export function decryptSecret(payload: string): string {
  const [version, ivB64, tagB64, dataB64] = payload.split(':');
  if (version !== 'v1' || !ivB64 || !tagB64 || !dataB64) {
    throw new Error('Malformed encrypted setting');
  }
  const decipher = createDecipheriv(
    'aes-256-gcm',
    encryptionKey(),
    Buffer.from(ivB64, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return plain.toString('utf8');
}

/** `sk-…wxyz` style masking: first 3 chars + last 4. */
export function maskSecret(value: string): string {
  if (value.length <= 7) return '••••••';
  return `${value.slice(0, 3)}…${value.slice(-4)}`;
}

/** The .env.example placeholder is not a real key - never present it as one. */
const PLACEHOLDER_API_KEY = 'sk-your-key-here';

function isRealSecret(value: string): boolean {
  return Boolean(value) && value !== PLACEHOLDER_API_KEY;
}

// ---------------------------------------------------------------------------
// Reads / writes
// ---------------------------------------------------------------------------

export interface EffectiveSetting {
  key: string;
  value: string;
  source: 'ui' | 'env';
  isSecret: boolean;
}

/** Raw DB row for a setting, if any. */
async function getDbRow(
  key: string,
): Promise<{ value: string; isSecret: boolean } | null> {
  const [row] = await db
    .select({ value: settings.value, isSecret: settings.isSecret })
    .from(settings)
    .where(eq(settings.key, key))
    .limit(1);
  return row ?? null;
}

/**
 * Env var (when set and non-empty) or registry default for a key. The
 * `.env.example` placeholder is not a credential: treating it as one made
 * every probe send `Bearer sk-your-key-here`, so the provider's 401 was
 * reported as if the configured key were wrong.
 */
export function fallbackSettingValue(def: SettingDef): string {
  const envValue = def.env ? process.env[def.env] : undefined;
  if (envValue === undefined || envValue === '') return String(def.default);
  if (def.type === 'secret' && !isRealSecret(envValue)) {
    return String(def.default);
  }
  return envValue;
}

/** Resolve the effective (raw, decrypted) value for a key. */
export async function getSetting(key: string): Promise<string> {
  const def = defByKey.get(key);
  if (!def) throw new Error(`Unknown setting: ${key}`);

  const cached = readCachedSetting(key);
  if (cached !== null) return cached;

  const row = await getDbRow(key);
  let resolved: string;
  if (!row) {
    resolved = fallbackSettingValue(def);
  } else if (!row.isSecret) {
    resolved = row.value;
  } else {
    try {
      resolved = decryptSecret(row.value);
    } catch {
      // SETTINGS_SECRET missing or rotated: degrade to the env/default value
      // (the settings UI flags the unreadable row for re-entry) instead of
      // throwing a crypto error into chat and embedding calls.
      resolved = fallbackSettingValue(def);
    }
  }

  settingCache.set(key, { value: resolved, at: Date.now() });
  return resolved;
}

/** Number-typed convenience accessor. */
export async function getSettingNumber(key: string): Promise<number> {
  const value = Number(await getSetting(key));
  if (Number.isNaN(value)) {
    throw new Error(`Setting ${key} is not a number: ${await getSetting(key)}`);
  }
  return value;
}

/** Boolean-typed convenience accessor ('true'/'false' settings). */
export async function getSettingBoolean(key: string): Promise<boolean> {
  return (await getSetting(key)) === 'true';
}

export interface SettingView {
  key: string;
  def: SettingDef;
  value: string;
  source: 'ui' | 'env';
  /** Masked value for secrets; raw for everything else. */
  displayValue: string;
  secretConfigured: boolean;
  /** Stored secret exists but cannot be decrypted (SETTINGS_SECRET changed). */
  decryptionFailed: boolean;
}

/** Full listing for the settings UI (secrets never sent in full). */
export async function listSettings(): Promise<SettingView[]> {
  const rows = await db.select().from(settings);
  const byKey = new Map(rows.map((r) => [r.key, r]));

  return SETTING_DEFS.map((def) => {
    const row = byKey.get(def.key);
    if (row) {
      let raw = '';
      let decryptionFailed = false;
      if (row.isSecret) {
        try {
          raw = decryptSecret(row.value);
        } catch {
          // One unreadable row must not take down the whole settings page.
          decryptionFailed = true;
        }
      } else {
        raw = row.value;
      }
      return {
        key: def.key,
        def,
        // Secrets stay server-side: the client only ever sees a mask.
        value: row.isSecret ? '' : raw,
        source: 'ui' as const,
        displayValue:
          row.isSecret && !decryptionFailed && isRealSecret(raw)
            ? maskSecret(raw)
            : '',
        secretConfigured: encryptionKeyConfigured(),
        decryptionFailed,
      };
    }
    const envValue = def.env ? process.env[def.env] : undefined;
    const fromEnv =
      envValue !== undefined &&
      envValue !== '' &&
      !(def.type === 'secret' && !isRealSecret(envValue));
    const value = fromEnv ? (envValue as string) : String(def.default);
    return {
      key: def.key,
      def,
      value: def.type === 'secret' ? '' : value,
      source: fromEnv ? ('env' as const) : ('ui' as const),
      displayValue:
        def.type === 'secret' && fromEnv ? maskSecret(value) : value,
      secretConfigured: encryptionKeyConfigured(),
      decryptionFailed: false,
    };
  });
}

/** Type validation / clamping for one raw (non-empty) value. */
function normalizeSettingValue(def: SettingDef, value: string): string {
  let stored = value;
  if (
    def.key === 'openai.baseUrl' ||
    def.key === 'openai.embeddingBaseUrl' ||
    def.key === 'voice.sttBaseUrl' ||
    def.key === 'voice.ttsBaseUrl' ||
    def.key === 'vision.baseUrl'
  ) {
    // A base URL that already contains an endpoint path can never work:
    // Nexus (like the OpenAI SDK) appends /chat/completions, /models, ...
    // itself, so the full endpoint URL pasted from a provider dashboard
    // would double the path. Reject with the corrected URL to paste.
    const endpointPath = baseUrlEndpointPath(value);
    if (endpointPath) {
      throw new Error(
        `${def.label} points at the ${endpointPath} endpoint itself — Nexus appends the API paths (e.g. /chat/completions, /models) itself. Use ${suggestBaseUrl(value)} instead.`,
      );
    }
  }
  if (def.type === 'select' && def.options && !def.options.includes(value)) {
    throw new Error(`${def.label} must be one of: ${def.options.join(', ')}`);
  }
  if (def.type === 'boolean' && value !== 'true' && value !== 'false') {
    throw new Error(`${def.label} must be true or false`);
  }
  if (def.type === 'number' || def.type === 'slider') {
    const num = Number(value);
    if (Number.isNaN(num)) {
      throw new Error(`${def.label} must be a number`);
    }
    stored = String(Math.min(def.max ?? num, Math.max(def.min ?? num, num)));
  }
  if (def.type === 'text' && def.max && stored.length > def.max) {
    throw new Error(`${def.label} must be at most ${def.max} characters`);
  }
  return stored;
}

/** Effective value after a save, treating '' as "reset to env/default". */
function effectiveValue(def: SettingDef, stored: string): string {
  return stored === '' ? fallbackSettingValue(def) : stored;
}

/**
 * Chunk size and overlap are one invariant (overlap < size), so validating
 * only the field being saved allowed invalid pairs depending on save order.
 * Both sides are checked against the post-save effective values.
 */
async function assertChunkPairValid(
  effective: Map<string, string>,
): Promise<void> {
  if (!effective.has('rag.chunkSize') && !effective.has('rag.chunkOverlap')) {
    return;
  }
  const size = Number(
    effective.get('rag.chunkSize') ?? (await getSetting('rag.chunkSize')),
  );
  const overlap = Number(
    effective.get('rag.chunkOverlap') ?? (await getSetting('rag.chunkOverlap')),
  );
  if (Number.isFinite(size) && Number.isFinite(overlap) && overlap >= size) {
    throw new Error('Chunk overlap must be smaller than chunk size');
  }
}

/** Insert/update one setting; an empty stored value deletes the row. */
async function persistSetting(
  key: string,
  stored: string,
  isSecret: boolean,
): Promise<void> {
  if (stored === '') {
    await db.delete(settings).where(eq(settings.key, key));
  } else {
    const value = isSecret ? encryptSecret(stored) : stored;
    await db
      .insert(settings)
      .values({ key, value, isSecret })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value, isSecret, updatedAt: new Date() },
      });
  }
  invalidateSettingsCache(key);
}

/**
 * Validate + persist a batch of settings atomically from the caller's point
 * of view: nothing is written when any value (or the chunk size/overlap pair
 * formed by the batch) is invalid. Empty values reset a key to its default.
 */
export async function updateSettings(
  values: Record<string, string>,
): Promise<SettingView[]> {
  const entries = Object.entries(values);
  if (entries.length === 0) return [];

  const normalized = new Map<string, { def: SettingDef; stored: string }>();
  for (const [key, rawValue] of entries) {
    const def = defByKey.get(key);
    if (!def) throw new Error(`Unknown setting: ${key}`);
    const value = rawValue.trim();
    normalized.set(key, {
      def,
      stored: value === '' ? '' : normalizeSettingValue(def, value),
    });
  }

  const effective = new Map<string, string>();
  for (const [key, { def, stored }] of normalized) {
    effective.set(key, effectiveValue(def, stored));
  }
  await assertChunkPairValid(effective);

  for (const [key, { def, stored }] of normalized) {
    await persistSetting(key, stored, def.type === 'secret');
  }

  const all = await listSettings();
  return all.filter((s) => normalized.has(s.key));
}

/** Validate + persist one setting; empty value deletes the row (reset to default). */
export async function updateSetting(
  key: string,
  rawValue: string,
): Promise<SettingView> {
  const [view] = await updateSettings({ [key]: rawValue });
  if (!view) throw new Error(`Unknown setting: ${key}`);
  return view;
}

/** Secret values cannot be stored when no key can be resolved. */
export function assertSecretsAvailable(): void {
  if (!encryptionKeyConfigured()) {
    throw new Error(
      'Secret settings cannot be stored: SETTINGS_SECRET is not set and the key file could not be written. Set SETTINGS_SECRET in .env, or point SETTINGS_SECRET_FILE at a writable path.',
    );
  }
}
