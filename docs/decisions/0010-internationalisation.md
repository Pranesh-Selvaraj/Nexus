# 0010 — Internationalisation: one English catalogue, user-supplied locale packs, direction as data

- **Status:** Accepted
- **Date:** 2026-11-29
- **Phase:** 11c (i18n foundation, `v0.4.17`)
- **Issues:** #105

## Context

The interface shipped English-only, with strings embedded in components. That produced two separate problems:

1. **No way to read Nexus in another language**, even though it is a learning product whose users demonstrably read more than one.
2. **No RTL support at all.** The layout used physical utilities (`pl-3`, `border-r`, `text-left`), so a right-to-left language would be mirrored text in a left-to-right skeleton — the classic broken RTL.

The first attempt at solving this bundled an Arabic translation maintained by us. That was the wrong shape: we cannot keep a language we do not speak correct as the product changes, and shipping one translation implies Nexus "supports Arabic" in a way we can neither promise nor verify. The language a person reads should not be decided by whoever wrote the last commit.

## Decisions

### 1. English is the only catalogue that ships

`apps/frontend/src/i18n/en.ts` is a plain nested object and the source of truth. Every other language is a **locale pack** served next to the bundle:

```
public/locales/index.json   [{ "code": "ar", "name": "العربية", "dir": "rtl" }]
public/locales/ar.json      { "nav": { "home": "الرئيسية" }, "common": { … } }
```

A pack is fetched at runtime, validated against the English key set, and registered with i18next.

**Why:** a translation is data, not code, and it belongs to the person who needs it. The English catalogue gives pack authors a stable, enumerable contract (the test asserts every leaf is a non-empty string), while the repository stays free of languages we would inevitably let rot.

**Consequences:** with no pack installed, Nexus is English and the language switcher does not render at all — no dead control, no broken half-translation. A missing or malformed `index.json` is not an error: it means "English only".

### 2. Packs are validated, and degrade to English instead of failing

`validatePack()` flattens both catalogues and reports three things: the strings the pack supplies, the keys it is missing (those fall back to English), and the keys it has that English does not (those can never be displayed, and are warned about because they are almost always typos). Non-string leaves are ignored individually.

**Why:** a partial pack is useful — someone may translate the shell before the study loop — and a pack written against an older version must keep working after Nexus adds strings. Rejecting a pack for one missing key would make every release break every translation. i18next's `fallbackLng: 'en'` implements the fallback; the validation makes the gap visible rather than silent.

**Consequences:** a pack's completeness is its author's business, not a build error. The settings card shows the language; the console names unknown keys. Pack quality is not verified by us, only its shape.

### 3. The language is a per-device preference, and only for installed packs

The choice lives in `localStorage['nexus.locale']` and is applied on boot. A stored language whose pack has disappeared is ignored (the app returns to English rather than requesting a pack that is not there). The browser's language list is consulted only among installed packs, then English.

**Why:** reading a topic in your language is a property of the person at that browser. Storing it locally also means it applies on the login and invite screens, which is exactly where someone who does not read the default language gets stuck.

**Consequences:** the preference does not follow a person across devices, and clearing site data resets it. An account-level preference would need a settings key, a migration and a decision about which wins; that is deliberately not in this slice.

### 4. Direction is a field in the pack, not a language list in the code

`dir` in the manifest decides `<html dir>`; `applyDocumentLocale()` keeps `<html lang dir>` in step. The shell uses logical utilities (`text-start`, `border-e`, `ms-*`) instead of physical ones, and content that can be English inside an RTL interface carries `dir="auto"`.

**Why:** a hardcoded `const RTL_LANGUAGES = ['ar', 'he', 'fa']` is a guess that ages badly and silently excludes the next RTL language. The pack author knows their script; one field carries that knowledge, and `<html dir>` flips the document so no component has to guess.

**Consequences:** a pack for a right-to-left language needs no code change at all. `dir="auto"` on user-supplied text is what stops an English topic name from being re-ordered inside an RTL page.

### 5. Surfaces that are still English carry a direction, not a translation

