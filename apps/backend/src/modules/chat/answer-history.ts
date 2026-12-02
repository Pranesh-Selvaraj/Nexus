/**
 * Answers per turn.
 *
 * Regenerating used to replace the previous answer, which threw away the one
 * thing a learner often wants to compare against. Every answer for a turn is now
 * kept, with one of them active: the row's own `content`/`sources`/`usage` are a
 * denormalised copy of the active version so every existing query keeps working,
 * and this module owns the version list and the active index.
 *
 * Pure: the storage shape is what needs testing, not the SQL around it.
 */

export interface AnswerVersion {
  content: string;
  sources: unknown[] | null;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  } | null;
  createdAt: string;
}

export interface AnswerHistory {
  /** Index into `versions` of the version the row currently shows. */
  active: number;
  /** Oldest first, capped by `MAX_VERSIONS`. */
  versions: AnswerVersion[];
}

/** Five regenerations is plenty to compare; older ones are dropped. */
export const MAX_VERSIONS = 5;

/** An empty history for a row that has never been regenerated. */
export function emptyHistory(): AnswerHistory {
  return { active: 0, versions: [] };
}

/**
 * Seed a history from a row's current answer, then append the new one. Used when
 * an answer is (re)generated: the row's existing content becomes version 0 if no
 * history exists yet, so the first regeneration does not lose the first answer.
 */
export function appendVersion(
  history: AnswerHistory | null,
  current: AnswerVersion | null,
  next: AnswerVersion,
): AnswerHistory {
  const versions = [...(history?.versions ?? [])];
  // A row written before this feature has content but no history: keep it.
  if (versions.length === 0 && current) versions.push(current);
  versions.push(next);
  const capped = versions.slice(-MAX_VERSIONS);
  return { active: capped.length - 1, versions: capped };
}

/** The version a row should show, or null when there is nothing stored. */
export function activeVersion(
  history: AnswerHistory | null,
): AnswerVersion | null {
  if (!history || history.versions.length === 0) return null;
  const index = Math.min(
    Math.max(history.active, 0),
    history.versions.length - 1,
  );
  return history.versions[index] ?? null;
}

/** Move to another version; out-of-range indexes leave the history unchanged. */
export function selectVersion(
  history: AnswerHistory,
  index: number,
): AnswerHistory {
  if (!Number.isInteger(index)) return history;
  if (index < 0 || index >= history.versions.length) return history;
  return { ...history, active: index };
}

/** "2 of 3", 1-based, for the message footer. */
export function versionLabel(history: AnswerHistory | null): string | null {
  if (!history || history.versions.length <= 1) return null;
  return `${history.active + 1} of ${history.versions.length}`;
}

/** True when the row's stored answer differs from the history's active version. */
export function isHistoryInSync(
  history: AnswerHistory | null,
  content: string,
): boolean {
  const version = activeVersion(history);
  if (!version) return true;
  return version.content === content;
}
