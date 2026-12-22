import { useEffect, useSyncExternalStore } from 'react';

/**
 * Document title, composed from the app name and the most specific title a
 * mounted view has claimed. Keyed and prioritised so nested views do not fight
 * over it: the shell claims a route title at priority 0, a topic at 1, an open
 * conversation at 2 — closing the conversation falls back to the topic instead
 * of the app name.
 */
interface TitleClaim {
  title: string;
  priority: number;
}

const claims = new Map<string, TitleClaim>();
let appName = 'Nexus';
const listeners = new Set<() => void>();

function baseTitle(): string {
  return `${appName} · grounded learning workspace`;
}

function emit(): void {
  for (const listener of listeners) listener();
}

function apply(): void {
  if (typeof document === 'undefined') return;
  let best: TitleClaim | null = null;
  for (const claim of claims.values()) {
    if (!best || claim.priority >= best.priority) best = claim;
  }
  document.title = best ? `${best.title} · ${appName}` : baseTitle();
}

export function getDocumentTitle(): string {
  if (typeof document === 'undefined') return baseTitle();
  return document.title;
}

export function setAppName(name: string): void {
  appName = name.trim() || 'Nexus';
  apply();
  emit();
}

export function setDocumentTitle(
  key: string,
  title: string,
  priority = 1,
): void {
  const clean = title.replace(/\s+/g, ' ').trim();
  if (!clean) {
    claims.delete(key);
  } else {
    claims.set(key, { title: clean, priority });
  }
  apply();
  emit();
}

export function clearDocumentTitle(key: string): void {
  if (claims.delete(key)) {
    apply();
    emit();
  }
}

/** Claim the title for as long as this view is mounted with a title. */
export function useDocumentTitle(
  key: string,
  title: string | null | undefined,
  priority = 1,
): void {
  useEffect(() => {
    if (!title) return;
    setDocumentTitle(key, title, priority);
    return () => clearDocumentTitle(key);
  }, [key, title, priority]);
}

export function subscribeDocumentTitle(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Current document title, for tests and components that show it. */
export function useDocumentTitleValue(): string {
  return useSyncExternalStore(
    subscribeDocumentTitle,
    () => {
      let best: TitleClaim | null = null;
      for (const claim of claims.values()) {
        if (!best || claim.priority >= best.priority) best = claim;
      }
      return best ? `${best.title} · ${appName}` : baseTitle();
    },
    () => baseTitle(),
  );
}
