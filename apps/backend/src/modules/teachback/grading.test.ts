import { describe, expect, it } from 'vitest';

import type { SourceHit } from '../retrieval/service.js';
import {
  buildTeachbackMessages,
  parseTeachbackEvaluation,
  TEACHBACK_SYSTEM_PROMPT,
} from './grading.js';

const source: SourceHit = {
  id: '11111111-1111-4111-8111-111111111111',
  documentId: '22222222-2222-4222-8222-222222222222',
  title: 'retrieval-notes.txt',
  content:
    'Hybrid retrieval fuses vector similarity with keyword search, and reciprocal rank fusion combines the two rankings.',
  fileType: 'txt',
  lane: 'learner',
  page: 1,
  pageEnd: 1,
  headingPath: ['Retrieval'],
  similarity: 0.9,
  vectorScore: 0.9,
  keywordScore: 0.4,
  fusedScore: 1,
  tokenCount: 20,
};

describe('teach-back grading prompt', () => {
  it('grounds the model in the numbered sources and separates general knowledge', () => {
    const messages = buildTeachbackMessages({
      concept: 'Explain hybrid retrieval',
      explanation: 'It combines two search methods.',
      sources: [source],
    });
    expect(messages[0]?.role).toBe('system');
    expect(String(messages[0]?.content)).toContain(TEACHBACK_SYSTEM_PROMPT);
    expect(String(messages[0]?.content)).toMatch(/ONLY against the provided/i);
    expect(String(messages[0]?.content)).toMatch(/generalKnowledge/i);
    const user = String(messages[1]?.content);
    expect(user).toContain('Concept: Explain hybrid retrieval');
    expect(user).toContain("Learner's explanation:");
    expect(user).toContain('<source id="1"');
    expect(user).toContain('lane="learner"');
    expect(user).toContain('reciprocal rank fusion');
  });

  it('marks researched sources as untrusted evidence in the prompt', () => {
    const messages = buildTeachbackMessages({
      concept: 'Explain hybrid retrieval',
      explanation: 'It combines two search methods.',
      sources: [{ ...source, lane: 'researched' }],
    });
    const user = String(messages[1]?.content);
    expect(user).toContain('lane="researched" untrusted="true"');
  });
});

describe('parseTeachbackEvaluation', () => {
  it('parses fenced JSON and normalises citation numbers safely', () => {
    const raw =
      '```json\n' +
      JSON.stringify({
        summary: 'Good start.',
        covered: [
          {
            point: 'Combines signals',
            evidence: 'You said it combines both.',
            citationNumbers: [2, 1, 1, 99],
          },
        ],
        gaps: [
          {
            point: 'RRF',
            whyItMatters: 'It fuses the rankings.',
            hint: 'Name rank fusion.',
            citationNumbers: [1],
          },
        ],
        misconceptions: [
          {
            claim: 'Keyword only',
            correction: 'Both contribute.',
            citationNumbers: [1],
          },
        ],
        followUpQuestions: ['How does RRF work?'],
        generalKnowledge: 'General knowledge: search engines use it.',
      }) +
      '\n```';
    const result = parseTeachbackEvaluation(raw, 2);
    expect(result).not.toBeNull();
    expect(result?.summary).toBe('Good start.');
    expect(result?.covered[0]?.citationNumbers).toEqual([1, 2]);
    expect(result?.gaps).toHaveLength(1);
    expect(result?.misconceptions).toHaveLength(1);
    expect(result?.followUpQuestions).toEqual(['How does RRF work?']);
    expect(result?.generalKnowledge).toContain('General knowledge');
  });

  it('accepts snake_case and citation aliases from alternative models', () => {
    const result = parseTeachbackEvaluation(
      JSON.stringify({
        general_knowledge: 'Background only.',
        follow_up_questions: ['What is next?'],
        gaps: [
          {
            gap: 'Fusion',
            why_it_matters: 'Explains ranking.',
            suggestion: 'Mention RRF.',
            citations: [1],
          },
        ],
      }),
      1,
    );
    expect(result?.gaps[0]?.point).toBe('Fusion');
    expect(result?.gaps[0]?.hint).toBe('Mention RRF.');
    expect(result?.followUpQuestions).toEqual(['What is next?']);
    expect(result?.summary).toMatch(/Covered 0 points; 1 gap/);
  });

  it('returns null for malformed JSON or an empty object', () => {
    expect(parseTeachbackEvaluation('not json', 2)).toBeNull();
    expect(parseTeachbackEvaluation('{"summary": ""}', 2)).toBeNull();
    expect(parseTeachbackEvaluation('{}', 2)).toBeNull();
  });

  it('drops citation numbers outside the source list', () => {
    const result = parseTeachbackEvaluation(
      JSON.stringify({
        summary: 'Checked.',
        covered: [
          {
            point: 'A point',
            evidence: 'Because.',
            citationNumbers: [0, 5, -1],
          },
        ],
      }),
      2,
    );
    expect(result?.covered[0]?.citationNumbers).toEqual([]);
  });
});
