import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'nexus.sidebarCollapsed';
const listeners = new Set<() => void>();

let collapsed = read();

function read(): boolean {
  try {
    // The compact 56 px rail is the default; an explicit expand stores '0'.
    return localStorage.getItem(STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

function emit(): void {
  for (const listener of listeners) listener();
}

/**
 * Collapsed state of the shell's navigation column, shared by every sidebar
 * instance (desktop rail and mobile drawer) and remembered per device.
 *
 * A module-level store rather than context: the sidebar is rendered in two
 * places, and a collapse that only applies to one of them would look like a bug.
 * Called with no argument it is a reader; `toggle` mutates.
 */
export function useSidebarCollapsed(): [boolean, () => void] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => collapsed,
    () => false,
  );

  const toggle = useCallback(() => {
    collapsed = !collapsed;
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      // Private mode: the rail still collapses for this session.
    }
    emit();
  }, []);

  return [value, toggle];
}
