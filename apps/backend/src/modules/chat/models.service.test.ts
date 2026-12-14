import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  capabilityFor,
  capabilityFromRawModel,
  capabilitySource,
  discoverModelOptions,
  isChatModel,
  reasoningEffortFor,
  resetModelCache,
} from './models.service.js';

/**
 * Capability discovery is the gate that decides whether `reasoning_effort` may
 * be sent at all. These tests pin the three provider shapes we can actually
 * read, and — most importantly — that an unknown provider yields **no**
 * capability, because the alternative is sending a field that some
 * OpenAI-compatible servers reject.
 */

// The provider config is a database read; discovery is what is under test.
vi.mock('./openai-client.js', () => ({
  getProviderConfig: vi.fn(async () => ({
    apiKey: 'test-key',
    baseUrl: 'https://provider.test/v1',
  })),
}));

const fetchMock = vi.fn();

beforeEach(() => {
  resetModelCache();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

function respond(body: unknown, ok = true) {
  fetchMock.mockResolvedValue({
    ok,
    json: () => Promise.resolve(body),
  });
}

describe('capabilityFromRawModel', () => {
  it('reads OpenRouter supported_parameters', () => {
    const model = capabilityFromRawModel(
      {
        id: 'deepseek/deepseek-r1',
        name: 'DeepSeek R1',
        context_length: 163_840,
        supported_parameters: ['temperature', 'reasoning'],
      },
      'fallback',
    );
    expect(model.id).toBe('deepseek/deepseek-r1');
    expect(model.label).toBe('DeepSeek R1');
    expect(model.contextWindow).toBe(163_840);
    expect(model.reasoning?.parameter).toBe('reasoning_effort');
    expect(model.reasoning?.values).toContain('medium');
  });

  it('reads Ollama capabilities', () => {
    const model = capabilityFromRawModel(
      { id: 'qwen3:8b', capabilities: ['completion', 'thinking'] },
      'fallback',
    );
    expect(model.reasoning?.parameter).toBe('reasoning_effort');
  });

  it('falls back to the curated OpenAI table when the provider is silent', () => {
    const reasoning = capabilityFromRawModel({ id: 'gpt-5-mini' }, 'x');
    expect(reasoning.reasoning?.values).toEqual([
      'minimal',
      'low',
      'medium',
      'high',
    ]);
    const o3 = capabilityFromRawModel({ id: 'o3-mini' }, 'x');
    expect(o3.reasoning?.values).toEqual(['low', 'medium', 'high']);
  });

  it('leaves an unknown model without reasoning rather than guessing', () => {
    const model = capabilityFromRawModel({ id: 'llama-3.1-8b' }, 'x');
    expect(model.reasoning).toBeUndefined();
    expect(model.contextWindow).toBeUndefined();
  });

  it('uses the fallback id and drops an empty label', () => {
    const model = capabilityFromRawModel({ name: '   ' }, 'entry-7');
    expect(model.id).toBe('entry-7');
    expect(model.label).toBeUndefined();
  });
});

describe('capabilitySource', () => {
  it('distinguishes provider-declared, curated and unknown', () => {
    const curated = capabilityFromRawModel({ id: 'gpt-5' }, 'x');
    expect(capabilitySource([curated], false)).toBe('curated');
    expect(capabilitySource([curated], true)).toBe('provider');
    expect(capabilitySource([], true)).toBe('unknown');
    expect(
      capabilitySource([capabilityFromRawModel({ id: 'plain' }, 'x')], false),
    ).toBe('unknown');
  });
});

describe('discoverModelOptions', () => {
  it('sorts models and records where the knowledge came from', async () => {
    respond({
      data: [
        { id: 'zzz-model' },
        { id: 'alpha-model', supported_parameters: ['reasoning'] },
      ],
    });
    const options = await discoverModelOptions();
    expect(options.models.map((model) => model.id)).toEqual([
      'alpha-model',
      'zzz-model',
    ]);
    expect(options.source).toBe('provider');
  });

  it('keeps only models that can answer chat requests', async () => {
    // A real catalog lists embeddings and speech models next to chat models;
    // offering them in the selector fails at the first message.
    respond({
      data: [
        { id: 'gpt-4o-mini' },
        { id: 'gpt-4o-attestation' },
        { id: 'text-embedding-3-small' },
        { id: 'stub-embedding-model' },
        { id: 'whisper-1' },
        { id: 'tts-1' },
        { id: 'dall-e-3' },
        { id: 'omni-moderation-latest' },
        { id: 'gpt-4o-mini-tts-preview' },
      ],
    });
    const options = await discoverModelOptions();
    expect(options.models.map((model) => model.id)).toEqual([
      'gpt-4o-attestation',
      'gpt-4o-mini',
    ]);
  });

  it('does not hide a chat model whose name merely contains a prefix', () => {
    expect(isChatModel('llama-3-embedding-chat')).toBe(false);
    expect(isChatModel('my-tts-chat')).toBe(false);
    expect(isChatModel('gpt-4o-attestation')).toBe(true);
    expect(isChatModel('mistral-large')).toBe(true);
  });

  it('degrades to an empty list when the provider cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(discoverModelOptions()).resolves.toEqual({
      models: [],
      source: 'unknown',
    });
  });

  it('caches the result so the selector does not hammer the provider', async () => {
    respond({ data: [{ id: 'alpha' }] });
    await discoverModelOptions();
    await discoverModelOptions();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('reasoningEffortFor', () => {
  it('returns nothing when the provider declared no reasoning support', async () => {
    respond({ data: [{ id: 'plain-model' }] });
    await expect(
      reasoningEffortFor('plain-model', 'high'),
    ).resolves.toBeUndefined();
  });

  it('returns nothing when no effort was requested', async () => {
    respond({ data: [{ id: 'gpt-5' }] });
    await expect(
      reasoningEffortFor('gpt-5', undefined),
    ).resolves.toBeUndefined();
  });

  it('passes a supported value through, mapped to the declared parameter', async () => {
    respond({ data: [{ id: 'gpt-5', supported_parameters: ['reasoning'] }] });
    await expect(reasoningEffortFor('gpt-5', 'high')).resolves.toEqual({
      parameter: 'reasoning_effort',
      value: 'high',
    });
  });

  it('coerces an unsupported value to the declared default', async () => {
    respond({ data: [{ id: 'gpt-5' }] });
    await expect(reasoningEffortFor('gpt-5', 'banana')).resolves.toEqual({
      parameter: 'reasoning_effort',
      value: 'medium',
    });
  });
});

describe('capabilityFor', () => {
  it('falls back to the curated table when discovery fails', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const capability = await capabilityFor('gpt-5-mini');
    expect(capability?.reasoning?.default).toBe('medium');
    // ... but never invents one for an unknown id.
    await expect(capabilityFor('mystery-model')).resolves.toBeUndefined();
  });
});
