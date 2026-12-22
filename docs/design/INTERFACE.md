# Interface direction

Nexus should feel like a calm place to think, not a dashboard to operate. The interface is light-first, quiet, and built around one obvious next action at a time. This document records the principles behind recent interface work so future screens stay consistent.

## 1. A calm front door

- Home opens with a time-of-day greeting and one centered **Ask anything about your sources…** composer. Pick a topic that has sources, type a question and press Enter: the topic's chat opens with the question in its composer, focused and editable — never sent automatically.
- When no topic has a source, the composer becomes an honest empty state with a link to Topics. When no provider is ready, asking is unavailable and the owner sees the setup notice.
- The study dashboard (Today's plan, daily goal, week strip, threads, recent sources) stays below the composer. The composer must not displace it.

## 2. One surface, one accent

- The chat composer is a single soft, rounded surface holding the textarea and every control: **Sources on**, **Temporary**, **Compare**, model and effort selectors, paperclip, image attach, dictation and send.
- Controls are compact pills or round icon buttons. They wrap onto additional lines when space is tight; never hide them in a clipped horizontal strip.
- Use `bg-surface`, `border-line`, `text-zinc-*` roles and the single accent scale. In light mode that means one near-white canvas, white surfaces, hairline borders, muted secondary text, and the accent only for the primary action and active state.
- Depth is a soft shadow under floating composer/popover surfaces; no glass-heavy effect, no competing accent colours.

## 3. Settings that answer "where am I?" and "did it save?"

- A searchable category rail on wide screens, grouped by the question each group answers; chips on narrow screens.
- Active section as a **Settings / Section** breadcrumb in the header.
- The header sits outside the scrolling section pane, so **Save changes**, **Reset all**, the unsaved-change count and save feedback remain visible while a long section scrolls.
- One page heading per screen. Sections are cards or label-and-description rows, not a maze of nested panels.

## 4. Restraint and reach

- Keyboard, screen-reader, RTL and reduced-motion behaviour are part of the surface, not a later pass: focus rings use the global style, labels wrap, and axe must report zero violations in both themes.
- Widths 390, 768 and 1440 are all first-class. Check no horizontal overflow and that every control stays inside its surface and the viewport.
- Motion is limited to short, purposeful transitions. No confetti, urgency banners or engagement streaks.
- Interactive chrome is English-first and translatable through the existing catalogue; untranslated study panels use `dir="auto"`.

## 5. Ideas still worth borrowing

These patterns fit the direction and are not built yet:

- **A search-first command surface:** a large centered search overlay with filters, previews and key hints, building on the existing palette.
- **Usage as a story:** a token/activity heatmap with a year selector and image export, alongside the existing owner usage table.
- **Contextual side panel:** sources, notes, a scratchpad or a visual explanation beside the chat rather than as separate pages.
- **Settings depth:** row-based controls with inline descriptions for every section, an audio-preview pattern for sounds, and clearer data-control grouping for exports, archives and file management.
- **Generalized top tabs:** browser-like tabs for open pages beyond chat conversations, with per-device memory and keyboard switching.
