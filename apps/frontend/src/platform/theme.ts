import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'nexus.theme';
const listeners = new Set<() => void>();

/** `system` follows the OS and is the default; the other two are explicit. */
export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

const PREFERENCES: readonly ThemePreference[] = ['dark', 'light', 'system'];

export function isThemePreference(value: unknown): value is ThemePreference {
  return (
    typeof value === 'string' &&
    (PREFERENCES as readonly string[]).includes(value)
  );
}

/**
 * Which theme a preference resolves to. Pure so the mapping (and the invalid
 * value fallback) can be tested without a browser.
 */
export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === 'light') return 'light';
  if (preference === 'dark') return 'dark';
  return systemPrefersDark ? 'dark' : 'light';
}

/**
 * No stored choice follows the operating system. Light and dark are both
 * complete palettes; the OS already knows which one the person expects.
 */
function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isThemePreference(stored) ? stored : 'system';
  } catch {
    return 'system';
  }
}

let preference: ThemePreference = readPreference();

function systemPrefersDark(): boolean {
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-color-scheme: dark)').matches
  );
}

/** Apply the resolved theme to `<html data-theme>` (idempotent). */
export function applyTheme(
  theme: ResolvedTheme = resolveTheme(preference, systemPrefersDark()),
): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'light' ? '#ffffff' : '#09090b');
}

export function currentPreference(): ThemePreference {
  return preference;
}

function emit(): void {
  for (const listener of listeners) listener();
}

/** Persist a preference and apply it immediately. */
export function setTheme(next: ThemePreference): void {
  preference = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Private mode: the choice applies for this session only.
  }
  applyTheme();
  emit();
}

/** Follow OS changes while the preference is `system`. */
export function watchSystemTheme(): () => void {
  if (typeof matchMedia !== 'function') return () => undefined;
  const list = matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => {
    if (preference === 'system') applyTheme();
  };
  list.addEventListener('change', onChange);
  return () => list.removeEventListener('change', onChange);
}

/**
 * The preference, for the Appearance control. A module store rather than
 * context: the value is needed by the shell and by Settings, and a theme that
 * applied to only one of them would look like a bug.
 */
export function useThemePreference(): [
  ThemePreference,
  (next: ThemePreference) => void,
] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => preference,
    () => 'system' as ThemePreference,
  );
  return [value, setTheme];
}
