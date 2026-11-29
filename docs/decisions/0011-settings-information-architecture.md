# 0011 — Settings: a category rail, one section per decision, and the page owns its information architecture

- **Status:** Accepted
- **Date:** 2026-11-29
- **Phase:** post-11c (settings redesign)
- **Issues:** none yet (UI/UX pass requested directly)

## Context

Settings had grown to 53 server-registered settings plus four cards (API keys, webhooks, storage usage, indexing queue) rendered as a single 3,000-pixel column. The order came from the backend's registration order, so the page went: two provider panes, a note about API keys, the language card, then eight groups named after _modules_ (`retrieval`, `vision`, `voice`, `language`, `server`, `storage`, `auth`, `ui`) and finally the four cards appended at the bottom. Actions (Save, Reset, Test) sat at the very end of that column.

Three problems followed from that:

1. **Module names are not user questions.** "Server" held the upload limit, "UI" held the app name, and "Storage" was split between a group and a card. A reader looking for "how much storage may I use" had to already know which module owned it.
2. **No way to find anything.** With 53 inputs there was no search and no index; the only navigation was scrolling.
3. **The bottom of the page owned the actions.** Save and Reset were 3,000 pixels below the first setting, and the save confirmation appeared next to them — off-screen for anyone editing the top of the page.

## Decisions

### 1. The frontend owns the information architecture

`sections.ts` maps every setting key to exactly one section through an explicit key or prefix (`openai.`, `embedding.`, `job.`, `rag.`, `retrieval.`, `chat.`, `prompt.`, `vision.`, `voice.`, `language.`, `server.`, `storage.`, `auth.`, `ui.`). The backend's `def.group` field is no longer used for layout; it stays in the payload for compatibility but does not decide where a control appears.

**Why:** the backend groups by the module that reads a value, which is the right axis for imports and service boundaries and the wrong axis for a person. Keeping the two separate means a module can be refactored without moving a control, and a control can be regrouped without touching the server.

**Consequences:** adding a setting requires a frontend mapping — an unclaimed key lands in a visible **Other** section rather than disappearing, so the failure mode is an ugly-but-honest placement, not a hidden setting. `sections.test.ts` pins all 53 keys to their section and fails when the mapping drifts.

### 2. One section per decision, not one per module

Ten categories: **Models & providers**, **Search & retrieval**, **Tutor & prompts**, **Vision & OCR**, **Voice & speech**, **Language learning**, **Files & storage**, **Background jobs**, **Access & integrations**, **Appearance**. Each is worded as the question it answers, and each carries a one-line description of what changes when you touch it. Larger sections are split into cards that state their own sub-question ("How documents are split", "What one answer retrieves", "Hybrid ranking", "Query refinement").

**Why:** a setting is only meaningful in the context of the decision it belongs to. "Chunk size" is not administration, it is _what a citation can point at_; "temperature" is not a provider detail, it is _answer style_. Grouping by decision also makes the page explain itself, which is what let the duplicated prose between section headers and cards be deleted.

**Consequences:** the settings payload order is irrelevant to the UI; the sections render in their own fixed order. A section with nothing configured still renders (with its empty state) so a reader can find it.

### 3. The category rail tracks the scroll; the page stays one page

A left rail lists the categories with their setting counts and highlights the one you are looking at. Clicking scrolls to it. Below `lg`, the rail becomes a horizontally scrollable chip row. The page is not paginated or tabbed.

**Why:** all categories visible at once makes the shape of the page obvious and keeps Cmd-F and the scrollbar working. A scroll-spy is cheap (one rAF-throttled handler) and does not need routes or history.

**Consequences:** the highlight has two edge cases that are handled explicitly — a clicked section lands at `scroll-mt-16`, so the spy's threshold must sit below that, and the last section must win at the bottom of the page where nothing can cross the threshold. Programmatic scrolling honours `prefers-reduced-motion` (instant jump instead of a long animation), which is both an accessibility fix and what makes screenshot runs deterministic.

### 4. Search filters sections, settings and card concepts at once

One box filters on label, description and key, and additionally on each section's own search terms, so "queue" finds **Background jobs** and "webhook" finds **Access & integrations** even though those sections hold no settings rows. A section stays when any of its settings match; sections with no match disappear, and the rail collapses to the survivors. Empty results offer a one-click clear.

**Why:** with 53 settings, search is the primary way in; a filter that only matched rendered labels would hide the two most action-oriented sections entirely.

**Consequences:** the search terms are hand-written per section in `sections.ts`, so a new synonym ("retrieval" vs "search") is a one-line change. Search does not remember state in the URL — the page is a tool, not a destination thread.

### 5. Saving stays explicit, batched, and always visible

Edits remain drafts until "Save changes", which sends one validated batch (cross-field invariants such as chunk overlap < chunk size are checked against the final state). Save, Reset and Test live in a sticky header together with the search box and an unsaved-change counter. The confirmation is rendered in that same sticky header, and clears itself after six seconds. Reset arms itself on the first click and executes on the second.

**Why:** the batch contract is a backend truth and had to stay; what changed is where the affordance lives. Feedback that scrolls away with the content is feedback nobody sees, and a destructive reset deserves a two-step.

**Consequences:** the header is always occupied by controls, which costs vertical space on small screens — handled by stacking it into two rows under `sm`. There is still no per-field save; that would duplicate the validation rules client-side.

## Alternatives considered

- **Keep the backend `group` as the IA and only restyle.** Rejected: it preserves the module-shaped categories that caused the problem, and would keep "Server"/"Storage"/"UI" as buckets.
- **Tabs or routed sub-pages per category (`/settings/voice`).** Rejected for now: it hides eight of ten categories behind a click, breaks the "scan everything" reading mode and would need route-table entries and deep-link tests. The rail gives the same jump-to-section with none of that.
- **An accordion of sections.** Rejected: collapses make the page's extent invisible and re-introduce hidden state; the rail already provides quick navigation.
- **Per-field autosave.** Rejected: it would break the cross-field validation batch and make "reset" ambiguous.
- **Generating the categories from the settings payload.** Rejected: order, wording and grouping would then be a server concern again, and the server has no view of what a reader is trying to do.

## Verification

- `sections.test.ts`: all 53 settings mapped to their intended section (explicit table), unknown keys land in `other`, grouping preserves section order and keeps empty sections, search matches labels/descriptions/keys and section concepts, and a section is not matched by a setting owned by another section.
- Visual QA (77 captures, `.agents/screenshots/phase-12/`): every category via the rail, search filtered to one section, unsaved state, saved state, API-key and webhook creation, storage usage, the queue, plus mobile (chips + stacked header) — desktop 1440×900 and 390×844.
- Playwright: the full suite (10 specs) still passes; the settings page is reached through the shell and the redesigned shell keeps the same route.

## Deliberately not included

- Per-category routes, deep links into a category, or remembered scroll position.
- A completeness/dirty indicator per section.
- Moving provider presets or model pickers into their own category — they stay inside **Models & providers**, where the choice is made.
- Any change to what a setting _does_; this release only changes where it lives and how it is found.
