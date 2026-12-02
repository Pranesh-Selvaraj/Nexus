import { describe, expect, it } from 'vitest';

import {
  activeVersion,
  appendVersion,
  emptyHistory,
  isHistoryInSync,
  MAX_VERSIONS,
  selectVersion,
  versionLabel,
  type AnswerVersion,
} from './answer-history.js';

const v = (content: string): AnswerVersion => ({
  content,
  sources: null,
  usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('appendVersion', () => {
  it('keeps the first answer when the first regeneration happens', () => {
    const history = appendVersion(null, v('first'), v('second'));
    expect(history.versions.map((version) => version.content)).toEqual([
      'first',
      'second',
    ]);
    expect(history.active).toBe(1);
  });

  it('appends to an existing history without re-seeding', () => {
    let history = appendVersion(null, v('a'), v('b'));
    history = appendVersion(history, v('a'), v('c'));
    expect(history.versions.map((version) => version.content)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(history.active).toBe(2);
  });

  it('drops the oldest versions past the cap', () => {
    let history = appendVersion(null, v('0'), v('1'));
    for (let index = 2; index <= MAX_VERSIONS + 1; index += 1) {
      history = appendVersion(history, null, v(String(index)));
    }
    expect(history.versions).toHaveLength(MAX_VERSIONS);
    expect(history.versions.at(-1)?.content).toBe(String(MAX_VERSIONS + 1));
    expect(history.versions[0]?.content).not.toBe('0');
  });

  it('starts an empty history when there is nothing to keep', () => {
    expect(appendVersion(null, null, v('only'))).toEqual({
      active: 0,
      versions: [v('only')],
    });
  });
});

describe('activeVersion', () => {
  it('returns the active version, clamping a bad index', () => {
    const history = { active: 9, versions: [v('a'), v('b')] };
    expect(activeVersion(history)?.content).toBe('b');
  });

  it('returns null for an empty history', () => {
    expect(activeVersion(emptyHistory())).toBeNull();
    expect(activeVersion(null)).toBeNull();
  });
});

describe('selectVersion', () => {
  it('moves to a valid index', () => {
    const history = { active: 0, versions: [v('a'), v('b')] };
    expect(selectVersion(history, 1).active).toBe(1);
  });

  it('ignores out-of-range and non-integer indexes', () => {
    const history = { active: 0, versions: [v('a')] };
    expect(selectVersion(history, -1)).toBe(history);
    expect(selectVersion(history, 3)).toBe(history);
    expect(selectVersion(history, 0.5)).toBe(history);
  });
});

describe('versionLabel', () => {
  it('is 1-based and hidden for a single answer', () => {
    expect(versionLabel({ active: 0, versions: [v('a')] })).toBeNull();
    expect(versionLabel({ active: 1, versions: [v('a'), v('b')] })).toBe(
      '2 of 2',
    );
    expect(versionLabel(null)).toBeNull();
  });
});

describe('isHistoryInSync', () => {
  it('compares the row content with the active version', () => {
    const history = { active: 0, versions: [v('a'), v('b')] };
    expect(isHistoryInSync(history, 'a')).toBe(true);
    expect(isHistoryInSync(history, 'b')).toBe(false);
    expect(isHistoryInSync(null, 'anything')).toBe(true);
  });
});
