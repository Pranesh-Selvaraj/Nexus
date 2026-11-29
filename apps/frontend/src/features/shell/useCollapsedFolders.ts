import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'nexus.collapsedFolders';
const listeners = new Set<() => void>();

function read(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : [],
    );
  } catch {
    return new Set();
  }
}

let collapsed = read();

function emit(): void {
  for (const listener of listeners) listener();
}

/**
 * Which folders are folded shut, remembered per device (issue #137). Kept in a
 * module-level store for the same reason as the sidebar's own collapse state:
 * the rail renders in two places (desktop and the mobile drawer) and a fold that
 * only applied to one of them would look like a bug.
 */
export function useCollapsedFolders(): [
  ReadonlySet<string>,
  (id: string) => void,
] {
  const set = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => collapsed,
    () => new Set<string>(),
  );

  const toggle = useCallback((id: string) => {
    const next = new Set(collapsed);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    collapsed = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
    } catch {
      // Private mode: the fold still applies for this session.
    }
    emit();
  }, []);

  return [set, toggle];
}
