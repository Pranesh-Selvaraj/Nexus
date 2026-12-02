import { describe, expect, it } from 'vitest';

import {
  filterMentions,
  mentionQuery,
  removeMentionToken,
  scopeLabel,
  type MentionDocument,
} from './mentions';

const documents: MentionDocument[] = [
  { id: 'a', title: 'Chapter 3 — Photosynthesis', fileType: 'pdf' },
  { id: 'b', title: 'Lecture notes week 2', fileType: 'md' },
  { id: 'c', title: 'Exam feedback', fileType: 'txt' },
];

describe('mentionQuery', () => {
  it('opens on a bare @ at the start of a line', () => {
    expect(mentionQuery('@', 1)).toEqual({ query: '', start: 0 });
    expect(mentionQuery('@chap', 5)).toEqual({ query: 'chap', start: 0 });
  });

  it('opens after a space mid-line', () => {
    expect(mentionQuery('compare @lect', 13)).toEqual({
      query: 'lect',
      start: 8,
    });
  });

  it('stays closed inside a word or an email address', () => {
    expect(mentionQuery('user@example.com', 16)).toBeNull();
    expect(mentionQuery('name@host', 9)).toBeNull();
  });

  it('does not span a space or a second @', () => {
    expect(mentionQuery('@chapter 3', 10)).toBeNull();
    expect(mentionQuery('@a@b', 4)).toBeNull();
  });

  it('is per line', () => {
    expect(mentionQuery('@a\nsecond line', 15)).toBeNull();
  });
});

describe('filterMentions', () => {
  it('lists everything for an empty query', () => {
    expect(filterMentions(documents, '')).toHaveLength(3);
  });

  it('matches titles case-insensitively', () => {
    expect(filterMentions(documents, 'PHOTO').map((doc) => doc.id)).toEqual([
      'a',
    ]);
  });

  it('never offers a source that is already scoped', () => {
    expect(filterMentions(documents, '', ['a']).map((doc) => doc.id)).toEqual([
      'b',
      'c',
    ]);
  });

  it('returns nothing when nothing matches', () => {
    expect(filterMentions(documents, 'zzz')).toEqual([]);
  });
});

describe('removeMentionToken', () => {
  it('removes the token and its surrounding space', () => {
    expect(removeMentionToken('compare @lect and contrast', 8, 13)).toEqual({
      text: 'compare and contrast',
      caret: 8,
    });
  });

  it('keeps the rest of the sentence intact', () => {
    expect(removeMentionToken('@a what is this', 0, 2)).toEqual({
      text: 'what is this',
      caret: 0,
    });
  });

  it('leaves a single word with no stray spaces', () => {
    expect(removeMentionToken('@a', 0, 2)).toEqual({ text: '', caret: 0 });
  });
});

describe('scopeLabel', () => {
  it('names the scope in words', () => {
    expect(scopeLabel([])).toBe('All sources');
    expect(scopeLabel([documents[0]!])).toBe(
      'Only “Chapter 3 — Photosynthesis”',
    );
    expect(scopeLabel([documents[0]!, documents[1]!])).toBe('Only 2 sources');
  });
});
