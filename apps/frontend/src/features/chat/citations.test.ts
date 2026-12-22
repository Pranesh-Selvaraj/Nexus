import { describe, expect, it } from 'vitest';

import type { Source } from '@nexus/contracts';

import {
  citationHref,
  citationLabel,
  groupSources,
  linkifyCitations,
  parseCitationHref,
  relevanceBand,
} from './citations';

function source(
  id: string,
  documentId: string,
  extra: Partial<Source> = {},
): Source {
  return {
    id,
    documentId,
    title: documentId,
    content: `passage ${id}`,
    page: null,
    similarity: 0.6,
    ...extra,
  } as Source;
}

describe('parseCitationHref', () => {
  it('reads internal citation links', () => {
    expect(parseCitationHref(citationHref(3))).toBe(3);
    expect(parseCitationHref('#cite-12')).toBe(12);
  });

  it('ignores anything else', () => {
    expect(parseCitationHref(undefined)).toBeNull();
    expect(parseCitationHref('#cite-0')).toBeNull();
    expect(parseCitationHref('https://example.com#cite-2')).toBeNull();
    expect(parseCitationHref('#cite-x')).toBeNull();
  });
});

describe('linkifyCitations', () => {
  it('links bare citation markers', () => {
    expect(linkifyCitations('Retrieval is hybrid [1] and fused [12].')).toBe(
      'Retrieval is hybrid [1](#cite-1) and fused [12](#cite-12).',
    );
  });

  it('never rewrites fenced code blocks', () => {
    const content = 'Answer [1]\n```ts\nconst x = list[1];\n```\nafter [2]';
    expect(linkifyCitations(content)).toBe(
      'Answer [1](#cite-1)\n```ts\nconst x = list[1];\n```\nafter [2](#cite-2)',
    );
  });

  it('never rewrites inline code', () => {
    expect(linkifyCitations('Use `list[1]` but cite [1].')).toBe(
      'Use `list[1]` but cite [1](#cite-1).',
    );
  });

  it('leaves an existing link alone', () => {
    expect(linkifyCitations('Already [1](#cite-1) linked')).toBe(
      'Already [1](#cite-1) linked',
    );
  });

  it('toggles fence state once per fence line', () => {
    const content = '```\na [1]\n```\n[1]';
    expect(linkifyCitations(content).endsWith('[1](#cite-1)')).toBe(true);
  });
});

describe('groupSources', () => {
  it('groups passages of one document under its citation number', () => {
    const groups = groupSources([
      source('a', 'doc-a', { citationNumber: 1, similarity: 0.5 }),
      source('b', 'doc-b', { citationNumber: 2, similarity: 0.8 }),
      source('c', 'doc-a', { citationNumber: 1, similarity: 0.9 }),
    ]);

    expect(groups.map((group) => [group.number, group.documentId])).toEqual([
      [1, 'doc-a'],
      [2, 'doc-b'],
    ]);
    // Every group carries its evidence lane; absent means My source.
    expect(groups.map((group) => group.lane)).toEqual(['learner', 'learner']);
    // Passages are ordered by relevance inside the group.
    expect(groups[0]?.passages.map((passage) => passage.id)).toEqual([
      'c',
      'a',
    ]);
    expect(groups[0]?.relevance).toBeCloseTo(0.9);
  });

  it('numbers documents by first appearance when the server sent no number', () => {
    const groups = groupSources([
      source('a', 'doc-a'),
      source('b', 'doc-b'),
      source('c', 'doc-a'),
    ]);
    expect(groups.map((group) => group.number)).toEqual([1, 2]);
  });

  it('marks a document cited when any of its passages was cited', () => {
    const groups = groupSources([
      source('a', 'doc-a', { cited: false }),
      source('b', 'doc-a', { cited: true }),
    ]);
    expect(groups[0]?.cited).toBe(true);
  });

  it('labels a researched document and does not merge it into a learner one', () => {
    const groups = groupSources([
      source('a', 'doc-a', {
        citationNumber: 1,
        lane: 'researched',
        title: 'web article',
      }),
      source('b', 'doc-b', {
        citationNumber: 2,
        lane: 'learner',
        title: 'notes.txt',
      }),
    ]);
    expect(groups.map((group) => [group.title, group.lane])).toEqual([
      ['web article', 'researched'],
      ['notes.txt', 'learner'],
    ]);
  });

  it('sorts groups by citation number', () => {
    const groups = groupSources([
      source('b', 'doc-b', { citationNumber: 2 }),
      source('a', 'doc-a', { citationNumber: 1 }),
    ]);
    expect(groups.map((group) => group.number)).toEqual([1, 2]);
  });
});

describe('relevanceBand', () => {
  it('bands similarity instead of implying precision', () => {
    expect(relevanceBand(0.9)).toBe('high');
    expect(relevanceBand(0.75)).toBe('high');
    expect(relevanceBand(0.6)).toBe('medium');
    expect(relevanceBand(0.2)).toBe('low');
    expect(relevanceBand(0)).toBe('unknown');
    expect(relevanceBand(null)).toBe('unknown');
    expect(relevanceBand(undefined)).toBe('unknown');
  });
});

describe('citationLabel', () => {
  it('names the number and the document', () => {
    const [group] = groupSources([source('a', 'doc-a', { citationNumber: 4 })]);
    expect(citationLabel(group!)).toBe('Source 4 · doc-a');
  });
});
