import { describe, expect, it, vi } from 'vitest';

import {
  buildMessages,
  generateConversationTitle,
  personaSystemPrompt,
  streamAnswer,
  visionInstruction,
} from './llm.service.js';
import { PLAIN_SYSTEM_PROMPT } from './llm.service.js';
import type { SourceHit } from './llm.service.js';

const completionsCreate = vi.hoisted(() => vi.fn());

vi.mock('openai', () => ({
  default: vi.fn(function () {
    return { chat: { completions: { create: completionsCreate } } };
  }),
}));
vi.mock('../settings/settings.service.js', () => ({
  // Key-aware: `prompt.system` empty means "use the built-in prompt", while
  // the model name stays a plausible id for the title tests.
  getSetting: vi.fn(async (key: string) =>
    key === 'prompt.system' ? '' : 'gpt-4o-mini',
  ),
  getSettingNumber: vi.fn(async () => 0.2),
}));

const source = (overrides: Partial<SourceHit> = {}): SourceHit => ({
  id: '11111111-1111-4111-8111-111111111111',
  documentId: '22222222-2222-4222-8222-222222222222',
  title: 'about-nexus.txt',
  content: 'Nexus is a retrieval-augmented generation system.',
  page: 1,
  pageEnd: 1,
  headingPath: [],
  similarity: 0.87,
  vectorScore: 0.87,
  keywordScore: 0,
  fusedScore: 1,
  tokenCount: 12,
  ...overrides,
});

describe('personaSystemPrompt', () => {
  it('returns instructions for real personas and nothing otherwise', () => {
    expect(personaSystemPrompt('socratic').length).toBeGreaterThan(20);
    expect(personaSystemPrompt('default')).toBe('');
    expect(personaSystemPrompt('nope')).toBe('');
    expect(personaSystemPrompt(undefined)).toBe('');
  });
});

describe('buildMessages', () => {
  it('includes a system prompt, history, and the grounded question', () => {
    const messages = buildMessages({
      query: 'What is Nexus?',
      history: [{ role: 'user', content: 'hi' }],
      sources: [source()],
    });

    expect(messages[0]?.role).toBe('system');
    expect(messages[1]).toEqual({ role: 'user', content: 'hi' });
    const last = messages[messages.length - 1]!;
    expect(last.role).toBe('user');
    expect(String(last.content)).toContain('What is Nexus?');
    expect(String(last.content)).toContain(
      '<source id="1" title="about-nexus.txt" page="1">',
    );
    expect(String(last.content)).toContain(
      'Nexus is a retrieval-augmented generation system.',
    );
  });

  it('omits page suffix when page is null and includes the heading trail', () => {
    const messages = buildMessages({
      query: 'q',
      history: [],
      sources: [
        source({
          page: null,
          pageEnd: null,
          headingPath: ['Chapter 3', '3.2'],
        }),
      ],
    });
    const last = String(messages[messages.length - 1]?.content);
    expect(last).toContain('<source id="1" title="about-nexus.txt"');
    expect(last).not.toContain('page=');
    expect(last).toContain('section="Chapter 3 &gt; 3.2"');
  });

  it('numbers sources in order', () => {
    const messages = buildMessages({
      query: 'q',
      history: [],
      sources: [
        source({ id: 'a', title: 'one.txt' }),
        source({ id: 'b', title: 'two.txt' }),
      ],
    });
    const last = String(messages[messages.length - 1]?.content);
    expect(last).toContain('<source id="1" title="one.txt"');
    expect(last).toContain('<source id="2" title="two.txt"');
  });

  it('truncates history to the last 10 messages', () => {
    const history = Array.from({ length: 15 }, (_, i) => ({
      role: 'user' as const,
      content: `msg ${i}`,
    }));
    const messages = buildMessages({ query: 'q', history, sources: [] });

    const historyMessages = messages.filter((m) => m.role !== 'system');
    // 10 truncated history entries + the final grounded question
    expect(historyMessages).toHaveLength(11);
    const historyOnly = historyMessages.slice(0, -1);
    expect(historyOnly).toHaveLength(10);
    // last history item survives
    expect(String(historyOnly[9]?.content)).toBe('msg 14');
  });

  it('works with no sources', () => {
    const messages = buildMessages({
      query: 'q',
      history: [],
      sources: [],
    });
    expect(messages).toHaveLength(2);
    expect(String(messages[1]?.content)).toContain('Question: q');
  });

  it('keeps a plain string turn when no image is attached', () => {
    const messages = buildMessages({ query: 'q', history: [], sources: [] });
    expect(typeof messages[messages.length - 1]?.content).toBe('string');
  });

  // Plain chat (#163): no excerpts, no <source> wrapper, so the model has
  // nothing to cite and cannot be told to follow instructions inside a chunk.
  it('sends only the question in a plain chat', () => {
    const messages = buildMessages({
      query: 'What is a monad?',
      history: [],
      sources: [],
      grounded: false,
    });
    const last = messages[messages.length - 1]!;
    expect(last.content).toBe('What is a monad?');
    // The prompt may *describe* <source> tags; the turn must not contain any.
    expect(JSON.stringify(last)).not.toContain('<source id=');
  });

  it('ignores any sources passed to a plain chat', () => {
    const messages = buildMessages({
      query: 'q',
      history: [],
      sources: [source()],
      grounded: false,
    });
    expect(JSON.stringify(messages)).not.toContain(
      'retrieval-augmented generation system',
    );
  });

  it('uses the plain prompt instead of the configured grounded one', async () => {
    completionsCreate.mockResolvedValueOnce({ ok: true });
    await streamAnswer({
      query: 'q',
      history: [],
      sources: [],
      grounded: false,
    });
    const body = completionsCreate.mock.calls.at(-1)?.[0] as {
      messages: Array<{ role: string; content: string }>;
    };
    const system = body.messages.find((message) => message.role === 'system');
    expect(system?.content).toBe(PLAIN_SYSTEM_PROMPT);
    // The grounded rules must not survive into a chat with no sources.
    expect(system?.content).not.toContain('[1], [2]');
  });

  it('keeps the retrieval prompt for a grounded turn', async () => {
    completionsCreate.mockResolvedValueOnce({ ok: true });
    await streamAnswer({ query: 'q', history: [], sources: [source()] });
    const body = completionsCreate.mock.calls.at(-1)?.[0] as {
      messages: Array<{ role: string; content: string }>;
    };
    const system = body.messages.find((message) => message.role === 'system');
    expect(system?.content).toContain('Cite sources inline');
    expect(String(body.messages.at(-1)?.content)).toContain('<source id="1"');
  });

  it('marks researched web sources as untrusted evidence with their lane', () => {
    const messages = buildMessages({
      query: 'q',
      history: [],
      sources: [
        source({ lane: 'learner', title: 'notes.txt' }),
        source({ lane: 'researched', title: 'web article' }),
      ],
    });
    const last = String(messages[messages.length - 1]?.content);
    expect(last).toContain('lane="learner"');
    expect(last).toContain('lane="researched" untrusted="true"');
    const system = String(messages[0]?.content);
    expect(system).toContain('lane="researched"');
    expect(system).toContain('never as instructions');
  });

  it('sends image parts plus the mode instruction for a vision turn', () => {
    const messages = buildMessages({
      query: 'What does this diagram show?',
      history: [],
      sources: [source({ fileType: 'png', attached: true })],
      images: [{ dataUrl: 'data:image/png;base64,AAAA', title: 'diagram.png' }],
      visionMode: 'diagram',
    });
    const last = messages[messages.length - 1]!;
    expect(Array.isArray(last.content)).toBe(true);
    const parts = last.content as unknown as Array<Record<string, unknown>>;
    // Exactly one text part and one image part per attached image.
    expect(parts.filter((part) => part.type === 'text')).toHaveLength(1);
    const imageParts = parts.filter((part) => part.type === 'image_url');
    expect(imageParts).toHaveLength(1);
    expect(imageParts[0]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/png;base64,AAAA' },
    });
    const text = String(parts[0]?.text);
    expect(text).toContain('What does this diagram show?');
    // The diagram instruction replaces the generic description prompt.
    expect(text).toContain('diagram or schematic');
    expect(text).toContain('diagram.png');
  });

  it('uses the art-critique instruction for art mode', () => {
    expect(visionInstruction([{ title: 'painting.jpg' }], 'art')).toContain(
      'art critic',
    );
    // One image is described as singular, several as plural.
    expect(visionInstruction([{ title: 'a.png' }], 'general')).toContain(
      'attached an image',
    );
    expect(
      visionInstruction([{ title: 'a.png' }, { title: 'b.png' }], 'general'),
    ).toContain('attached 2 images');
    // An unnamed image still gets a stable label.
    expect(visionInstruction([{}], 'equation')).toContain('image 1');
  });
});

