/**
 * "Ask this question in a topic's chat."
 *
 * Home's Ask composer navigates to the chosen topic's Learn view and parks the
 * question here so the chat mounts with it in the composer, focused and
 * editable — never auto-sent. The same peek/clear pattern as `study-intent`
 * keeps React StrictMode from consuming the draft twice.
 */
let pending: { topicId: string; text: string } | null = null;

export function requestChatDraft(topicId: string, text: string): void {
  const cleaned = text.trim();
  if (!topicId || !cleaned) return;
  pending = { topicId, text: cleaned };
}

/** Peek without clearing; the topic clears the intent in an effect. */
export function peekChatDraft(topicId: string): string | null {
  return pending?.topicId === topicId ? pending.text : null;
}

export function clearChatDraft(topicId: string): void {
  if (pending?.topicId === topicId) pending = null;
}
