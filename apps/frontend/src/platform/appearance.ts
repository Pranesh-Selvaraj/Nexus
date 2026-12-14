/**
 * Reading comfort is a preference, not a theme.
 *
 * The same answer is comfortable at 14 px in a wide window and unreadable at
 * 16 px on a phone, so text size, reading width and message density are separate
 * per-device choices. They are applied as data attributes on `<html>` so CSS can
 * respond without re-rendering React, and they are stored next to the theme.
 */

export type ChatFont = 'small' | 'default' | 'large';
export type ChatWidth = 'narrow' | 'comfortable' | 'wide';
export type ChatDensity = 'compact' | 'comfortable';
export type ChatAccent = 'violet' | 'blue' | 'teal' | 'amber' | 'rose';
export type ChatMotion = 'full' | 'reduced';

export interface Appearance {
  font: ChatFont;
  width: ChatWidth;
  density: ChatDensity;
  accent: ChatAccent;
  motion: ChatMotion;
}

export const DEFAULT_APPEARANCE: Appearance = {
  font: 'default',
  width: 'comfortable',
  density: 'comfortable',
  accent: 'violet',
  motion: 'full',
};

/** The accent choices offered in Settings, with the swatch shown on the button. */
export const ACCENT_OPTIONS: ReadonlyArray<{
  id: ChatAccent;
  label: string;
  swatch: string;
}> = [
  { id: 'violet', label: 'Violet', swatch: '#6366f1' },
  { id: 'blue', label: 'Blue', swatch: '#3b82f6' },
  { id: 'teal', label: 'Teal', swatch: '#14b8a6' },
  { id: 'amber', label: 'Amber', swatch: '#f59e0b' },
  { id: 'rose', label: 'Rose', swatch: '#f43f5e' },
];

const FONTS: readonly ChatFont[] = ['small', 'default', 'large'];
const WIDTHS: readonly ChatWidth[] = ['narrow', 'comfortable', 'wide'];
const DENSITIES: readonly ChatDensity[] = ['compact', 'comfortable'];
const ACCENTS: readonly ChatAccent[] = ACCENT_OPTIONS.map(
  (option) => option.id,
);
const MOTIONS: readonly ChatMotion[] = ['full', 'reduced'];

export const APPEARANCE_STORAGE_KEY = 'nexus.appearance';

/**
 * Parse a stored value into a complete appearance. Unknown or missing fields
 * fall back to the default, so a partial or hand-edited entry cannot break the
 * layout.
 */
export function parseAppearance(raw: string | null): Appearance {
  if (!raw) return { ...DEFAULT_APPEARANCE };
  try {
    const parsed = JSON.parse(raw) as Partial<
      Record<keyof Appearance, unknown>
    >;
    return {
      font: FONTS.includes(parsed.font as ChatFont)
        ? (parsed.font as ChatFont)
        : DEFAULT_APPEARANCE.font,
      width: WIDTHS.includes(parsed.width as ChatWidth)
        ? (parsed.width as ChatWidth)
        : DEFAULT_APPEARANCE.width,
      density: DENSITIES.includes(parsed.density as ChatDensity)
        ? (parsed.density as ChatDensity)
        : DEFAULT_APPEARANCE.density,
      accent: ACCENTS.includes(parsed.accent as ChatAccent)
        ? (parsed.accent as ChatAccent)
        : DEFAULT_APPEARANCE.accent,
      motion: MOTIONS.includes(parsed.motion as ChatMotion)
        ? (parsed.motion as ChatMotion)
        : DEFAULT_APPEARANCE.motion,
    };
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

/** The data attributes `applyAppearance` writes, exposed for testing. */
export function appearanceDataset(
  appearance: Appearance,
): Record<
  'chatFont' | 'chatWidth' | 'chatDensity' | 'accent' | 'motion',
  string
> {
  return {
    chatFont: appearance.font,
    chatWidth: appearance.width,
    chatDensity: appearance.density,
    accent: appearance.accent,
    motion: appearance.motion,
  };
}

/** Write the appearance onto the document (no-op outside a browser). */
export function applyAppearance(appearance: Appearance): void {
  if (typeof document === 'undefined') return;
  const { chatFont, chatWidth, chatDensity, accent, motion } =
    appearanceDataset(appearance);
  const root = document.documentElement;
  root.dataset.chatFont = chatFont;
  root.dataset.chatWidth = chatWidth;
  root.dataset.chatDensity = chatDensity;
  root.dataset.accent = accent;
  root.dataset.motion = motion;
}

/** The appearance stored for this device. */
export function currentAppearance(): Appearance {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_APPEARANCE };
  try {
    return parseAppearance(localStorage.getItem(APPEARANCE_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

/** Persist and apply a change; returns the full appearance afterwards. */
export function setAppearance(change: Partial<Appearance>): Appearance {
  const next = { ...currentAppearance(), ...change };
  applyAppearance(next);
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* private mode: the choice lasts for this page only */
  }
  return next;
}
