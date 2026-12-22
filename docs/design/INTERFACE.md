# Interface direction

Nexus should feel like a calm place to think, not a dashboard to operate. The interface is light-first, quiet, and built around one obvious next action at a time. This document records the principles behind recent interface work so future screens stay consistent.

## 0. Theme and shades

- With no stored preference, the theme follows the operating system. Explicit Dark, Light and System choices remain per device.
- The light palette is a **white canvas** with a **soft gray navigation rail** (`#f7f8fa`), white surfaces, hairline borders (`#e4e7ec`), muted slate text and one accent. The zinc scale is role-mapped rather than literal: `zinc-950` is the page, `zinc-100` is primary text, `zinc-500/600` are secondary labels that must clear 4.5:1 on both white and the hover gray.
- Dark keeps the same roles with deep neutral surfaces. State colours use light-theme values that clear AA on tinted chips and alerts, not only on white.
- One soft floating shadow (`shadow-float`) is used for dialogs, menus, the palette and docks in both themes. Avoid heavy black halos and nested bordered boxes.
- The sign-in, registration and invitation screens are minimal centered forms on the bare canvas: the full Nexus lockup large and centered above the form, one heading, direct fields, one full-width primary action and a quiet footer with the locale switcher. No small top-left brand, gradient stage or floating card.

## 1. A calm front door

- Home is one viewport tall. Centered vertically is the Nexus lockup (56 px tall), then the 24 px/32 px regular time-of-day greeting with a one-line tagline, then a 752 px **Ask anything about your sources…** composer (24 px radius, 0.8 white, 1 px hairline border, soft 6/24 px shadow) and a left-aligned **Suggested** list (12 px label; title 14 px + 12 px hint). Pick a topic that has sources, type a question and press Enter: the topic's chat opens with the question in its composer, focused and editable — never sent automatically.
- Choosing a suggestion fills the composer and focuses it. The top strip's round plus is the only **New topic** action in the page — the brand appears once in the hero, not as a second header lockup.
- When no topic has a source, the composer becomes an honest empty state with a link to Topics. When no provider is ready, asking is unavailable and the owner sees the setup notice.
- A quiet **Scroll for your dashboard** cue sits at the bottom of the stage. One downward wheel tick, one Down or PageDown key at the top (not while typing), or a click advances straight to the dashboard. The top strip stays fixed.
- The dashboard is a full-height pane below the stage: Today's plan as a white hairline card, daily goal, week strip, threads, recent chats and recently added sources. The hero never pushes it out of existence — it reveals it.

## 1a. Shell and secondary pages

