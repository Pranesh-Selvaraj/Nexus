/**
 * `@` mentions scope a question to specific sources.
 *
 * Retrieval over a whole topic is the default, but "what does *this* paper say"
 * is a normal learning question. Typing `@` opens the topic's sources; picking
 * one adds a chip and sends its id with the turn, so retrieval never looks
 * outside the scope the learner set. The rules are pure so they can be tested
 * without a composer.
 */

export interface MentionDocument {
  id: string;
  title: string;
  fileType?: string | null;
}

/**
 * The active mention query, when the caret sits in an `@word` token. Mentions
 * open at the start of a line or after whitespace, never inside an email
 * address or a word.
 */
export function mentionQuery(
  input: string,
  caret: number,
): { query: string; start: number } | null {
  const before = input.slice(0, caret);
  const lineStart = before.lastIndexOf('\n') + 1;
  const line = before.slice(lineStart);
  const match = /(?:^|\s)@([^\s@]*)$/.exec(line);
  if (!match) return null;
  const tokenStartInLine = line.length - match[1]!.length - 1;
  return { query: match[1] ?? '', start: lineStart + tokenStartInLine };
}

/** Documents matching a query by title, excluding ones already scoped. */
export function filterMentions(
  documents: readonly MentionDocument[],
  query: string,
  selected: readonly string[] = [],
): MentionDocument[] {
  const needle = query.trim().toLowerCase();
  return documents.filter((document) => {
    if (selected.includes(document.id)) return false;
    if (needle === '') return true;
    return document.title.toLowerCase().includes(needle);
  });
}

/**
 * Remove the `@token` that opened the menu. The scope itself is a chip, so the
 * question text stays clean instead of carrying a mention the model must parse.
 */
export function removeMentionToken(
  input: string,
  start: number,
  caret: number,
): { text: string; caret: number } {
  const before = input.slice(0, start).replace(/\s+$/, '');
  const after = input.slice(caret).replace(/^\s+/, '');
  const joiner = before !== '' && after !== '' ? ' ' : '';
  return {
    text: `${before}${joiner}${after}`,
    caret: before.length + joiner.length,
  };
}

/** Prompt for one sentence of the scope, used above the composer. */
export function scopeLabel(selected: readonly MentionDocument[]): string {
  if (selected.length === 0) return 'All sources';
  if (selected.length === 1) return `Only “${selected[0]!.title}”`;
  return `Only ${selected.length} sources`;
}
