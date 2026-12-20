/**
 * "Start studying this topic now."
 *
 * Home's Study now buttons navigate to the topic's Practice tab and ask it to
 * begin the session immediately. The request is parked here and taken when the
 * topic page mounts, because a dispatch alone is lost if the page is not mounted
 * yet — the same pattern `members-intent` uses.
 */
let pending: string | null = null;

export function requestStudy(topicId: string): void {
  pending = topicId;
}

/**
 * Peek at the parked request without clearing it.
 *
 * Reading it in a `useState` initializer and clearing there breaks under React
 * StrictMode, which runs initializers twice: the first call consumes the
 * request, the second returns false and the session never starts. The caller
 * clears it in an effect instead.
 */
export function hasStudyIntent(topicId: string): boolean {
  return pending === topicId;
}

/** Clear the parked request once the session has been started. */
export function clearStudyIntent(topicId: string): void {
  if (pending === topicId) pending = null;
}
