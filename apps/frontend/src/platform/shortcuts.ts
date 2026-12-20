/**
 * Keyboard shortcuts, in one place.
 *
 * The handler and the table in Settings both read this list, so a shortcut
 * cannot exist in the code and be missing from the UI (which is how shortcut
 * help usually rots). Adding one here adds it to both.
 */
export interface Shortcut {
  id: string;
  /** Key combos to show, in order. `mod` renders as ⌘ or Ctrl per platform. */
  keys: string[];
  /** What it does, as a catalogue key. */
  labelKey: string;
  /** Called by the global handler; returns true when it consumed the event. */
  run: (event: KeyboardEvent, actions: ShortcutActions) => boolean;
}

export interface ShortcutActions {
  openSettings: () => void;
  toggleSidebar: () => void;
  openPalette: () => void;
  /** Start studying: Home opens the suggested thread, Practice starts a session. */
  studyNow: () => void;
  /** Show the shortcut list without leaving the current page. */
  openShortcuts: () => void;
}

const isMod = (event: KeyboardEvent): boolean => event.ctrlKey || event.metaKey;

/** Key shown to the user for the modifier this platform actually uses. */
export function modifierLabel(): string {
  if (typeof navigator === 'undefined') return 'Ctrl';
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
    ? '⌘'
    : 'Ctrl';
}

export const SHORTCUTS: readonly Shortcut[] = [
  {
    id: 'settings',
    keys: ['mod', ','],
    labelKey: 'settings.shortcuts.openSettings',
    run: (event, actions) => {
      if (!isMod(event) || event.key !== ',') return false;
      event.preventDefault();
      actions.openSettings();
      return true;
    },
  },
  {
    id: 'palette',
    keys: ['mod', 'K'],
    labelKey: 'settings.shortcuts.openPalette',
    run: (event, actions) => {
      if (!isMod(event) || event.key.toLowerCase() !== 'k') return false;
      event.preventDefault();
      actions.openPalette();
      return true;
    },
  },
  {
    id: 'sidebar',
    keys: ['mod', 'B'],
    labelKey: 'settings.shortcuts.toggleSidebar',
    run: (event, actions) => {
      if (!isMod(event) || event.key.toLowerCase() !== 'b') return false;
      event.preventDefault();
      actions.toggleSidebar();
      return true;
    },
  },
  {
    id: 'study-now',
    keys: ['mod', 'shift', 'S'],
    labelKey: 'settings.shortcuts.studyNow',
    run: (event, actions) => {
      if (!isMod(event) || !event.shiftKey || event.key.toLowerCase() !== 's') {
        return false;
      }
      event.preventDefault();
      actions.studyNow();
      return true;
    },
  },
  {
    id: 'shortcuts',
    keys: ['?'],
    labelKey: 'settings.shortcuts.openShortcuts',
    run: (event, actions) => {
      if (isMod(event) || event.key !== '?') return false;
      // '?' is a character people type: never steal it from a field.
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return false;
      }
      event.preventDefault();
      actions.openShortcuts();
      return true;
    },
  },
];

/** Run the first matching shortcut. Returns true when one fired. */
export function handleShortcut(
  event: KeyboardEvent,
  actions: ShortcutActions,
): boolean {
  for (const shortcut of SHORTCUTS) {
    if (shortcut.run(event, actions)) return true;
  }
  return false;
}
