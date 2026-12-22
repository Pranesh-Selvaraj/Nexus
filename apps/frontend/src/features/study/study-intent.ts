/**
 * "Start studying this topic now."
 *
 * Home's Study buttons navigate to the topic's Practice tab and ask it to begin
 * the session immediately. The request is parked here and taken when the topic
 * page mounts, because a dispatch alone is lost if the page is not mounted yet —
 * the same pattern `members-intent` uses.
 *
 * A study intent is either the topic's own "Study now" (whatever work is
 * available) or a tutor-plan session with the exact card and question counts
 * the plan promised. The counts travel with the intent so the session cannot
 * silently outgrow the plan between Home and Practice.
 */
export interface TutorSessionSpec {
  cards: number;
  questions: number;
  minutes: number;
}

export type StudyIntent =
  { mode: 'study' } | { mode: 'tutor'; spec: TutorSessionSpec };

let pending: { topicId: string; intent: StudyIntent } | null = null;

export function requestStudy(topicId: string): void {
  pending = { topicId, intent: { mode: 'study' } };
}

export function requestTutorStudy(
  topicId: string,
  spec: TutorSessionSpec,
): void {
  pending = { topicId, intent: { mode: 'tutor', spec } };
}

/**
 * Peek at the parked request without clearing it.
 *
 * Reading it in a `useState` initializer and clearing there breaks under React
 * StrictMode, which runs initializers twice: the first call consumes the
 * request, the second returns null and the session never starts. The caller
 * clears it in an effect instead.
 */
export function peekStudyIntent(topicId: string): StudyIntent | null {
  return pending?.topicId === topicId ? pending.intent : null;
}

export function hasStudyIntent(topicId: string): boolean {
  return pending?.topicId === topicId;
}

/** Clear the parked request once the session has been started. */
export function clearStudyIntent(topicId: string): void {
  if (pending?.topicId === topicId) pending = null;
}
