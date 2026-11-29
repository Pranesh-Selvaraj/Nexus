import { describe, expect, it } from 'vitest';

import {
  capabilitiesForKind,
  TOPIC_CAPABILITIES,
  TOPIC_KIND_LABELS,
  topicKindSchema,
} from './workspaces.js';

/**
 * The capability map is the product rule: what a topic *is* decides which
 * features exist for it (issue #150). These assertions are deliberately blunt,
 * because a quiet change here silently removes features from someone's topic.
 */
describe('topic kinds', () => {
  it('offers every kind with a label and a hint', () => {
    for (const kind of topicKindSchema.options) {
      expect(TOPIC_KIND_LABELS[kind].label.length).toBeGreaterThan(0);
      expect(TOPIC_KIND_LABELS[kind].hint.length).toBeGreaterThan(0);
      expect(TOPIC_CAPABILITIES[kind]).toBeDefined();
    }
  });

  it('gives every kind chat, practice and notes', () => {
    for (const kind of topicKindSchema.options) {
      const capabilities = capabilitiesForKind(kind);
      expect(capabilities.chat).toBe(true);
      expect(capabilities.practice).toBe(true);
      expect(capabilities.notes).toBe(true);
    }
  });

  it('keeps language features to the language kind', () => {
    const language = capabilitiesForKind('language');
    expect(language.vocabulary).toBe(true);
    expect(language.dictation).toBe(true);
    expect(language.pronunciation).toBe(true);
    expect(language.cefr).toBe(true);
    expect(language.voiceTutor).toBe(true);

    for (const kind of [
      'technology',
      'science',
      'art',
      'music',
      'general',
    ] as const) {
      const capabilities = capabilitiesForKind(kind);
      expect(capabilities.vocabulary).toBe(false);
      expect(capabilities.dictation).toBe(false);
      expect(capabilities.pronunciation).toBe(false);
      expect(capabilities.cefr).toBe(false);
      expect(capabilities.voiceTutor).toBe(false);
    }
  });

  it('falls back to general for an unknown stored kind', () => {
    expect(capabilitiesForKind(undefined)).toEqual(TOPIC_CAPABILITIES.general);
    expect(capabilitiesForKind('astrology')).toEqual(
      TOPIC_CAPABILITIES.general,
    );
  });
});
