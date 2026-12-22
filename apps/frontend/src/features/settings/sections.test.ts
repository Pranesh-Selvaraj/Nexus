import { describe, expect, it } from 'vitest';

import {
  groupSettings,
  matchesQuery,
  SECTIONS,
  sectionFor,
  sectionMatches,
} from './sections';

/**
 * The mapping is the whole point of this module: a setting that nobody claims
 * silently lands in "Other". These tests pin every key the backend registers
 * today, so adding a setting without giving it a home fails here instead of
 * showing up at the bottom of the page.
 */
const KEYS: Array<[string, string]> = [
  // models
  ['openai.baseUrl', 'models'],
  ['openai.apiKey', 'models'],
  ['openai.model', 'models'],
  ['openai.temperature', 'models'],
  ['openai.embeddingBaseUrl', 'models'],
  ['openai.embeddingApiKey', 'models'],
  ['openai.embeddingModel', 'models'],
  ['embedding.dimensions', 'models'],
  ['job.queryRewrite.model', 'models'],
  ['job.rerank.model', 'models'],
  // retrieval
  ['rag.chunkSize', 'retrieval'],
  ['rag.chunkOverlap', 'retrieval'],
  ['rag.topK', 'retrieval'],
  ['rag.profile', 'retrieval'],
  ['rag.queryRewrite', 'retrieval'],
  ['rag.rerank', 'retrieval'],
  ['rag.minScore', 'retrieval'],
  ['rag.maxContextTokens', 'retrieval'],
  ['rag.similarityWeight', 'retrieval'],
  ['rag.keywordWeight', 'retrieval'],
  ['retrieval.language', 'retrieval'],
  // chat & models
  ['chat.persona', 'chat'],
  ['chat.followUps', 'chat'],
  // tutor
  // Study pacing belongs with the tutor settings, not in "Other".
  ['study.dailyGoal', 'tutor'],
  ['study.streakGrace', 'tutor'],
  ['prompt.system', 'tutor'],
  // vision
  ['vision.enabled', 'vision'],
  ['vision.model', 'vision'],
  ['vision.baseUrl', 'vision'],
  ['vision.apiKey', 'vision'],
  ['vision.maxImageMb', 'vision'],
  ['vision.ocrEnabled', 'vision'],
  ['vision.ocrLanguages', 'vision'],
  // voice
  ['voice.sttMode', 'voice'],
  ['voice.sttModel', 'voice'],
  ['voice.sttBaseUrl', 'voice'],
  ['voice.sttApiKey', 'voice'],
  ['voice.sttLanguage', 'voice'],
  ['voice.autoSend', 'voice'],
  ['voice.correctionPolicy', 'voice'],
  ['voice.ttsProvider', 'voice'],
  ['voice.ttsModel', 'voice'],
  ['voice.ttsVoice', 'voice'],
  ['voice.ttsSpeed', 'voice'],
  ['voice.ttsBaseUrl', 'voice'],
  ['voice.ttsApiKey', 'voice'],
  ['voice.retentionDays', 'voice'],
  ['voice.maxStorageMb', 'voice'],
  // language
  ['language.target', 'language'],
  ['language.native', 'language'],
  ['language.level', 'language'],
  // files
  ['server.maxUploadMb', 'files'],
  ['storage.quotaMb', 'files'],
  ['storage.trashDays', 'files'],
  // access
  ['auth.sessionTtlDays', 'access'],
  // Collaboration is an access decision, not an unclassified leftover: without
  // this, the switch would render twice (Access + "Other").
  ['features.sharing', 'access'],
  // appearance
  ['ui.appName', 'branding'],
  // usage
  ['usage.pricePromptPer1k', 'usage'],
  ['usage.priceCompletionPer1k', 'usage'],
  ['usage.modelCallsPerDay', 'usage'],
  ['usage.researchProposalsPerDay', 'usage'],
];

describe('settings sections', () => {
  it('places every registered setting in the section it belongs to', () => {
    const misplaced = KEYS.filter(
      ([key, section]) => sectionFor(key) !== section,
    );
    expect(misplaced).toEqual([]);
  });

  it('covers every key the backend registers (61 settings)', () => {
    expect(KEYS).toHaveLength(61);
    expect(new Set(KEYS.map(([key]) => key)).size).toBe(KEYS.length);
  });

  it('declares who every section affects', () => {
    for (const section of SECTIONS) {
      expect(['instance', 'personal', 'account']).toContain(section.scope);
    }
  });

  it('puts an unknown key in "other" instead of dropping it', () => {
    expect(sectionFor('brand.new.setting')).toBe('other');
    expect(sectionFor('openaiSomethingElse')).toBe('other');
  });

  it('groups settings in section order and keeps empty sections', () => {
    const grouped = groupSettings(
      KEYS.map(([key]) => ({
        key,
        def: { label: key, description: '', group: 'test' },
      })),
    );
    expect([...grouped.keys()]).toEqual(SECTIONS.map((s) => s.id));
    expect(grouped.get('models')).toHaveLength(10);
    expect(grouped.get('retrieval')).toHaveLength(11);
    expect(grouped.get('voice')).toHaveLength(15);
    expect(grouped.get('other')).toHaveLength(0);
  });
});

describe('settings search', () => {
  const setting = (key: string, label: string, description = '') => ({
    key,
    def: { label, description, group: 'test' },
  });

  it('matches labels, descriptions, keys and section concepts', () => {
    expect(matchesQuery(['Chunk size', 'Target characters'], 'chunk')).toBe(
      true,
    );
    expect(matchesQuery(['Chunk size'], 'overlap')).toBe(false);
    expect(matchesQuery(['anything'], '  ')).toBe(true);
  });

  it('keeps a section when one of its own settings matches', () => {
    const retrieval = SECTIONS.find((s) => s.id === 'retrieval')!;
    expect(
      sectionMatches(
        retrieval,
        [setting('rag.chunkSize', 'Chunk size')],
        'Search & retrieval',
        'How documents are split',
        'chunk',
      ),
    ).toBe(true);
    expect(
      sectionMatches(
        retrieval,
        [setting('rag.chunkSize', 'Chunk size')],
        'Search & retrieval',
        'How documents are split',
        'unnamed',
      ),
    ).toBe(false);
  });

  it('finds a card-only section by what it does, not by a setting', () => {
    const jobs = SECTIONS.find((s) => s.id === 'jobs')!;
    const access = SECTIONS.find((s) => s.id === 'access')!;
    expect(
      sectionMatches(jobs, [], 'Background jobs', 'Indexing queue', 'queue'),
    ).toBe(true);
    expect(
      sectionMatches(access, [], 'Access & integrations', 'Keys', 'webhook'),
    ).toBe(true);
    expect(
      sectionMatches(jobs, [], 'Background jobs', 'Indexing queue', 'chunk'),
    ).toBe(false);
  });

  it('does not match a section for a setting owned by another one', () => {
    const voice = SECTIONS.find((s) => s.id === 'voice')!;
    expect(
      sectionMatches(
        voice,
        [setting('rag.rerank', 'Rerank candidates')],
        'Voice & speech',
        'Dictation',
        'rerank',
      ),
    ).toBe(false);
  });
});
