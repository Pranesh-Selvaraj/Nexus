import { describe, expect, it } from 'vitest';

import {
  baseUrlEndpointPath,
  embeddingsBaseUrlFor,
  isLoopbackProviderUrl,
  suggestBaseUrl,
} from './provider-url.js';

describe('baseUrlEndpointPath', () => {
  it('detects mistakenly appended endpoint paths', () => {
    for (const path of [
      '/chat/completions',
      '/embeddings',
      '/models',
      '/responses',
      '/messages',
    ]) {
      expect(baseUrlEndpointPath(`https://x.example/v1${path}`)).toBe(path);
    }
  });

  it('ignores clean base URLs', () => {
    expect(baseUrlEndpointPath('https://opencode.ai/zen/go/v1')).toBeNull();
    expect(baseUrlEndpointPath('http://localhost:11434/v1')).toBeNull();
    expect(baseUrlEndpointPath('')).toBeNull();
  });

  it('is insensitive to trailing slashes', () => {
    expect(baseUrlEndpointPath('https://x.example/v1/chat/completions/')).toBe(
      '/chat/completions',
    );
  });

  it('does not false-positive on paths merely containing the suffix', () => {
    // .../v1/my-models must not count as .../models
    expect(baseUrlEndpointPath('https://x.example/v1/my-models')).toBeNull();
  });
});

describe('suggestBaseUrl', () => {
  it('strips the appended endpoint path', () => {
    expect(
      suggestBaseUrl('https://opencode.ai/zen/go/v1/chat/completions'),
    ).toBe('https://opencode.ai/zen/go/v1');
  });

  it('leaves clean base URLs untouched', () => {
    expect(suggestBaseUrl('https://opencode.ai/zen/go/v1')).toBe(
      'https://opencode.ai/zen/go/v1',
    );
  });
});

describe('embeddingsBaseUrlFor', () => {
  // OpenCode Zen/Go answer chat on /zen/... but publish embeddings on
  // /inference/... (declared per model in /models). Routing embeddings to the
  // chat base URL 404s, which reads like a rejected key (issue #175).
  it('maps the OpenCode Go chat base to its embeddings origin', () => {
    expect(embeddingsBaseUrlFor('https://opencode.ai/zen/go/v1')).toBe(
      'https://opencode.ai/inference/go/openai/v1',
    );
  });

  it('maps the OpenCode Zen chat base to its embeddings origin', () => {
    expect(embeddingsBaseUrlFor('https://opencode.ai/zen/v1')).toBe(
      'https://opencode.ai/inference/openai/v1',
    );
  });

  it('ignores trailing slashes and host case', () => {
    expect(embeddingsBaseUrlFor('  https://OpenCode.ai/zen/go/v1/  ')).toBe(
      'https://opencode.ai/inference/go/openai/v1',
    );
  });

  it('does not claim a remap for providers that serve both themselves', () => {
    expect(embeddingsBaseUrlFor('https://api.openai.com/v1')).toBeNull();
    expect(embeddingsBaseUrlFor('http://localhost:11434/v1')).toBeNull();
    expect(embeddingsBaseUrlFor('')).toBeNull();
    // The inference origin is the embeddings base itself - no second hop.
    expect(
      embeddingsBaseUrlFor('https://opencode.ai/inference/go/openai/v1'),
    ).toBeNull();
  });
});

describe('isLoopbackProviderUrl', () => {
  it('recognises local providers where a key is optional', () => {
    expect(isLoopbackProviderUrl('http://localhost:11434/v1')).toBe(true);
    expect(isLoopbackProviderUrl('http://127.0.0.1:1234/v1')).toBe(true);
    expect(isLoopbackProviderUrl('http://[::1]:3310/v1')).toBe(true);
  });

  it('treats local-network and container-gateway providers as keyless', () => {
    expect(isLoopbackProviderUrl('http://host.docker.internal:11434/v1')).toBe(
      true,
    );
    expect(
      isLoopbackProviderUrl('http://host.containers.internal:11434/v1'),
    ).toBe(true);
    expect(isLoopbackProviderUrl('http://192.168.1.40:1234/v1')).toBe(true);
    expect(isLoopbackProviderUrl('http://10.0.0.5:11434/v1')).toBe(true);
    expect(isLoopbackProviderUrl('http://172.17.0.1:11434/v1')).toBe(true);
    expect(isLoopbackProviderUrl('http://ollama.local:11434/v1')).toBe(true);
  });

  it('treats a remote provider as needing a credential', () => {
    expect(isLoopbackProviderUrl('https://opencode.ai/zen/go/v1')).toBe(false);
    expect(isLoopbackProviderUrl('https://api.openai.com/v1')).toBe(false);
    expect(isLoopbackProviderUrl('https://172.15.0.1/v1')).toBe(false);
    expect(isLoopbackProviderUrl('https://172.32.0.1/v1')).toBe(false);
    expect(isLoopbackProviderUrl('')).toBe(false);
    expect(isLoopbackProviderUrl('not a url')).toBe(false);
  });
});