A surface that is not yet translated gets `dir="auto"` on its own container (study, language, voice, vision sheet, sharing dialogs, chat empty state, document rows) and on server-provided settings labels and hints. Entry screens label the switcher with each language's own name ("English", "العربية") rather than single glyphs.

**Why:** without a direction, an English sentence inside an RTL paragraph is laid out by the bidi algorithm as an RTL run — the full stop jumps to the left edge, quoted hints scramble, `TTFT: —` becomes `— :TTFT`. `dir="auto"` derives direction from the first strong character, so it produces LTR today and flips to RTL by itself once the surface is translated. A lone `ع` is not a usable label on the screen where someone is trying to sign in.

**Consequences:** an RTL session is visibly mixed — an RTL shell around LTR panel bodies — which is the correct rendering of untranslated content rather than locally broken text. The marker expires with #105.

### 6. Server messages keep their protocol shape; the client owns presentation

Server errors are still `{ error: message }` with an English message, and the login/invite flows map the handful of statuses they can produce onto catalogue keys on the client. A code-based contract (`error.code` → translation key) is the right end state and is recorded as the follow-up, not smuggled into this slice.

**Why:** turning every `ApiError` into a stable code touches every module and every template string, and a half-migrated contract is worse than a documented one.

**Consequences:** a validation message produced by the server (a 400 from an upload, a settings hint) is English even in an RTL interface — which is precisely why those strings need `dir="auto"` (decision 5).

### 7. RTL is validated with a fixture pack, not a shipped language

The Playwright suite intercepts `/locales/*.json` and serves a small pack; the visual QA harness serves a fuller fixture from `.agents/fixtures/locales/` (gitignored, local tooling). Both use the same contract as a real pack.

**Why:** the layout, not the words, is what we are validating — and the moment a language is shipped in order to test RTL, we are back to maintaining it. Interception also exercises the loader and the fallback path on every run.

**Consequences:** no non-English string lives in the repository, so the RTL captures show translated shell text only where the fixture provides it. The harness skips its RTL screens when the fixture is absent and says so.

## Alternatives considered

- **Bundle a maintained translation (the first attempt, Arabic).** Rejected: permanent maintenance for a language we cannot review, an implicit support promise, and a shipped artefact whose drift nobody notices.
- **A build-time i18n library with extracted JSON catalogues (FormatJS, `typesafe-i18n`).** Rejected for this slice: it moves the same problem earlier (a build step per locale) without removing the maintenance, and i18next already covers pluralisation, interpolation and fallback.
- **Server-side negotiation with `Accept-Language` and SSR.** Rejected: Nexus is a client-rendered SPA served by nginx; there is no SSR to hook into, and the preference is per device.
- **An in-app translation editor.** Rejected for now: a real feature (storage, review, publishing) that would dwarf the rest of the slice. A pack is a file an operator can version.
- **Translating everything before shipping any of it.** Rejected: it makes the diff unreviewable and delays the direction work, which is the part that is expensive to retrofit.

## Verification

- Unit (`i18n/index.test.ts`): every English leaf is a non-empty string; the catalogue covers the shell, entry screens and topic chrome; `validatePack` accepts a complete pack, accepts a partial one and reports the gaps, rejects unknown keys, and ignores non-string leaves; `detectLocale` prefers a stored installed language, ignores a stored uninstalled one, matches regional browser variants, and stays English with nothing installed; `directionFor` reads the pack.
- Component (`LocaleToggle.test.tsx`): renders nothing with no packs; with a pack served through a stubbed `fetch`, switching sets `html[dir=rtl]`, `html[lang=ar]` and `nexus.locale`, and switching back restores LTR.
- Playwright (`e2e/i18n.spec.ts`): a pack installed by route interception makes the switcher appear, switching flips `html[lang dir]`, the choice survives a reload, English returns; and with no pack there is no switcher and no RTL.
- Nothing is committed under `public/locales/` — the directory is empty in the repository by design.

## Deliberately not included

- A pack management UI, a completeness score in Settings, or validation of translation quality.
- An account-level (as opposed to per-device) language preference.
- A code-based server error contract; server text stays English and carries `dir="auto"`.
- Locale-aware number, date and relative-time formatting beyond the invite expiry.
- Any shipped translation. That is the point of decision 1.
