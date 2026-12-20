import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'nexus.sidebarWidth';
export const SIDEBAR_WIDTH_DEFAULT = 248;
export const SIDEBAR_WIDTH_MIN = 208;
export const SIDEBAR_WIDTH_MAX = 380;
const listeners = new Set<() => void>();

export function clampSidebarWidth(value: number): number {
  if (!Number.isFinite(value)) return SIDEBAR_WIDTH_DEFAULT;
  return Math.min(
    SIDEBAR_WIDTH_MAX,
    Math.max(SIDEBAR_WIDTH_MIN, Math.round(value)),
  );
}

function read(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === null
      ? SIDEBAR_WIDTH_DEFAULT
      : clampSidebarWidth(Number(raw));
  } catch {
    return SIDEBAR_WIDTH_DEFAULT;
  }
}

let width = read();

function emit(): void {
  for (const listener of listeners) listener();
}

/**
 * Width of the desktop rail, remembered per device.
 *
 * 248 px fits short topic names but truncates most conversation titles; a rail
 * that can be dragged wider (or narrower) is a per-person preference, not a
 * global setting, so it lives beside the collapsed flag in localStorage.
 */
export function useSidebarWidth(): [number, (next: number) => void] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => width,
    () => SIDEBAR_WIDTH_DEFAULT,
  );

  const set = useCallback((next: number) => {
    const clamped = clampSidebarWidth(next);
    if (clamped === width) return;
    width = clamped;
    try {
      localStorage.setItem(STORAGE_KEY, String(clamped));
    } catch {
      // Private mode: the width still applies for this session.
    }
    emit();
  }, []);

  return [value, set];
}
