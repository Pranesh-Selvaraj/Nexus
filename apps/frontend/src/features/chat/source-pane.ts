/**
 * Where a document opens: beside the conversation or over it.
 *
 * Docked is the default because reading a source and the answer at the same time
 * is the whole point — but a phone has no room for two columns, so the pane
 * collapses to the overlay and the preference is remembered per device rather
 * than per account: it is about this screen.
 */
export type SourceMode = 'docked' | 'overlay';

const STORAGE_KEY = 'nexus.source-pane';

export function readSourceMode(storage?: Pick<Storage, 'getItem'>): SourceMode {
  try {
    const value = (storage ?? globalThis.localStorage).getItem(STORAGE_KEY);
    return value === 'overlay' ? 'overlay' : 'docked';
  } catch {
    // Private mode / disabled storage: fall back without failing the panel.
    return 'docked';
  }
}

export function writeSourceMode(
  mode: SourceMode,
  storage?: Pick<Storage, 'setItem'>,
): void {
  try {
    (storage ?? globalThis.localStorage).setItem(STORAGE_KEY, mode);
  } catch {
    // The preference is a convenience; losing it is not an error.
  }
}
