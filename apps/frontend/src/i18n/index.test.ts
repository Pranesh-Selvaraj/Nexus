import { describe, expect, it } from 'vitest';

import { en } from './en';
import {
  BASE_MESSAGES,
  detectLocale,
  directionFor,
  flattenMessages,
  LOCALE_STORAGE_KEY,
  validatePack,
  type LocaleMeta,
} from './index';

function storageWith(stored: string | null) {
  return {
    getItem: (key: string) => (key === LOCALE_STORAGE_KEY ? stored : null),
  };
}

const PACKS: LocaleMeta[] = [
  { code: 'ar', name: 'العربية', dir: 'rtl' },
  { code: 'es', name: 'Español', dir: 'ltr' },
];

describe('English catalogue', () => {
  it('has a non-empty string at every leaf', () => {
    const flat = flattenMessages(BASE_MESSAGES);
    expect(Object.keys(flat).length).toBeGreaterThan(50);
    expect(Object.entries(flat).filter(([, value]) => !value.trim())).toEqual(
      [],
    );
  });

  it('covers the shell, entry screens and topic chrome', () => {
    const flat = Object.keys(flattenMessages(BASE_MESSAGES));
    for (const key of [
      'nav.home',
      'nav.signOut',
      'login.signIn',
      'invite.invalid',
      'home.title',
      'topic.tabs.learn',
      'common.language',
    ]) {
      expect(flat).toContain(key);
    }
  });
});

describe('validatePack', () => {
  it('accepts a complete pack', () => {
    const result = validatePack(flattenToNested(flattenMessages(en)));
    expect(result.missing).toEqual([]);
    expect(result.unknown).toEqual([]);
    expect(result.messages['nav.home']).toBe('Home');
  });

  it('accepts a partial pack and reports what falls back to English', () => {
    const result = validatePack({ nav: { home: 'الرئيسية', topics: '' } });
    expect(result.messages).toEqual({ 'nav.home': 'الرئيسية' });
    expect(result.missing).toContain('nav.topics');
    expect(result.missing).toContain('common.close');
  });

  it('reports keys English does not have, which can never be displayed', () => {
    const result = validatePack({ nav: { home: 'x', nope: 'y' }, ghost: 'z' });
    expect(result.unknown).toContain('nav.nope');
    expect(result.unknown).toContain('ghost');
    expect(result.messages).not.toHaveProperty('ghost');
  });

  it('ignores non-string leaves instead of failing the whole language', () => {
    const result = validatePack({ nav: { home: 7, topics: 'Temas' } });
    expect(result.messages).toEqual({ 'nav.topics': 'Temas' });
    expect(result.missing).toContain('nav.home');
  });
});

describe('detectLocale', () => {
  it('prefers the stored choice when that language is installed', () => {
    expect(detectLocale(storageWith('ar'), ['en-US'], ['ar'])).toBe('ar');
  });

  it('ignores a stored language that has no pack', () => {
    expect(detectLocale(storageWith('de'), ['de-DE'], ['ar'])).toBe('en');
  });

  it('matches the browser language, including a regional variant', () => {
    expect(detectLocale(storageWith(null), ['de-DE', 'ar-EG'], ['ar'])).toBe(
      'ar',
    );
    expect(detectLocale(storageWith(null), ['es-MX'], ['es'])).toBe('es');
  });

  it('stays in English when nothing is installed', () => {
    expect(detectLocale(storageWith('ar'), ['ar-EG'], [])).toBe('en');
    expect(detectLocale(null, [], [])).toBe('en');
  });
});

describe('directionFor', () => {
  it('reads the direction from the pack, not from a language list', () => {
    expect(directionFor('ar', PACKS)).toBe('rtl');
    expect(directionFor('es', PACKS)).toBe('ltr');
    expect(directionFor('en', PACKS)).toBe('ltr');
    // A pack with an explicitly LTR right-to-left-script language still wins.
    expect(directionFor('xx', [{ code: 'xx', name: 'X', dir: 'rtl' }])).toBe(
      'rtl',
    );
  });
});

/** `{ 'a.b': 'c' }` → `{ a: { b: 'c' } }` for the round-trip test. */
function flattenToNested(
  flat: Record<string, string>,
): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  for (const [path, value] of Object.entries(flat)) {
    const parts = path.split('.');
    let node = root;
    for (const part of parts.slice(0, -1)) {
      node[part] ??= {};
      node = node[part] as Record<string, unknown>;
    }
    node[parts[parts.length - 1]!] = value;
  }
  return root;
}
