import { describe, expect, it } from 'vitest';

import {
  buildOutline,
  buildResearchNotes,
  candidateAccessAndLicence,
} from './outline.js';

describe('research outline and notes', () => {
  it('builds a four-step outline that reflects goal, level and timeframe', () => {
    const outline = buildOutline({
      goal: 'understand attention mechanisms',
      level: 'Intermediate',
      timeframe: '3 weeks',
    });
    expect(outline).toHaveLength(4);
    expect(outline[0]?.title).toBe('Orient');
    expect(outline[0]?.summary).toContain('understand attention mechanisms');
    expect(outline[1]?.summary).toContain('intermediate level');
    expect(outline[2]?.summary).toContain('Pace it across 3 weeks');
    expect(outline.every((item) => item.minutes > 0)).toBe(true);
  });

  it('gives access and licensing notes based on the domain', () => {
    const arxiv = candidateAccessAndLicence(
      'https://www.arxiv.org/abs/1706.03762',
    );
    expect(arxiv.accessNote).toMatch(/Open-access paper/);
    expect(arxiv.licenceNote).toMatch(/licence/i);

    const wiki = candidateAccessAndLicence(
      'https://en.wikipedia.org/wiki/Attention',
    );
    expect(wiki.licenceNote).toMatch(/CC BY-SA/);

    const unknown = candidateAccessAndLicence('https://example.com/post');
    expect(unknown.accessNote).toMatch(/Open web page/);
    expect(unknown.licenceNote).toMatch(/check the publisher/i);
  });

  it('states the approval gate, lane separation and refresh policy', () => {
    const notes = buildResearchNotes(3);
    expect(notes.join(' ')).toMatch(
      /Nothing is ingested without your approval/,
    );
    expect(notes.join(' ')).toMatch(/My sources only/);
    expect(notes.join(' ')).toMatch(/never refreshes/);
  });
});
