/**
 * Citation numbers belong to the conversation, not to the answer.
 *
 * A learner comes back three answers later and reads "source 3" — it has to be
 * the same document it was before, or the citation is worse than useless. So a
 * document keeps the number it first received in that conversation, and new
 * documents take the next free one.
 *
 * Pure on purpose: the numbering rule is the thing worth testing, not the
 * database read that feeds it.
 */

export interface DocumentRef {
  documentId: string;
}

/** Document ids in the order they were first cited in a conversation. */
export function documentOrder(
  previousMessages: readonly { sources: readonly DocumentRef[] | null }[],
): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  for (const message of previousMessages) {
    for (const source of message.sources ?? []) {
      if (seen.has(source.documentId)) continue;
      seen.add(source.documentId);
      order.push(source.documentId);
    }
  }
  return order;
}

/**
 * Number one answer's sources: earlier documents keep their number, a document
 * cited for the first time takes the next one. Several passages from the same
 * document share a number (they are facets of one source).
 */
export function assignCitationNumbers<T extends DocumentRef>(
  fresh: readonly T[],
  previousMessages: readonly { sources: readonly DocumentRef[] | null }[],
): (T & { citationNumber: number })[] {
  const order = documentOrder(previousMessages);
  return fresh.map((source) => {
    let index = order.indexOf(source.documentId);
    if (index === -1) {
      order.push(source.documentId);
      index = order.length - 1;
    }
    return { ...source, citationNumber: index + 1 };
  });
}
