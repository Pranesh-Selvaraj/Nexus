import i18n from 'i18next';
import { useSyncExternalStore } from 'react';
import { initReactI18next } from 'react-i18next';

import { en } from './en';

/**
 * Interface internationalisation (issue #105, ADR 0010).
 *
 * English is the only catalogue Nexus ships, and it is the source of truth.
 * Any other language is supplied by whoever runs or uses the instance as a
 * locale pack served next to the bundle:
 *
 *   public/locales/index.json   [{ "code": "ar", "name": "العربية", "dir": "rtl" }]
 *   public/locales/ar.json      { "nav": { "home": "الرئيسية" }, "common": { … } }
 *
 * A pack is validated against the English catalogue when it loads: a missing
 * key falls back to English (so a partial pack is usable and stays usable as
 * Nexus grows), a key that does not exist in English is reported because it can
 * never be displayed, and `dir` decides the document direction — a right-to-left
 * language is a field in the pack, not a branch in the code.
 *
 * No language is special-cased: with no packs installed the switcher does not
 * render at all.
 */
export const BASE_LOCALE = 'en';
export const LOCALE_STORAGE_KEY = 'nexus.locale';

/** Where the packs are served from, relative to the deployed app root. */
export const LOCALES_BASE = `${import.meta.env?.BASE_URL ?? '/'}locales`;

export type Direction = 'ltr' | 'rtl';

export interface LocaleMeta {
  code: string;
  /** Shown in the switcher, in the language itself. */
  name: string;
  dir: Direction;
}

/** A catalogue: nested objects with a string at every leaf. */
export type Messages = { [key: string]: string | Messages };

/** Widened English catalogue — the shape every pack is checked against. */
export const BASE_MESSAGES: Messages = en;

export interface PackValidation {
  /** Flat `a.b.c → string` map of the strings the pack supplies. */
  messages: Record<string, string>;
  /** Keys English has but the pack does not (these fall back to English). */
  missing: string[];
  /** Keys the pack has but English does not (these can never be displayed). */
  unknown: string[];
}

/** Flatten a nested catalogue into `a.b.c → string` pairs. */
export function flattenMessages(
  value: unknown,
  prefix = '',
): Record<string, string> {
  if (typeof value === 'string') return { [prefix]: value };
  if (typeof value !== 'object' || value === null) return {};
  return Object.entries(value as Record<string, unknown>).reduce<
    Record<string, string>
  >((flat, [key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return Object.assign(flat, flattenMessages(child, path));
  }, {});
}

/**
 * Check a pack against the English catalogue. Non-string leaves are dropped
 * rather than crashing the interface: a malformed line costs that line, not the
 * whole language.
 */
export function validatePack(
  raw: unknown,
  catalogue: Messages = BASE_MESSAGES,
): PackValidation {
  const expected = new Set(Object.keys(flattenMessages(catalogue)));
  const supplied = flattenMessages(raw);
  const unknown = Object.keys(supplied).filter((key) => !expected.has(key));
  const missing = [...expected].filter(
    (key) => typeof supplied[key] !== 'string' || !supplied[key].trim(),
  );
  const messages: Record<string, string> = {};
  for (const key of expected) {
    const value = supplied[key];
    if (typeof value === 'string' && value.trim()) messages[key] = value;
  }
  return { messages, missing, unknown };
}

// ---------------------------------------------------------------------------
// Discovered packs (a tiny store so components can react to an async load)
// ---------------------------------------------------------------------------

let packs: LocaleMeta[] = [];
const listeners = new Set<() => void>();

function setPacks(next: LocaleMeta[]): void {
  packs = next;
  for (const listener of listeners) listener();
}

export function availableLocales(): LocaleMeta[] {
  return packs;
}

export function subscribeLocales(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React binding for the discovered packs (the switcher and the settings card). */
export function useAvailableLocales(): LocaleMeta[] {
  return useSyncExternalStore(subscribeLocales, availableLocales);
}

function parseMeta(value: unknown): LocaleMeta | null {
  if (typeof value !== 'object' || value === null) return null;
  const { code, name, dir } = value as Record<string, unknown>;
  if (typeof code !== 'string' || !/^[a-z]{2}(-[a-z0-9]{2,8})?$/i.test(code)) {
    return null;
  }
  if (typeof name !== 'string' || !name.trim()) return null;
  return { code, name: name.trim(), dir: dir === 'rtl' ? 'rtl' : 'ltr' };
}

/** Read `locales/index.json`. A missing or malformed manifest means "English only". */
async function fetchIndex(): Promise<LocaleMeta[]> {
  try {
    const res = await fetch(`${LOCALES_BASE}/index.json`);
    if (!res.ok) return [];
    const body: unknown = await res.json();
    if (!Array.isArray(body)) return [];
    return body
      .map(parseMeta)
      .filter((meta): meta is LocaleMeta => meta !== null)
      .filter((meta) => meta.code !== BASE_LOCALE);
  } catch {
    // Offline, blocked by the service worker, or no packs installed: English.
    return [];
  }
}

/** Validation results per loaded code, for the settings card. */
const loaded = new Map<string, PackValidation>();

export function packStatus(code: string): PackValidation | undefined {
  return loaded.get(code);
}

async function loadPack(meta: LocaleMeta): Promise<void> {
  if (loaded.has(meta.code)) {
    await i18n.changeLanguage(meta.code);
    return;
  }
  const res = await fetch(`${LOCALES_BASE}/${meta.code}.json`);
  if (!res.ok) throw new Error(`Locale pack ${meta.code} is not available`);
  const validation = validatePack(await res.json());
  loaded.set(meta.code, validation);
  if (validation.unknown.length > 0) {
    console.warn(
      `[i18n] ${meta.code}: ${validation.unknown.length} key(s) do not exist in the English catalogue and cannot be shown`,
      validation.unknown.slice(0, 10),
    );
  }
  i18n.addResourceBundle(
    meta.code,
    'translation',
    validation.messages,
    true,
    true,
  );
  await i18n.changeLanguage(meta.code);
}

// ---------------------------------------------------------------------------
// Preference
// ---------------------------------------------------------------------------

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // Property access itself throws when storage is disabled.
  }
}

