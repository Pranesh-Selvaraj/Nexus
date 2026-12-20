import { describe, expect, it, vi } from 'vitest';

import { handleShortcut, SHORTCUTS } from './shortcuts';

function actions() {
  return {
    openSettings: vi.fn(),
    toggleSidebar: vi.fn(),
    openPalette: vi.fn(),
    studyNow: vi.fn(),
    openShortcuts: vi.fn(),
  };
}

function keydown(init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent('keydown', { cancelable: true, ...init });
}

describe('keyboard shortcuts', () => {
  it('opens the palette on mod+K, in either letter case', () => {
    for (const key of ['k', 'K']) {
      const a = actions();
      const event = keydown({ key, metaKey: true });
      expect(handleShortcut(event, a)).toBe(true);
      expect(a.openPalette).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBe(true);
    }
  });

  it('keeps mod+, for settings and mod+B for the sidebar', () => {
    const a = actions();
    expect(handleShortcut(keydown({ key: ',', ctrlKey: true }), a)).toBe(true);
    expect(handleShortcut(keydown({ key: 'b', ctrlKey: true }), a)).toBe(true);
    expect(a.openSettings).toHaveBeenCalledTimes(1);
    expect(a.toggleSidebar).toHaveBeenCalledTimes(1);
    expect(a.openPalette).not.toHaveBeenCalled();
  });

  it('starts studying on mod+shift+S, and not on mod+S alone', () => {
    const a = actions();
    expect(
      handleShortcut(keydown({ key: 'S', ctrlKey: true, shiftKey: true }), a),
    ).toBe(true);
    expect(a.studyNow).toHaveBeenCalledTimes(1);
    // mod+S is the browser's save: leave it alone.
    expect(handleShortcut(keydown({ key: 's', ctrlKey: true }), a)).toBe(false);
    expect(a.studyNow).toHaveBeenCalledTimes(1);
  });

  it('opens the shortcut list on ? outside a text field', () => {
    const a = actions();
    expect(handleShortcut(keydown({ key: '?' }), a)).toBe(true);
    expect(a.openShortcuts).toHaveBeenCalledTimes(1);
    const input = document.createElement('input');
    document.body.appendChild(input);
    const inField = new KeyboardEvent('keydown', {
      key: '?',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(inField);
    expect(handleShortcut(inField, a)).toBe(false);
    expect(a.openShortcuts).toHaveBeenCalledTimes(1);
    input.remove();
  });

  it('ignores the same keys without a modifier', () => {
    const a = actions();
    expect(handleShortcut(keydown({ key: 'k' }), a)).toBe(false);
    expect(a.openPalette).not.toHaveBeenCalled();
  });

  it('gives every shortcut a unique id and a catalogue label', () => {
    const ids = SHORTCUTS.map((shortcut) => shortcut.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const shortcut of SHORTCUTS) {
      expect(shortcut.labelKey.startsWith('settings.shortcuts.')).toBe(true);
    }
  });
});
