/**
 * Open conversation tabs in the chat pane.
 *
 * The History column lists every conversation in the topic; tabs are the few
 * the learner is actively moving between (most recently opened on the right,
 * capped at eight). Stored per topic on this device: switching topics or
 * reloading brings the same tabs back, and closing a tab is not deleting the
 * conversation.
 */
export const MAX_CHAT_TABS = 8;

export function chatTabsKey(workspaceId: string): string {
  return `nexus.chatTabs.${workspaceId}`;
}

export function parseChatTabs(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const ids = parsed.filter(
      (value): value is string => typeof value === 'string' && value !== '',
    );
    return [...new Set(ids)].slice(-MAX_CHAT_TABS);
  } catch {
    return [];
  }
}

export function addChatTab(tabs: readonly string[], id: string): string[] {
  if (tabs.includes(id)) return [...tabs];
  return [...tabs, id].slice(-MAX_CHAT_TABS);
}

export function closeChatTab(tabs: readonly string[], id: string): string[] {
  return tabs.filter((tab) => tab !== id);
}

export function readChatTabs(workspaceId: string): string[] {
  try {
    return parseChatTabs(localStorage.getItem(chatTabsKey(workspaceId)));
  } catch {
    return [];
  }
}

export function writeChatTabs(
  workspaceId: string,
  tabs: readonly string[],
): void {
  try {
    localStorage.setItem(chatTabsKey(workspaceId), JSON.stringify(tabs));
  } catch {
    // Private mode: the tabs still work for this session.
  }
}