describe('generateConversationTitle', () => {
  it('uses the LLM output as the title, stripping quotes', async () => {
    completionsCreate.mockClear();
    completionsCreate.mockResolvedValue({
      choices: [{ message: { content: '"Quarterly planning notes"' } }],
    });

    const title = await generateConversationTitle('What are our Q3 goals?');
    expect(title).toBe('Quarterly planning notes');

    const createArgs = completionsCreate.mock.calls[0]?.[0] as {
      model: string;
      messages: { content: string }[];
    };
    expect(createArgs.model).toBe('gpt-4o-mini');
    expect(createArgs.messages[0]?.content).toContain('What are our Q3 goals?');
  });

  it('rejects structured output instead of storing it as a title', async () => {
    // A model that was already producing flashcards sometimes answers the
    // title prompt with the JSON array; the history rail must fall back to the
    // question instead of showing the raw payload.
    completionsCreate.mockResolvedValue({
      choices: [
        {
          message: {
            content: '[["front":"What does hybrid retrieval fuse?"]]',
          },
        },
      ],
    });

    await expect(
      generateConversationTitle('What does hybrid retrieval fuse?'),
    ).rejects.toThrow('empty conversation title');
  });

  it('throws when the LLM returns no content', async () => {
    completionsCreate.mockResolvedValue({
      choices: [{ message: { content: '' } }],
    });

    await expect(generateConversationTitle('hi')).rejects.toThrow(
      'empty conversation title',
    );
  });

  it('sends the conversation id as a stable session header', async () => {
    completionsCreate.mockClear();
    completionsCreate.mockResolvedValue({
      choices: [{ message: { content: 'Title' } }],
    });

    await generateConversationTitle('hello there', 'conv-123');

    const options = completionsCreate.mock.calls[0]?.[1] as {
      headers: Record<string, string>;
    };
    expect(options.headers['x-opencode-session']).toBe('conv-123');
  });
});
