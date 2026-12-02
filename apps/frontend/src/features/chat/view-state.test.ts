import { describe, expect, it } from 'vitest';

import {
  EMPTY_VIEW_STATE,
  readViewState,
  viewStateKey,
  writeViewState,
} from './view-state';

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    size: () => map.size,
  };
}

describe('viewStateKey', () => {
  it('namespaces per topic and per conversation', () => {
    expect(viewStateKey('topic-1', 'conv-1')).toBe(
      'nexus.chatView.topic-1.conv-1',
    );
    expect(viewStateKey('topic-1', null)).toBe('nexus.chatView.topic-1.new');
  });
});

describe('readViewState', () => {
  it('returns the saved draft and scroll position', () => {
    const store = fakeStorage();
    writeViewState(store, 'k', { draft: 'half a thought', scrollTop: 240 });
    expect(readViewState(store, 'k')).toEqual({
      draft: 'half a thought',
      scrollTop: 240,
    });
  });

  it('returns empty state for a missing key', () => {
    expect(readViewState(fakeStorage(), 'missing')).toEqual(EMPTY_VIEW_STATE);
  });

  it('survives malformed or partial entries', () => {
    const store = fakeStorage();
    store.setItem('bad', 'not json');
    store.setItem('partial', JSON.stringify({ draft: 42, scrollTop: -8 }));
    expect(readViewState(store, 'bad')).toEqual(EMPTY_VIEW_STATE);
    expect(readViewState(store, 'partial')).toEqual({
      draft: '',
      scrollTop: 0,
    });
  });
});

describe('writeViewState', () => {
  it('drops an entry that carries nothing', () => {
    const store = fakeStorage();
    writeViewState(store, 'k', { draft: '', scrollTop: 0 });
    expect(store.size()).toBe(0);
  });

  it('keeps a draft with no scroll, and the reverse', () => {
    const store = fakeStorage();
    writeViewState(store, 'draft', { draft: 'x', scrollTop: 0 });
    writeViewState(store, 'scroll', { draft: '', scrollTop: 12 });
    expect(readViewState(store, 'draft').draft).toBe('x');
    expect(readViewState(store, 'scroll').scrollTop).toBe(12);
  });
});
