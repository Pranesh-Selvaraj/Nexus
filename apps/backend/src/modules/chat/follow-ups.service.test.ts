import { describe, expect, it } from 'vitest';

import { parseFollowUps } from './follow-ups.service.js';

describe('parseFollowUps', () => {
  it('reads a JSON object, with or without code fences', () => {
    expect(
      parseFollowUps(
        '```json\n{"follow_ups": ["Why?", "How so?", "What next?"]}\n```',
      ),
    ).toEqual(['Why?', 'How so?', 'What next?']);
    expect(
      parseFollowUps('Sure! {"followUps": ["One follow up", "Two follow up"]}'),
    ).toEqual(['One follow up', 'Two follow up']);
  });

  it('falls back to bullet or numbered lines when the JSON is malformed', () => {
    expect(
      parseFollowUps('Here you go:\n1. First follow-up\n2. Second follow-up'),
    ).toEqual(['First follow-up', 'Second follow-up']);
  });

  it('caps at three, dedupes, drops too-short or too-long strings', () => {
    const items = parseFollowUps(
      JSON.stringify({
        follow_ups: [
          'ok',
          'A real question here?',
          'a real question here?',
          'x'.repeat(200),
          'Second real question?',
          'Third real question?',
          'Fourth real question?',
        ],
      }),
    );
    expect(items).toEqual([
      'A real question here?',
      'Second real question?',
      'Third real question?',
    ]);
  });

  it('returns nothing for empty or non-list replies', () => {
    expect(parseFollowUps('')).toEqual([]);
    expect(parseFollowUps('{"follow_ups": "nope"}')).toEqual([]);
    expect(parseFollowUps('No suggestions.')).toEqual([]);
  });
});
