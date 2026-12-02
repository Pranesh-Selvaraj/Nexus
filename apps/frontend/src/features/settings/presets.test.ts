import { describe, expect, it } from 'vitest';

import { CHAT_PRESETS, EMBEDDING_PRESETS, presetValuesFor } from './presets';

function preset(id: string) {
  const found = CHAT_PRESETS.find((item) => item.id === id);
  if (!found) throw new Error(`missing chat preset ${id}`);
  return found;
}

describe('provider presets', () => {
  // OpenCode Zen/Go serve chat and embeddings from different origins. A chat
  // preset that only sets the chat base URL leaves embeddings pointing at an
  // endpoint that answers 404, which reads like a rejected key (issue #175).
  it('OpenCode Go fills in both base URLs', () => {
    expect(presetValuesFor(preset('opencode-go'), {})).toEqual({
      'openai.baseUrl': 'https://opencode.ai/zen/go/v1',
      'openai.embeddingBaseUrl': 'https://opencode.ai/inference/go/openai/v1',
      'openai.embeddingModel': 'text-embedding-3-small',
    });
  });

  it('OpenCode Zen fills in both base URLs', () => {
    expect(presetValuesFor(preset('opencode'), {})).toEqual({
      'openai.baseUrl': 'https://opencode.ai/zen/v1',
      'openai.embeddingBaseUrl': 'https://opencode.ai/inference/openai/v1',
      'openai.embeddingModel': 'text-embedding-3-small',
    });
  });

  it('never overwrites an embedding model the instance already configured', () => {
    const values = presetValuesFor(preset('opencode-go'), {
      embeddingModel: 'bge-m3',
    });
    expect(values['openai.embeddingModel']).toBeUndefined();
    expect(values['openai.embeddingBaseUrl']).toBe(
      'https://opencode.ai/inference/go/openai/v1',
    );
  });

  it('leaves a provider that serves both itself alone', () => {
    expect(presetValuesFor(preset('openai'), {})).toEqual({
      'openai.baseUrl': '',
    });
    expect(presetValuesFor(preset('ollama'), {})).toEqual({
      'openai.baseUrl': 'http://localhost:11434/v1',
    });
  });

  it('lists an embeddings preset for every Zen origin', () => {
    const bases = EMBEDDING_PRESETS.map((item) => item.baseUrl);
    expect(bases).toContain('https://opencode.ai/inference/go/openai/v1');
    expect(bases).toContain('https://opencode.ai/inference/openai/v1');
  });
});