- The rail defaults to compact (56 px, icons only, tooltips via aria-label/title), so the main column spans nearly the full viewport. Expanding it reveals the full sidebar with the **Nexus mark + name** at the top-left, notifications and the collapse control at the top-right.
- Expanded sidebar order: brand row; plain 32 px **New topic** (pencil) and **Search** rows; Home / Topics / Notes / Calendar rows; a normal-case **Topics** header with an inline + action and topic rows; a **Chats** header with Tags and either chat rows or **No chats yet**; one account row at the bottom. No section borders, no boxed buttons, no shortcut badges. Compact keeps the Nexus mark as the Home affordance at the top, then the same action and destination icons, with bell + avatar at the bottom.
- Home scroll is symmetric: Down/PageDown or a downward wheel tick from the hero reveals the dashboard; Up/PageUp or an upward wheel gesture at the dashboard boundary returns to the hero. The top strip stays fixed.
- Model and thinking effort are one per-device preference shared by Settings, Home and every topic composer. Effort controls exist only when the selected model's provider declares reasoning support. Home's composer also offers paperclip source attachment and dictation.
- A 40 px borderless top strip holds the active page pill (14 px, 28 px tall, 8 px radius, soft gray fill), a Home pill beside it whenever you are elsewhere, and a round **New topic** action at the far right.
- The settings page replaces this shell completely: its own 245 px rail (Back, search, compact categories), 58rem content at the exact measured inset, and no app sidebar or top strip.
- The expanded sidebar has one quiet row for **New topic** and one for **Search** (with its keyboard hint); Search opens the command palette. Destinations are plain icon-and-label rows with a soft rounded active state. Sections below a hairline list topics and recent chats.
- **Topics** is a centered gallery: a quiet title and description, a pill search field, quiet import, one pill primary action, and white cards with a hairline footer row. Pack cards share the same surface.
- **Notes** is a master-detail surface: the list sits on the rail gray; the editor is a centered white page. On a phone the list and editor swap (an explicit **← All notes** returns to the list), never squeezed side by side.
- **Calendar** uses a 12-column month grid of white cells with soft borders, five white stat cards and a quiet day-detail rail. Category tabs and lens bars are segmented controls with a raised white active pill on gray.
- **Chat** keeps the history column on the rail gray with a quiet **New chat** button; the active conversation is a white raised row. The composer is the only elevated surface in the workspace.
- **Practice → Teach-back** is a structured activity surface: concept field with suggested-concept pills, an evidence-lane selector, a writing area and a primary **Check my explanation** action. Feedback is split into **What you got right**, **What is missing**, **Misconceptions to fix**, gap-targeted follow-up buttons, a clearly separate dashed **Beyond your sources — general knowledge** panel, numbered sources with lane badges and a **Turn gaps into flashcards** action. Empty/lane-isolated evidence shows an honest amber notice, never a fabricated grade.
- **The Sources rail stays honest about provenance.** A quiet **Research sources** disclosure holds the source scout: goal + optional level/timeframe, then each proposal shows its status, outline, candidates with access/licensing notes, and the explicit **Add selected** / **Dismiss** actions. Every source row carries a **My source** or **Researched** badge; the evidence drawer and source viewer repeat it so a citation never hides which lane it came from.

## 2. One surface, one accent

- The chat composer is a single soft, rounded surface holding the textarea and every control: **Sources on**, the **Evidence lanes** selector (All sources / My sources only / Researched only), **Temporary**, **Compare**, model and effort selectors, paperclip, image attach, dictation and send.
- Controls are compact pills or round icon buttons. They wrap onto additional lines when space is tight; never hide them in a clipped horizontal strip.
- Use `bg-surface`, `border-line`, `text-zinc-*` roles and the single accent scale. In light mode that means one near-white canvas, white surfaces, hairline borders, muted secondary text, and the accent only for the primary action and active state.
- Depth is a soft shadow under floating composer/popover surfaces; no glass-heavy effect, no competing accent colours.

## 3. Settings that answer "where am I?" and "did it save?"

- Settings is a standalone page, not a page inside the app shell. Its 245 px rail starts with **Back**, a rounded search field and compact 12 px categories with 10 px group labels. The content column is 58rem wide and starts where the 13 px `Settings / Section` breadcrumb begins (20 px inset on desktop).
- Rows are flat: a 12 px label, an 11 px muted description beneath it, and the control aligned right in a 260 px slot. Groups are separated by whitespace, not borders. Segmented controls are a soft gray track with a raised white active pill; switches are 38×22 px.
- Theme, Accent colour, Reading comfort and Keyboard shortcuts are rows inside the Appearance tab, not boxed cards. Accent choices are colour dots.
- **Save** (dark ink pill in light, white pill in dark) and a reset icon float in the bottom-right corner of the viewport, with unsaved count and save/error feedback just above them. They never overlap the 58rem content column and never scroll away.
- **Tutor & prompts** includes **Proactive study prompts**: an optimistic enabled switch, a 1–3 daily cap, quiet-hour start/end time inputs, a **Check for a suggestion now** button with an inline outcome reason and a one-line local outcome summary. **Usage & cost** includes a **Daily budgets** card with the per-account model-call and research-proposal limits and today's counters. Neither uses a modal.
- A delivered proactive suggestion appears as a quiet, dismissible **Tutor suggestion** card above the Home dashboard (Open lands on the topic's Practice dashboard without starting a session; Dismiss marks it read) and as a `tutor` row in the bell.
- On narrow screens the rail collapses to a Back button, search, and scrollable category chips.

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
