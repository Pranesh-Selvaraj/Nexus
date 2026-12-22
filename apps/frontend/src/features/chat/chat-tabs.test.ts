import { describe, expect, it } from 'vitest';

import {
  addChatTab,
  closeChatTab,
  MAX_CHAT_TABS,
  parseChatTabs,
} from './chat-tabs';

describe('chat tabs', () => {
  it('parses stored ids, dedupes and ignores junk', () => {
    expect(parseChatTabs(null)).toEqual([]);
    expect(parseChatTabs('not json')).toEqual([]);
    expect(parseChatTabs('{"a":1}')).toEqual([]);
    expect(parseChatTabs('["a", 3, "", "a", "b"]')).toEqual(['a', 'b']);
  });

  it('keeps the newest eight and does not duplicate an open tab', () => {
    let tabs: string[] = [];
    for (let index = 0; index < 10; index += 1) {
      tabs = addChatTab(tabs, `c${index}`);
    }
    expect(tabs).toHaveLength(MAX_CHAT_TABS);
    expect(tabs[0]).toBe('c2');
    expect(tabs.at(-1)).toBe('c9');
    expect(addChatTab(tabs, 'c5')).toEqual(tabs);
  });

  it('closing removes only that tab', () => {
    expect(closeChatTab(['a', 'b', 'c'], 'b')).toEqual(['a', 'c']);
    expect(closeChatTab(['a'], 'missing')).toEqual(['a']);
  });
});