/**
 * Persisted choice first, then the browser's first language that has a pack,
 * then English. Only languages the instance actually has a pack for are
 * considered — never a language we cannot render.
 */
export function detectLocale(
  store: Pick<Storage, 'getItem'> | null = storage(),
  languages: readonly string[] = typeof navigator === 'undefined'
    ? []
    : navigator.languages?.length
      ? navigator.languages
      : [navigator.language],
  codes: readonly string[] = packs.map((meta) => meta.code),
): string {
  const stored = store?.getItem(LOCALE_STORAGE_KEY) ?? null;
  if (stored && codes.includes(stored)) return stored;
  for (const language of languages) {
    if (typeof language !== 'string') continue;
    const base = language.toLowerCase().split('-')[0];
    const match = codes.find(
      (code) => code.toLowerCase() === language.toLowerCase() || code === base,
    );
    if (match) return match;
  }
  return BASE_LOCALE;
}

export function currentLocale(): string {
  const language = i18n.resolvedLanguage ?? i18n.language;
  return packs.some((meta) => meta.code === language) ? language : BASE_LOCALE;
}

export function directionFor(
  code: string,
  metas: readonly LocaleMeta[] = packs,
): Direction {
  return metas.find((meta) => meta.code === code)?.dir ?? 'ltr';
}

/** Keep `<html lang dir>` in step with the active locale. */
export function applyDocumentLocale(code: string = currentLocale()): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = code;
  document.documentElement.dir = directionFor(code);
}

/** Switch the interface language and remember it for this device. */
export async function setLocale(code: string): Promise<void> {
  const meta = packs.find((candidate) => candidate.code === code);
  if (meta) await loadPack(meta);
  else await i18n.changeLanguage(BASE_LOCALE);
  try {
    storage()?.setItem(LOCALE_STORAGE_KEY, meta ? meta.code : BASE_LOCALE);
  } catch {
    // Private mode / disabled storage: the session still switches, it just is
    // not remembered. Never fail the UI over a preference.
  }
  applyDocumentLocale(currentLocale());
}

/** Discover the installed packs and apply the remembered language. */
export async function initLocales(): Promise<void> {
  setPacks(await fetchIndex());
  const wanted = detectLocale();
  if (wanted === BASE_LOCALE) {
    applyDocumentLocale(BASE_LOCALE);
    return;
  }
  const meta = packs.find((candidate) => candidate.code === wanted);
  try {
    if (meta) await loadPack(meta);
  } catch (error) {
    // A broken or withdrawn pack must not block boot: stay in English.
    console.warn('[i18n] falling back to English', error);
  }
  applyDocumentLocale();
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: BASE_LOCALE,
  fallbackLng: BASE_LOCALE,
  interpolation: { escapeValue: false },
  returnNull: false,
});

export { i18n };
export { useTranslation } from 'react-i18next';
