/**
 * "Open this topic's members dialog from somewhere else."
 *
 * The rail's topic menu can ask for the members dialog, but it lives on the topic
 * page. Navigating first and dispatching an event afterwards loses the request
 * when the page mounts, and dispatching first loses it when the page is not
 * mounted yet. So the request is also parked here, and the topic page takes it
 * when it mounts.
 */
let pending: string | null = null;

/** Event name the topic page listens for while already mounted. */
export const MEMBERS_EVENT = 'nexus:open-members';

export function requestMembers(topicId: string): void {
  pending = topicId;
  window.dispatchEvent(new CustomEvent(MEMBERS_EVENT, { detail: { topicId } }));
}

/**
 * Peek at the parked request without clearing it. Clearing happens in an effect
 * after mount: a `useState` initializer runs twice under React StrictMode, and
 * consuming the request in the first run made the second return false — so the
 * members dialog never opened from the rail in development.
 */
export function hasMembersIntent(topicId: string): boolean {
  return pending === topicId;
}

export function clearMembersIntent(topicId: string): void {
  if (pending === topicId) pending = null;
}
