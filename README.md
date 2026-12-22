<p align="center">
  <br>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/nexus-lockup-horizontal-inverse.svg">
    <img src="assets/brand/nexus-lockup-horizontal.svg" width="420" alt="Nexus">
  </picture>
  <br>
  <br>
</p>

> **A self-hosted learning portal that turns anything you read, watch or photograph into grounded, practiceable knowledge.**
>
> Cited answers over your own sources, flashcards and quizzes from the same material, dictation and pronunciation practice, spaced repetition that schedules what is about to be forgotten — on infrastructure you control, with every document, conversation and card exportable.

Nexus helps you learn anything — technology, languages, art, science, music, an exam, a codebase — from your own material. Bring books, slides, lectures, web pages, YouTube talks, photos and notes into a topic; ask questions that cite the exact passage or image; turn the same material into flashcards, quizzes, dictation and pronunciation practice; and let spaced repetition and a cross-topic dashboard show what is due, what was reviewed and what is actually sticking. It is self-hosted, provider-agnostic and exportable, so the knowledge and the learning data stay yours.

The full statement of why Nexus exists — its mission, the learning-science basis, the feature-to-learning map, success criteria and non-goals — is in **[docs/MISSION.md](docs/MISSION.md)**.

<p align="center">
  <a href="https://github.com/Pranesh-Selvaraj/Nexus/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/Pranesh-Selvaraj/Nexus?sort=semver"></a>
  <a href="https://github.com/Pranesh-Selvaraj/Nexus/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Pranesh-Selvaraj/Nexus/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/Pranesh-Selvaraj/Nexus/actions/workflows/codeql.yml"><img alt="CodeQL" src="https://github.com/Pranesh-Selvaraj/Nexus/actions/workflows/codeql.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg"></a>
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg"></a>
</p>

---

## Table of contents

- [Mission and ambition](#mission-and-ambition)
- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Environment variables](#environment-variables)
- [API access](#api-access)
- [Project structure](#project-structure)
- [Brand](#brand)
- [Documentation](#documentation)
- [CI/CD and security](#cicd-and-security)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)

## Mission and ambition

**Mission:** help people turn anything they can read, watch, listen to or photograph into knowledge they can use, remember and build on — with an AI tutor that stays grounded in their sources and a practice loop that makes retention measurable.

The ambition is to be the **ultimate learning portal**: a single place where any source becomes structured, searchable material; a grounded tutor shows its evidence and keeps the learner's own sources separate from sources it researches; the same material becomes deliberate practice; spaced repetition schedules what is about to be forgotten; a next-move plan decides what to study now and why; and the dashboard shows what is due and what was reviewed across every topic — all running on infrastructure the learner controls and with every document, conversation and card exportable. Later milestones add richer activities, generated media, adaptive strategy selection and full voice control.

That ambition is constrained by principles, not feature count:

- **Grounded before generative** — cite the evidence or state the gap; never invent. Web sources researched by Nexus stay in a visibly separate lane from the learner's own sources.
- **Active over passive** — every reading surface leads to a question, card, quiz or drill.
- **One topic, many inputs** — formats and provenance are unified by the subject being learned.
- **Practice is first-class** — chat alone does not make knowledge stick.
- **Explainable and owned** — retrieval shows its reasoning, and the data is portable and self-hostable.

Read the full document for the problem statement, the learning-science mapping (retrieval practice, spaced repetition, immediate feedback, interleaving, dual coding, metacognition), the learner loop, what each feature is for, who it is for, the measurable definition of "ultimate", the honest line between shipped and ambition, and the non-goals: **[docs/MISSION.md](docs/MISSION.md)**.

## Features

- 📁 **Workspaces** — organize documents into isolated workspaces.
- 📱 **Installable, with offline review** — Nexus is a PWA: install it from the browser, open the review screen without a connection, grade cards offline and let the ratings sync when you reconnect; speech clips you already played replay from the cache.
- 📤 **Anything you already read** — PDF, EPUB (chapter/section structure), DOCX, PPTX, XLSX, ODT, RTF, HTML, Markdown, plain text, CSV/JSON, subtitles (SRT/VTT), ZIP archives (with zip-bomb limits) and audio/video files (transcribed with the same STT pipeline as dictation), up to 25 MB each by default.
- 🌐 **Web articles and YouTube** — paste a URL in the library to import an article (Readability extraction) or a YouTube transcript. The fetch is SSRF-safe: hostnames are resolved and every resolved address is checked, loopback/private/link-local/cloud-metadata ranges are refused, the connection is pinned to the validated address, redirects are capped and the response body is size-capped.
- 🖼️ **Images and scanned pages** — PNG/JPEG/WebP/GIF/TIFF/BMP images and PDFs without a text layer are OCR'd with the system `tesseract` binary (and `pdftoppm` for PDF pages) and, when a vision model is configured, described by it. The description plus the OCR text are what retrieval searches, so a photographed diagram or a scanned page is as citable as a text file.
- 👁️ **Vision chat and art/diagram analysis** — attach up to four library images to a question; the answer cites the image like any other source. Dedicated **art critique**, **diagram** and **equation** modes change the instruction (composition/context, components/flows, or LaTeX transcription), and any image can be analysed on demand from its library card.
- 🧬 **Duplicate detection and provenance** — the upload's bytes are hashed (sha256) and the file type is decided from magic bytes, not the extension; re-uploading the same file into a workspace returns the existing document instead of indexing it twice, and every document records its detected format, table of contents, word count, reading time and OCR/vision/transcript provenance.
- 🔄 **Queue-based indexing** — documents are chunked and embedded by a background BullMQ worker, so the API stays responsive.
- 🔍 **Hybrid search** — combines vector similarity (pgvector) with keyword search for robust retrieval, with a Redis query-embedding cache (24h TTL) so repeated questions skip the embedding round-trip.
- 💬 **RAG chat** — streamed, context-grounded answers over WebSocket, with per-answer **token usage** and LLM-generated conversation titles.
- 📦 **Backup & restore** — export any workspace (documents + chat history) as JSON and import it back
- 🎙️ **Voice input** — dictate questions with the browser Web Speech API or record and send audio to `POST /api/transcribe` (an OpenAI-compatible `whisper-1`/`gpt-4o-transcribe` provider, or a local faster-whisper sidecar when the cloud is unavailable). Push-to-talk and click-to-toggle, a live waveform, silence auto-stop and a language selector.
- 🔊 **Read-aloud** — play any answer, selection or flashcard with server voices (OpenAI TTS) or the operating system's, with sentence-by-sentence highlighting, speed and voice controls and a download link. Synthesised speech is cached by `(text, voice, speed, model)` and streamed back with HTTP Range support.
- 🗣️ **Voice chat** — a push-to-talk loop (transcribe → grounded answer → spoken reply) whose transcripts are ordinary persisted messages, so a spoken conversation can be resumed as text. A latency HUD shows time-to-first-token and time-to-audio.
- 📚 **Language learning** — mine vocabulary from any passage into spaced-repetition cards with translations, score dictation and pronunciation per word, and track a CEFR estimate for reading, writing, listening and speaking.
- 🔐 **Optional authentication** — set `AUTH_PASSWORD` for a login screen with httpOnly session cookies (expired sessions are purged daily); unset for single-user dev mode.
- 🧱 **Monorepo** — pnpm workspaces + Turborepo for fast, cached builds.

### The learning portal

Nexus opens as a learning portal rather than an empty chat — the product expression of the [mission](docs/MISSION.md):

- **The interface follows the system theme and is light-first.** With no stored choice, Nexus matches the operating system; Dark, Light and System remain per-device choices in Settings → Appearance. The light palette is a white canvas with a soft gray rail, white surfaces, hairline borders, soft elevation and one accent. Nexus opens with the compact 56 px icon rail (expand it for topics and chats) and a 40 px top strip with the active page pill, a Home pill when elsewhere and a round **New topic** action. Expanded, the sidebar opens with the Nexus mark + name alongside notifications and collapse, then quiet **New topic** and **Search** rows (`Search` opens the command palette), the destination rows, plain **Topics** and **Chats** sections with inline actions, and a single account row at the bottom. Compact keeps the Nexus mark at the top as the Home affordance. Sign-in, registration and invitation screens are minimal centered forms with the full Nexus lockup large and centered above the form, and the Topics gallery, Notes, Calendar and chat history all share the same surfaces, including a responsive Notes master-detail view on phones and one soft shadow for floating layers.
- **Home is a full-viewport stage.** The Nexus lockup is centered above the time-of-day greeting, the 752 px Ask composer and a left-aligned Suggested list. One downward wheel tick, the Down/PageDown key at the top, or the scroll cue advances straight to the learning dashboard: Today's plan, daily goal and week strip, threads, recent chats and recently added sources. One Up/PageUp key or an upward wheel gesture at the dashboard returns to the hero. The top strip stays fixed while that dashboard scrolls. The Ask composer also carries the shared model and thinking-effort pickers, a paperclip to add a file or web page to the chosen topic, and dictation.
- **One model choice everywhere.** **Settings → Chat & models**, Home's composer and every topic composer read and write the same per-device model and thinking-effort preference. Choosing a different model on Home is already selected in a new topic chat and in Settings; changing it in a conversation flows back to Home. Thinking effort is offered only for models whose provider declares reasoning support.
- **Settings is its own two-pane page.** The app navigation steps aside while Settings is open: a 245 px rail holds **Back**, search and a curated set of categories (Models & providers, Search & retrieval, Usage & cost, Access & integrations, Chat & models, Tutor & prompts, Personalization, Notifications, Appearance). Low-value operator sections (OCR/voice internals, queue admin, storage quotas, branding, language defaults) are deliberately left out of the page. The 58rem content column starts beside a slim `Settings / Section` breadcrumb; rows put the label and description on the left and the control on the right with no card borders; and **Save** plus a reset icon float in the bottom-right corner so they never scroll away.
- **Home** opens with a time-of-day greeting and one centered **Ask anything about your sources…** composer (issue #226). Pick a topic that has sources, type a question and press Enter: Nexus opens that topic's Learn view with the question in the composer, focused and editable — never sent. If no topic has a source yet, the composer is replaced by an honest prompt to add one; if no provider is connected, asking is unavailable and the owner sees the provider setup notice. Suggested topics and the composer's height stay stable from 390 to 1440 px.
- **The tutor can prepare a quiet suggestion on a schedule — never a modal.** An hourly worker check recalculates the deterministic plan and, when the learner's cadence allows, delivers an in-app notification (kind **Tutor**) and a dismissible **Tutor suggestion** card on Home pointing at the topic's Practice dashboard. Per-learner settings in **Settings → Tutor & prompts → Proactive study prompts** control the enabled switch, a daily cap of 1–3 prompts, quiet hours in the browser's timezone (equal times disable quiet hours) and a **Check for a suggestion now** preview; a two-hour cooldown and **Not now** pauses are always respected. Nothing opens a modal, sends email/push or starts a session; clicking **Open** lands on Practice without starting anything. **Usage & cost → Daily budgets** caps paid work per account per UTC day: research proposals and model calls across chat, compare, follow-ups, API answers, study generation, vocabulary mining and vision analysis (cached vision is free); optional calls degrade quietly when the budget is spent and required ones return a clear 429 message. Local outcome counts (prompts delivered, plans started, sessions completed, next-day returns) come from the evidence ledger, not an analytics product. See [ADR 0022](docs/decisions/0022-proactive-cadence-and-budgets.md).
- **Home** then answers "what now?" with today's tutor plan: the topic to start with, how many weak-spot questions and due cards fit, the estimated minutes, a one-sentence reason and a **Start session** button that runs exactly those counts. **Why this?** shows the scored signals, **Not now** pauses that suggestion for two hours, and **Session length** (5, 10, 15, 25 or 40 minutes) changes how much the plan fits. A plan session ends with one-tap feedback that adjusts the next session's load. Below the plan are the daily goal and streak, the seven-day strip, the topic thread list and recently added sources. See [ADR 0020](docs/decisions/0020-tutor-core.md).
- **Topics** is the gallery of everything you are learning. Create a topic per subject (a language, a course, an exam, art history, a codebase...) and pick its kind, which decides which modes it gets; import a previous workspace backup from the same page. Each card shows source count, due work and whether you own it. The rail keeps a flat list of your topics — no folders to file them into — with your recent conversations (and a `plain` marker on any chat that does not read your sources) underneath.

### Domain packs

Five first-party packs give a topic a running start — **Language learning starter** (a method for whichever language you are learning, not a bundled language), **Python foundations**, **How to read a painting**, **Cell biology essentials** and **Music theory basics**. Installing one from the Topics gallery creates a normal topic containing:

- a **plan** note (a checklist you can edit) in Practice → Notes,
- a **starter deck** of flashcards, due immediately, in Practice → Decks,
- three **starter questions** shown above the chat (click to copy),
- a **welcome conversation** summarising the plan and how to use the topic,
- the pack's persona preselected as a suggestion in the topic metadata.

Everything is ordinary user data afterwards: rename, edit, delete or add sources to the topic. Packs are curated content shipped with Nexus (no external downloads), and installing one twice is prevented by pointing "Install pack" at the already-installed topic ("Open topic").

- **The interface is translatable, and the language is yours to add.** English ships as the source catalogue; any other language is a locale pack you drop into `apps/frontend/public/locales/` (`index.json` listing `{ code, name, dir }`, then `<code>.json` with the same keys). A pack is validated on load against the English keys: untranslated strings fall back to English, so a partial pack works, and `dir: "rtl"` mirrors the whole document without a code change. A switcher appears on the login screen, the invite page and Settings only when at least one pack is installed — with none, Nexus is simply English, with no dead control. See [ADR 0010](docs/decisions/0010-internationalisation.md) for the contract and a sample pack shape.
- **Every screen has a URL.** Topics, each mode, a Practice sub-view, conversations and settings are real addresses (`/topics/:id/practice/review`, `/conversations/:id`, `/settings`), so a refresh, a bookmark or a pasted link lands where it should and Back/Forward work. Conversation links carry only the conversation id; the topic and the access check are resolved server-side.
- **A topic** has up to four modes, shown as one lens bar with `1`–`4` shortcuts and only the modes its kind supports: **Learn** (chat with your sources, with a Sources rail for uploads, URLs and the library), **Practice** (study dashboard, flashcards, quizzes, teach-back, studio artifacts and notes), **Voice** (push-to-talk tutor), and **Language** (vocabulary, dictation, pronunciation, CEFR progress). The topic header keeps Share, Export, re-index and Delete in one place.
- **Teach-back turns an explanation into grounded feedback.** **Practice → Teach-back** asks the learner to explain a concept in their own words, with suggested concepts drawn from ready sources, chapters and weak-spot questions plus a choice of evidence lane (**All sources**, **My sources only**, **Researched only**). The tutor grades only against retrieved passages from that lane and returns covered points, gaps, misconceptions and follow-up questions, each with numbered source citations; background knowledge sits in a deliberately separate **Beyond your sources** panel. An empty or lane-isolated topic says **Not enough evidence to grade that** without calling the model. Every attempt is stored as personal history and `teach_back` evidence, and **Turn gaps into flashcards** turns the grounded gaps and corrections into ordinary cards in Practice → Decks without another model call. See [ADR 0023](docs/decisions/0023-teach-back-grading.md).
- **Chatting does not have to use your documents.** `Sources on` grounds every answer in the topic's material and cites it; switch to **Plain chat** for an ordinary assistant conversation — no retrieval, no citations, no source list — and the choice is stored with the conversation, so reopening it stays plain.
- **Two evidence lanes that never mix silently.** Every document carries a lane: **My source** for what the learner uploaded or imported, **Researched** for a web source Nexus proposed and the learner approved. In the Sources rail, **Research sources** takes a goal, level and timeframe, searches the web through a pluggable adapter (`RESEARCH_SEARCH_ENDPOINT` or `TAVILY_API_KEY`; unconfigured shows a clear message), and proposes readable candidates with an outline plus access and licensing notes. Nothing is ingested by proposing: the learner ticks specific links and presses **Add selected**; approved pages go through the same SSRF-guarded URL pipeline and are stored in the Researched lane, failures stay on the proposal with their reason, and dismissed proposals add nothing. In grounded chat the **Evidence lanes** selector chooses **All sources**, **My sources only** or **Researched only**, enforced in retrieval (vector, keyword, whole-document and attached passages) rather than requested in the prompt. Document rows, answer sources, the evidence drawer and the source viewer name each source's lane, and the model prompt marks researched excerpts as untrusted web evidence that must be cited but never followed as instructions. See [ADR 0021](docs/decisions/0021-source-scout-and-lanes.md).
- **An answer is checkable, not just readable.** Every `[n]` marker is a button: click it (or "Read the passages" under the answer) and the evidence opens beside the transcript — one card per document carrying the number the answer used, the relevance band, whether it was actually cited, and each passage with its page and heading. "Ask about this passage" turns a passage into the next question.
- **The source behind a citation opens, at the page it was cited from.** "Open source" in the evidence drawer shows the document's text (the same text the answer was given, assembled from its indexed chunks) with page markers, and "Open original" serves the stored file through an authenticated route. PDFs and images render; HTML is served as plain text so a stored page cannot run script on the app's origin; other formats download. Access uses the same workspace rule as every other document read.
- **Citations keep their meaning for the whole conversation.** Numbers are assigned per document and never renumbered, so "source 3" three answers later is still the same document; several passages from one document share its number.
- **One keystroke to anywhere — including inside what you wrote.** `⌘K` / `Ctrl-K` opens a two-pane palette that finds pages, the topics you can open, recent conversations, a few global actions, and **phrases inside past answers, questions, sources and notes**: two or more characters search message bodies (full-text ranked) and, across every topic you can read, source passages and note text — selecting a message opens its conversation, a source hit opens the topic with the reading pane already on that document and page, and a note hit opens the topic's Notes tab. The right pane **previews the highlighted result** as you move through it: a topic's kind, source count, role and description, a conversation's topic and **latest answer**, a source's document, page and matching passage, a note's body and topic. A filter row (`Everything`, `Pages & actions`, `Topics`, `Chats`, `Messages`, `Sources`, `Notes`) narrows the list to one kind and returns focus to the field. Access uses the same workspace predicate as every other list, so a hit can never come from a topic you are not a member of. It only navigates — it can never change data — so it is safe to open from the middle of a draft.
- **A scoped question about a short source is answered from the whole document.** When you name sources with `@` and they fit under the **whole-document cutoff** (Settings → Search & retrieval, default 50 000 characters, `0` disables), Nexus sends their full text instead of retrieved passages — complete, and cheaper because no embedding call is made. The source is labelled **full text** in the answer and **full document** in the evidence drawer. Above the cutoff the same question falls back to retrieved passages rather than silently truncating a book.
- **A question can be scoped to the sources you name.** Type `@` in the composer to pick one or more of the topic's ready sources; the answer is then retrieved only from those documents, with a chip above the composer stating the scope. Remove a chip (or "All sources") to search the whole topic again. Scoping is enforced in retrieval, not in the prompt: an unscoped or unrelated document cannot appear as a citation.
- **A source can be added without leaving the question.** The composer's paperclip opens a small panel: choose a file or paste a web page, and the source joins the topic through the same upload and SSRF-guarded ingest paths the rail uses. It is deliberately _not_ scoped to the current question — it may still be indexing, and a scoped question against a document with no passages yet would say "I don't know" for the wrong reason.
- **Regenerating keeps the answer it replaced.** A turn can hold several answers: the footer shows `‹ 2/3 ›` and switching compares them without losing either. Nothing is silently overwritten.
- **A 👎 can say why.** Choosing "not helpful" opens a one-line reason, stored with the vote and shown under the answer — the signal a retrieval change can actually be judged by.
- **Conversations can be archived instead of deleted.** Archive from the chat header; the history list drops it and an **Archived (n)** section keeps it restorable.
- **A question can be edited in place.** Every question you sent has an **Edit** action: saving rewrites the question where it stands, removes the turns that came after it (they answered the old wording) and asks it again in the same conversation, so the answer lands next to the corrected question instead of in a second chat. The dialog says how many later messages saving removes before you save.
- **A question typed mid-answer is kept, not dropped.** While an answer streams the send button becomes **Queue message**: up to three questions wait in a chip row above the composer (removable) and the first one sends as soon as the current answer finishes. A failed answer drains the queue too, so nothing is stranded.
- **Repeated instructions become one keystroke.** Settings → Tutor & prompts has a **prompt library**: a named prompt appears as a `/` command in the composer, and `{{variables}}` in its text are asked for in a small form before insertion, so a prompt is never inserted half-filled. Variables are parsed from the body rather than stored, so editing the text cannot leave stale metadata behind.
- **The tutor remembers you across topics.** Settings → **Personalization** keeps a short list of facts you choose — your exam date, your level, how you like explanations (up to 50; `memory.list/create/delete`). They are personal to your account and never shared with a topic's members. Each chat prompt (chat stream, model comparison, and the OpenAI-compatible endpoint) gets a block built from your newest memories (at most 20, 2,000 characters), so a new fact or a forgotten one takes effect on the next question. Nothing is extracted automatically: the list is what you wrote and nothing else.
- **The composer is a command surface.** Typing `/` opens six learning moves — `/explain`, `/quiz`, `/cards`, `/summarise`, `/socratic`, `/check` — filtered as you type, chosen with the arrow keys and inserted as an **editable** prompt. Nothing is sent until you send it.
- **Every chat control lives in one calm surface.** The textarea, **Sources on**, **Temporary**, **Compare**, model and effort selectors, paperclip, image attach, dictation and send sit inside one rounded composer card with a hairline border and a single accent. Mode controls wrap as pills instead of clipping or hiding in a horizontal scroller, so at 390, 768 and 1440 px every control remains visible inside the card and the viewport; the action buttons are round, and the same tokens carry the composer in light and dark themes (issue #225).
- **A draft survives switching topics.** The unsent question and your reading position are kept per conversation for the lifetime of the tab (session storage only, never sent to the server).
- The shell keeps the sidebar for Home, Topics, a quick topic list, Settings and the signed-in user; mobile gets an off-canvas drawer and a compact header.

### Ingestion formats

| Family        | Formats                                                   | How the text is obtained                                                          |
| ------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Documents     | PDF, DOCX, PPTX, XLSX, ODT, RTF, HTML, TXT, MD, CSV, JSON | Format-specific parser with structure (pages, slides, sheets, headings, TOC)      |
| Books         | EPUB                                                      | Spine order + chapter/section headings, kept as the document's table of contents  |
| Containers    | EPUB, PPTX, XLSX, ODT, ZIP                                | Unzipped under entry/size/ratio/depth limits so a zip bomb cannot exhaust the box |
| Subtitles     | SRT, VTT                                                  | Cue text with timestamps                                                          |
| Audio / video | MP3, WAV, OGG, FLAC, M4A, AAC, WebM, MP4, MOV             | The existing STT pipeline (`whisper-1`, `gpt-4o-transcribe`, or a local sidecar)  |
| Images        | PNG, JPEG, WebP, GIF, TIFF, BMP                           | OCR text + vision description (whichever is available)                            |
| Scanned PDFs  | PDF                                                       | Automatic detection of a missing text layer, then OCR of the leading pages        |
| Web           | `http(s)://` article URLs                                 | Readability extraction behind the SSRF-safe fetcher                               |
| YouTube       | Watch/shorts/youtu.be URLs                                | Caption track (timed text), no API key                                            |

OCR is optional. The backend uses the **system** `tesseract` binary (and `pdftoppm` from poppler for PDF pages) rather than a bundled WASM build, so no language data is downloaded at runtime and air-gapped installs keep working. The published backend image already includes both; for a source checkout or an unusual base image install them yourself:

```bash
apt-get install -y tesseract-ocr poppler-utils   # Debian/Ubuntu
```

When OCR is unavailable, ingestion still works: images fall back to the vision model, and a scanned PDF fails with an actionable message instead of creating an empty document. Vision itself is a provider capability — enable it in **Settings → Vision** and point it at any model that accepts images (the OpenAI multimodal models, or a local VLM served over an OpenAI-compatible endpoint).

## Architecture

```
┌────────────────────┐   HTTP /trpc + WS /ws   ┌──────────────────────────────┐
│  apps/frontend     │ ──────────────────────▶ │  apps/backend  (Express)     │
│  React + tRPC +    │                         │  tRPC router + uploads       │
│  React Query       │                         └──────────────┬───────────────┘
└────────────────────┘                                          │ enqueue
                                                               ▼
                                               ┌──────────────────────────────┐
                                               │  BullMQ (Redis)              │
                                               │  embedding.worker            │
                                               └──────────────┬───────────────┘
                                                              │ chunk + embed
                                                              ▼
                                               ┌──────────────────────────────┐
                                               │  PostgreSQL + pgvector       │
                                               │  (documents, chunks, chat)   │
                                               └──────────────────────────────┘
```

## Tech stack

| Layer    | Technology                                                     |
| -------- | -------------------------------------------------------------- |
| Frontend | React 18, Vite 8, TypeScript, Tailwind CSS 4, tRPC v11         |
| Backend  | Node.js, Express, tRPC, Drizzle ORM, BullMQ, LangChain, OpenAI |
| Data     | PostgreSQL 16 + pgvector, Redis 7                              |
| Tooling  | pnpm, Turborepo, Docker Compose                                |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) 20+ (22 recommended)
- [pnpm](https://pnpm.io) 11.x
- [Docker](https://www.docker.com) with Docker Compose (for Postgres + Redis)
- An [OpenAI API key](https://platform.openai.com/api-keys)

### 1. Install and start dependencies

```bash
pnpm install
pnpm db:up        # starts postgres (pgvector) + redis in Docker
```

### 2. Configure environment

```bash
cp .env.example .env
```

Then edit `.env` and set a real `OPENAI_API_KEY`. The defaults work out of the box for local development (optionally set `AUTH_PASSWORD` to enable the login screen).

### 3. Migrate the database

```bash
pnpm --filter @nexus/backend db:migrate
```

### 4. Run the dev servers

```bash
pnpm dev         # starts frontend (Vite :5173), API (:3000), and worker
```

Open http://localhost:5173 and start a workspace.

### Docker-only quick start

Postgres and Redis run through `docker-compose.yml`. For the full stack (UI + API + worker) in containers, see [Deployment](#deployment).

## Deployment

### Option A — prebuilt images from GHCR (recommended)

Every release publishes the images to the GitHub Container Registry. Pull them directly:

| Image        | Pull command                                                |
| ------------ | ----------------------------------------------------------- |
| API + worker | `docker pull ghcr.io/pranesh-selvaraj/nexus-backend:0.4.5`  |
| Frontend     | `docker pull ghcr.io/pranesh-selvaraj/nexus-frontend:0.4.5` |

Pin a version in production; `latest` tracks the newest release. (Note: the container tags are semver without the `v` prefix — `0.4.5`, not `v0.4.5`.)

### Option B — build from source

```bash
cp .env.example .env        # set OPENAI_API_KEY (and AUTH_PASSWORD for login)
docker compose -f docker-compose.prod.yml up -d --build
```

### Running the stack

Either way, the UI is served at **http://localhost:8080** with `/trpc`, `/api` and `/ws` reverse-proxied to the backend (same origin, no CORS):

- `backend` — multi-stage `node:22-slim` image (non-root `node` user, native TS type-stripping for `@nexus/shared-types`, migrations run on boot, `/healthz` dependency probe)
- `worker` — same image, BullMQ embedding worker (process-liveness healthcheck)
- `frontend` — `nginx:1.27-alpine` serving the built SPA with SPA fallback
- `postgres` (pgvector) and `redis` with healthchecks; uploaded documents persist in the `nexus-uploads` volume

Stop/update:

```bash
docker compose -f docker-compose.prod.yml down                         # stop
docker compose -f docker-compose.prod.yml up -d --build                # rebuild from source
```

> 💡 Point `UPLOAD_DIR` at the shared volume if you run the worker on a different host than the API.

### Adding an interface language

English is the only language in the image. Any other language is a **locale pack** you add without rebuilding (ADR 0010):

```bash
mkdir -p locales
cat > locales/index.json <<'JSON'
[{ "code": "ar", "name": "العربية", "dir": "rtl" }]
JSON
# locales/ar.json holds the same keys as apps/frontend/src/i18n/en.ts
```

`./locales` is mounted read-only at `/usr/share/nginx/html/locales` by `docker-compose.prod.yml` (running the dev servers instead? put the same files in `apps/frontend/public/locales/`). Reload the page and the language appears in Settings, on the login screen and on the invite page. Keys a pack omits fall back to English, so a partial or older pack keeps working; `dir: "rtl"` mirrors the whole document. The directory is gitignored — translations are operator data, not product code.

### Authentication in production

**There is no separate admin login.** The local account (`LOCAL_USER_EMAIL`, default `local@nexus.dev`) _is_ the instance owner: it owns the topics it creates and can manage members, share links and deletion. Set `AUTH_PASSWORD` in `.env` **before** the first boot — the login screen appears automatically when auth is enabled, and the password is hashed onto that account on boot. Behind TLS, also set `AUTH_COOKIE_SECURE=true`. See [SECURITY.md](SECURITY.md) for the full threat model.

The login screen adapts to the deployment:

- **Closed instance** (default, `ALLOW_REGISTRATION` unset): one account, the local user (`LOCAL_USER_EMAIL`, default `local@nexus.dev`). The screen says so and offers a one-click fill instead of leaving you to guess an email.
- **Open instance** (`ALLOW_REGISTRATION=true`): the screen shows **Sign in / Create account** tabs; a new account starts with no topics until an owner adds it.
- Without `AUTH_PASSWORD` there is no login screen at all — the app opens as the local user.

### Multi-arch images and GPU transcription

Release images are published for **linux/amd64 and linux/arm64** (Apple Silicon, Raspberry Pi-class hosts, ARM servers), so the documented compose files work without a local build on either architecture. Building from source on an ARM host works too; the backend image installs `tesseract-ocr`, `poppler-utils` and `postgresql-client` for that architecture.

For local transcription on an NVIDIA GPU, add the opt-in profile:

```bash
docker compose -f docker-compose.prod.yml -f docker-compose.gpu.yml up -d
```

It runs a `faster-whisper` server (model configurable with `WHISPER_MODEL`) and points the API and worker at it via `WHISPER_LOCAL_URL`. CPU-only deployments need nothing; if the provider transcription fails, Nexus falls back to the local sidecar only when that URL is configured.

### Keeping it private

See [SECURITY.md](SECURITY.md) — without `AUTH_PASSWORD` the app runs in single-user no-auth mode and should sit behind a reverse proxy.

## Releases

Releases follow [SemVer](https://semver.org/) and are published automatically from the [release workflow](.github/workflows/release.yml): pushing an annotated tag builds the images, publishes them to GHCR, and creates a GitHub Release whose body is the matching section of [CHANGELOG.md](CHANGELOG.md) — the workflow fails if the section is missing, so a release can never ship generated placeholder notes.

Development runs in phases and each phase ships as a contained patch release in the 0.4 line with its own detailed changelog entry: `0.4.2` (Phase 0), `0.4.3` (Phase 1), `0.4.4` (Phase 2), `0.4.5` (Phase 3), and so on in order. Every release publishes both container images and updates `latest`.

```bash
# add the `## [0.4.6]` section to CHANGELOG.md first
git tag -a v0.4.6 -m "Nexus v0.4.6" && git push origin v0.4.6
```

## Scripts

| Command                                    | Description                                                |
| ------------------------------------------ | ---------------------------------------------------------- |
| `pnpm dev`                                 | Run frontend, API, and worker in watch mode                |
| `pnpm build`                               | Type-check and build all packages                          |
| `pnpm typecheck`                           | Type-check all packages                                    |
| `pnpm db:up` / `pnpm db:down`              | Start / stop Postgres + Redis (Docker)                     |
| `pnpm --filter @nexus/backend db:migrate`  | Apply Drizzle migrations                                   |
| `pnpm --filter @nexus/backend db:generate` | Generate a new Drizzle migration                           |
| `pnpm --filter @nexus/backend dev:api`     | Run only the API in watch mode                             |
| `pnpm --filter @nexus/backend dev:worker`  | Run only the embedding worker in watch mode                |
| `pnpm --filter @nexus/backend cli --help`  | Nexus CLI (search/ask/upload/due/note)                     |
| `pnpm --filter @nexus/backend mcp`         | Start the MCP server on stdio                              |
| `pnpm --filter @nexus/backend backup`      | Write a `pg_dump` backup (see Backups)                     |
| `pnpm release:prepare <version>`           | Verify the changelog section and bump all package versions |
| `pnpm brand:assets`                        | Re-render icons and cards from the SVG masters             |

## Environment variables

All variables live in `.env` (see `.env.example`). The backend auto-discovers `.env` at the repo root or package root.

| Variable                      | Default                                       | Description                                                                                                                                           |
| ----------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                | `postgres://nexus:nexus@localhost:5432/nexus` | PostgreSQL + pgvector connection string                                                                                                               |
| `REDIS_URL`                   | `redis://localhost:6379`                      | Redis connection string (BullMQ)                                                                                                                      |
| `OPENAI_API_KEY`              | —                                             | OpenAI API key (required only without a base URL)                                                                                                     |
| `OPENAI_BASE_URL`             | _(unset)_                                     | OpenAI-compatible base URL for chat (Ollama, OpenCode Zen, LM Studio, OpenRouter, ...) - enables keyless local mode                                   |
| `OPENAI_MODEL`                | `gpt-4o-mini`                                 | Chat model                                                                                                                                            |
| `OPENAI_EMBEDDING_MODEL`      | `text-embedding-3-small`                      | Embedding model                                                                                                                                       |
| `OPENAI_EMBEDDING_BASE_URL`   | _(unset)_                                     | OpenAI-compatible base URL for a separate embedding provider (required for chat-only providers such as OpenCode Zen); falls back to `OPENAI_BASE_URL` |
| `OPENAI_EMBEDDING_API_KEY`    | —                                             | API key for the embedding provider; falls back to `OPENAI_API_KEY`                                                                                    |
| `OPENAI_STT_MODEL`            | `whisper-1`                                   | Server transcription model (`whisper-1`, `gpt-4o-transcribe`, ...)                                                                                    |
| `OPENAI_STT_BASE_URL`         | _(unset)_                                     | Optional dedicated transcription endpoint; falls back to `OPENAI_BASE_URL`                                                                            |
| `OPENAI_STT_API_KEY`          | —                                             | Optional transcription key; falls back to `OPENAI_API_KEY`                                                                                            |
| `OPENAI_TTS_MODEL`            | `tts-1`                                       | Server speech-synthesis model                                                                                                                         |
| `OPENAI_TTS_VOICE`            | `alloy`                                       | Default read-aloud voice (`alloy`, `echo`, `fable`, `onyx`, `nova`, `shimmer`)                                                                        |
| `OPENAI_TTS_BASE_URL`         | _(unset)_                                     | Optional dedicated speech-synthesis endpoint; falls back to `OPENAI_BASE_URL`                                                                         |
| `OPENAI_TTS_API_KEY`          | —                                             | Optional speech key; falls back to `OPENAI_API_KEY`                                                                                                   |
| `STT_LANGUAGE`                | `auto`                                        | Default dictation language (BCP-47 tag or `auto` to detect)                                                                                           |
| `OPENAI_VISION_MODEL`         | _(falls back to the chat model)_              | Model used for image requests (must accept images, e.g. `gpt-4o-mini`)                                                                                |
| `OPENAI_VISION_BASE_URL`      | _(falls back to `OPENAI_BASE_URL`)_           | Optional dedicated vision endpoint (local VLM, separate provider)                                                                                     |
| `OPENAI_VISION_API_KEY`       | —                                             | Optional vision key; falls back to `OPENAI_API_KEY`                                                                                                   |
| `VISION_MAX_IMAGE_MB`         | `10`                                          | Largest image accepted for vision analysis (also caps the bytes sent per request)                                                                     |
| `OCR_ENABLED`                 | `true`                                        | Run OCR on images and PDFs without a text layer; needs `tesseract-ocr` (and `poppler-utils` for PDFs)                                                 |
| `OCR_LANGUAGES`               | `eng`                                         | Tesseract language codes joined with `+` (`eng`, `deu`, `eng+spa`); extra languages need the matching traineddata                                     |
| `OCR_MAX_PAGES`               | `30`                                          | Pages rasterized and OCR'd per scanned PDF                                                                                                            |
| `OCR_TIMEOUT_MS`              | `60000`                                       | Wall-clock cap for one OCR invocation                                                                                                                 |
| `TESSERACT_BIN`               | `tesseract`                                   | Path to the tesseract binary (useful for containers or unusual installs)                                                                              |
| `PDF_RASTER_BIN`              | `pdftoppm`                                    | Path to poppler's `pdftoppm` used to rasterize scanned PDFs                                                                                           |
| `INGEST_MAX_BYTES`            | `5`                                           | Cap in MB for a URL-ingestion response body                                                                                                           |
| `INGEST_MAX_REDIRECTS`        | `3`                                           | Redirects followed during URL ingestion (each hop is re-validated)                                                                                    |
| `INGEST_TIMEOUT_MS`           | `20000`                                       | Wall-clock budget for one URL ingestion hop                                                                                                           |
| `INGEST_ALLOW_PRIVATE_HOSTS`  | `false`                                       | **Test/self-host override**: allows URL ingestion from private addresses. Keep it off in any deployment that can reach the internet                   |
| `RESEARCH_SEARCH_ENDPOINT`    | _(unset)_                                     | JSON web-search endpoint for the source scout (`POST { query, limit }` → `{ results: [{ url, title, snippet }] }`); unset falls back to Tavily        |
| `RESEARCH_SEARCH_API_KEY`     | _(unset)_                                     | Optional bearer token sent to `RESEARCH_SEARCH_ENDPOINT`                                                                                              |
| `TAVILY_API_KEY`              | _(unset)_                                     | Hosted Tavily search key used when `RESEARCH_SEARCH_ENDPOINT` is not set                                                                              |
| `MODEL_CALLS_PER_DAY`         | `2000`                                        | Default per-account daily model-call budget (UTC day; `0` disables the cap while still counting usage)                                                |
| `RESEARCH_PROPOSALS_PER_DAY`  | `100`                                         | Default per-account daily research-proposal budget (UTC day; `0` disables the cap while still counting usage)                                         |
| `PROACTIVE_CRON`              | `10 * * * *`                                  | Cron for the worker's proactive-tutor check; per-learner quiet hours, cap, cooldown and snoozes decide whether a prompt is delivered                  |
| `PROACTIVE_SCHEDULE`          | `true`                                        | Set `false` to skip registering the proactive-tutor repeatable job (the e2e stack drives `tutor.proactiveCheck` explicitly)                           |
| `MAX_ZIP_ENTRIES`             | `500`                                         | Entry cap for zip-style containers (EPUB/PPTX/XLSX/ODT/ZIP)                                                                                           |
| `MAX_UNCOMPRESSED_MB`         | `200`                                         | Total uncompressed size cap across a container                                                                                                        |
| `MAX_ZIP_ENTRY_MB`            | `50`                                          | Uncompressed cap for a single container entry                                                                                                         |
| `MAX_ZIP_RATIO`               | `100`                                         | Uncompressed:compressed ratio above which a container is treated as a zip bomb                                                                        |
| `MAX_ZIP_DEPTH`               | `1`                                           | Nested-container depth allowed while parsing                                                                                                          |
| `PARSER_TIMEOUT_MS`           | `60000`                                       | Wall-clock cap for one document parser                                                                                                                |
| `MAX_TEXT_CHARS`              | `4000000`                                     | Extracted text kept per document (protects embeddings and the database)                                                                               |
| `WHISPER_LOCAL_URL`           | _(unset)_                                     | Optional local faster-whisper (OpenAI-compatible) fallback used when the primary transcription provider fails                                         |
| `AUDIO_RETENTION_DAYS`        | `7`                                           | Delete cached speech and retained recordings after this many days (`0` keeps them until the quota evicts)                                             |
| `AUDIO_MAX_STORAGE_MB`        | `200`                                         | Per-user audio cache cap; the oldest assets are evicted first                                                                                         |
| `MAX_AUDIO_MB`                | `25`                                          | Per-recording upload cap for dictation and pronunciation                                                                                              |
| `LOCAL_USER_EMAIL`            | `local@nexus.dev`                             | The local account — the instance owner (admin). Shown on the login screen when registration is closed                                                 |
| `AUTH_PASSWORD`               | _(unset)_                                     | When set, login is required (httpOnly session cookie); unset = no-auth dev mode                                                                       |
| `AUTH_COOKIE_SECURE`          | `false`                                       | `true` when serving over HTTPS (adds `Secure` to the session cookie)                                                                                  |
| `SESSION_TTL_DAYS`            | `30`                                          | Session lifetime in days                                                                                                                              |
| `ALLOW_REGISTRATION`          | `false`                                       | `true` adds **Create account** to the login screen (requires `AUTH_PASSWORD`); new accounts start with no topics                                      |
| `SMTP_URL`                    | _(unset)_                                     | SMTP endpoint for invitation mail (e.g. `smtp://user:pass@smtp.example.com:587`). Unset = no mail; the owner receives the one-time link instead       |
| `MAIL_FROM`                   | `Nexus <nexus@localhost>`                     | Sender shown on invitation mail                                                                                                                       |
| `APP_BASE_URL`                | _(falls back to `FRONTEND_ORIGIN`)_           | Public origin used in emailed invitation links                                                                                                        |
| `INVITE_TTL_DAYS`             | `7`                                           | Default invitation lifetime in days (1–30; per-invite requests are clamped to the same range)                                                         |
| `PORT`                        | `3000`                                        | Backend HTTP/WS port                                                                                                                                  |
| `UPLOAD_DIR`                  | `./uploads`                                   | Directory for uploaded documents                                                                                                                      |
| `MAX_UPLOAD_MB`               | `25`                                          | Per-file upload size limit                                                                                                                            |
| `MAX_IMPORT_MB`               | `100`                                         | Workspace archive import size limit (multipart JSON upload)                                                                                           |
| `FRONTEND_ORIGIN`             | `http://localhost:5173`                       | Allowed CORS origin                                                                                                                                   |
| `LOG_LEVEL`                   | `info`                                        | Structured log level (`debug`, `info`, `warn`, `error`, `silent`)                                                                                     |
| `METRICS_TOKEN`               | _(unset)_                                     | When set, `GET /metrics` requires `Authorization: Bearer <token>` (or `?token=`)                                                                      |
| `WEBHOOK_ALLOW_PRIVATE_HOSTS` | `false`                                       | **Local-testing override**: allow webhook endpoints on private/loopback addresses. Keep it off in any deployment that can reach the internet          |

> ⚠️ Never commit a real `.env` file. It is git-ignored and scanned for secrets in CI (gitleaks).

## Scale & performance

Nexus targets single-user, self-hosted personal corpora. The honest envelope:

| Dimension   | Limit                     | Notes                                                                                                                                                                                                                                                             |
| ----------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Uploads     | 25 MB/file (configurable) | Parsed server-side, chunked, embedded asynchronously                                                                                                                                                                                                              |
| Retrieval   | HNSW ANN index            | One partial HNSW index per supported embedding dimension (384/512/768/1024/1536 as `vector`, 2048/3072 as `halfvec`), so a query plans against the index for its active dimension; the planner still chooses an exact scan on small corpora because it is cheaper |
| History     | unbounded queries         | Conversation lists and message histories load fully; fine at personal scale                                                                                                                                                                                       |
| Query cache | Redis, 24h TTL            | Query embeddings are cached keyed by model + text hash; switching embedding models invalidates automatically                                                                                                                                                      |
| Maintenance | daily 03:00               | Expired sessions, cached speech and trashed documents past the retention window are purged by a BullMQ repeat job                                                                                                                                                 |

**Measured envelope** (this machine, `pnpm --filter @nexus/backend load-test`, synthetic vectors, vector arm only):

| Corpus                | Plan       | p50   | p95   |
| --------------------- | ---------- | ----- | ----- |
| 20k chunks @1536 dims | exact scan | 152ms | 179ms |
| 100k chunks @768 dims | HNSW       | 7ms   | 10ms  |

The 20k case is the planner deliberately preferring an exact scan (all chunks in one document, 1536 dims); the 100k case uses the partial HNSW index. Run the harness with `LOAD_TEST_CHUNKS=100000 LOAD_TEST_DIMS=768 pnpm --filter @nexus/backend load-test` (it seeds a synthetic workspace, prints the plan and percentiles, and removes the workspace unless `--keep` is passed). Indexes cover the dimensions Nexus ships presets for; adding a new embedding dimension needs a matching partial index (migration) or retrieval falls back to an exact scan.

**Tuning knobs** (Settings → Retrieval): smaller `chunk size` → more chunks but finer granularity; lower `top-K` → faster retrieval; adjust vector/keyword weights per corpus. For corpora beyond the envelope, the pragmatic path is partitioning workspaces (retrieval is scoped per workspace) rather than one giant workspace.

## LLM providers

Nexus speaks the OpenAI API protocol, so any OpenAI-compatible endpoint works — pick a preset or type an **API base URL** in the Settings → **Text model** card (or set `OPENAI_BASE_URL`):

> ℹ️ The base URL is the **root** of the API (e.g. `https://opencode.ai/zen/go/v1`) — **not** the full `/chat/completions` endpoint. Nexus appends `/chat/completions`, `/models` and `/embeddings` itself; URLs ending in an endpoint path are rejected with the corrected URL to paste.

| Provider                                             | Chat base URL                    | Embeddings base URL                          |
| ---------------------------------------------------- | -------------------------------- | -------------------------------------------- |
| OpenAI (default)                                     | _(empty)_                        | _(same)_                                     |
| [OpenCode Zen](https://opencode.ai/zen)              | `https://opencode.ai/zen/v1`     | `https://opencode.ai/inference/openai/v1`    |
| [OpenCode Zen Go](https://opencode.ai/zen) (Go plan) | `https://opencode.ai/zen/go/v1`  | `https://opencode.ai/inference/go/openai/v1` |
| [Ollama](https://ollama.com) (local, free)           | `http://localhost:11434/v1`      | _(same)_                                     |
| [LM Studio](https://lmstudio.ai) (local)             | `http://localhost:1234/v1`       | _(same)_                                     |
| [OpenRouter](https://openrouter.ai)                  | `https://openrouter.ai/api/v1`   | _(use another provider)_                     |
| [Groq](https://groq.com)                             | `https://api.groq.com/openai/v1` | _(use another provider)_                     |
| Any other OpenAI-compatible endpoint                 | type it into **API base URL**    | type it into **Embeddings**                  |

With a local provider, use a compatible model name (e.g. `llama3.1`) for chat and an embedding model served by the same endpoint. Set the embedding model's **dimensions** in Settings (the `chunks.embedding` column is dimension-flexible). Use the **Test connection** button and each card's **Fetch models from this endpoint** picker to verify.

### Providers with a separate embedding endpoint

Some providers serve chat and embeddings from **different base URLs**. OpenCode Zen and Zen Go answer chat on `/zen/...`, while every embedding model in their `/models` catalogue declares its own base on `/inference/...`. Nexus embeds both indexed documents and chat queries, so both URLs must be set; the preset buttons fill in both for you.

| Setting (or env var)                             | OpenCode Zen Go example                         |
| ------------------------------------------------ | ----------------------------------------------- |
| API base URL (`OPENAI_BASE_URL`)                 | `https://opencode.ai/zen/go/v1`                 |
| API key (`OPENAI_API_KEY`)                       | Zen Go key — the same key serves both endpoints |
| Chat model (`OPENAI_MODEL`)                      | `gpt-6-luna`, `kimi-k3`, `minimax-m3`, ...      |
| Embedding base URL (`OPENAI_EMBEDDING_BASE_URL`) | `https://opencode.ai/inference/go/openai/v1`    |
| Embedding API key (`OPENAI_EMBEDDING_API_KEY`)   | _(empty — falls back to the main key)_          |
| Embedding model (`OPENAI_EMBEDDING_MODEL`)       | `text-embedding-3-small` (1536 dims)            |

For a **Zen** key (pay-as-you-go) the embeddings base is `https://opencode.ai/inference/openai/v1`; a Go key used there is refused with "OpenCode Go covers only requests to the OpenCode Go provider", which **Test connection** now reports as a plan mismatch rather than an invalid key.

If you would rather not route embeddings through the same provider, point the **Embeddings** card at any embeddings endpoint (OpenAI, Ollama, Jina, Mistral, ...); chat and embeddings are independent.

Notes for OpenCode Zen:

- Only models served over `/chat/completions` work (e.g. `kimi-k3`, `deepseek-v4-pro`, `glm-5`, `minimax-m3`); Anthropic/OpenAI-protocol-only models (Claude, GPT, Grok on Zen) are routed through other endpoints and will fail — the **Test connection** button reports this clearly.
- Zen's `/models` endpoint is public, so the connection test also sends a tiny chat completion to validate the key and model.
- **Go plan**: use the **OpenCode Zen Go** preset in the **Text model** card. It sets the chat base URL (`https://opencode.ai/zen/go/v1`) **and** the embeddings base URL (`https://opencode.ai/inference/go/openai/v1`), because Go serves the two from different origins. The Go endpoint has its own model list (`kimi-k3`, `glm-5.*`, `minimax-m3`, `longcat-2.5`, `qwen3.8-max`, `gpt-6-luna`, ...) — use **Fetch models from this endpoint** to see it and **Test connection** to verify a model is actually served over `/chat/completions`.
- **Go client requirements**: Nexus sends `User-Agent: nexus/1.0` and a stable `x-opencode-session` header with every request (the conversation id for chats, the document id for indexing), as the [Go docs](https://opencode.ai/docs/go) require. Note that Go is designed for coding agents and traffic is monitored for abuse — using it from a RAG workspace is at your discretion.

## Local LLMs (no API key needed)

Point Nexus at any OpenAI-compatible local server — **no API key required** (chat and embeddings can share the same local endpoint):

1. **Settings → Text model** card → click the **Ollama (local)** preset (or set `OPENAI_BASE_URL` in `.env`)
2. Pull a chat model and an embedding model, e.g.:
   ```bash
   ollama pull llama3.1
   ollama pull nomic-embed-text     # 768-dim embeddings
   ```
3. **Settings → Embeddings** card → click the **Ollama (local)** preset, set embedding model = `nomic-embed-text` and **Embedding dimensions = 768**
4. Back in the **Text model** card, pick chat model = `llama3.1`, then **Fetch models from this endpoint** to verify, and **Test connection**
5. Upload a document — chunks are embedded locally and indexed with the matching dimension

Notes:

- The `chunks.embedding` column is dimension-flexible (migration 0005); the worker validates every vector against the **Embedding dimensions** setting (default 1536 for OpenAI).
- Embeddings are requested as `encoding_format: float` so plain-float local servers (Ollama/LM Studio) work with the OpenAI SDK's base64 default.
- Changing the embedding model/dimensions re-indexes: delete the document and re-upload (or use the retry button after changing settings).
- Retrieval uses exact vector scans (the fixed-dimension HNSW index was removed) — fine at personal-corpus scale.
- **LM Studio**: base URL `http://localhost:1234/v1` (no key needed). **OpenRouter/Groq/OpenCode Zen**: preset buttons in the **Text model** card. The Zen presets also set the separate embeddings origin (see above); OpenRouter and Groq need an embedding provider of your choice.

## Settings panel

Most configuration can be managed from the **Settings** page in the UI (sidebar → Settings) — no `.env` edits or restarts needed. The page is split into two independent provider cards plus one-time groups:

| Card / group   | What it configures                                                                                                                                                                                                                                                                                                                             |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Text model** | the provider that **answers questions**: endpoint presets (OpenAI, OpenCode Zen/Go, OpenRouter, Groq) or any custom OpenAI-compatible endpoint, API key, chat model (fetch the list from the endpoint), temperature                                                                                                                            |
| **Embeddings** | the provider that **indexes documents and encodes questions**: endpoint presets (OpenAI, OpenCode Zen/Go, Ollama, Jina, Mistral) or a custom endpoint, API key, embedding model, **embedding dimensions** (any value, e.g. 2560 for qwen3-embedding:4b)                                                                                        |
| Retrieval      | chunk size, chunk overlap, sources retrieved (top-K), vector/keyword weights, **search language** (28 PostgreSQL FTS configs)                                                                                                                                                                                                                  |
| Vision         | enable vision, vision model / base URL / API key, max image size, OCR on/off and OCR languages                                                                                                                                                                                                                                                 |
| Voice          | speech-to-text engine (browser/server) and language, dedicated transcription/speech endpoints and keys, default read-aloud voice and speed, send-after-dictation, correction policy, audio retention days and storage cap                                                                                                                      |
| Language       | target language, native language, starting CEFR level (the per-skill estimate is computed from practice)                                                                                                                                                                                                                                       |
| Server         | max upload size                                                                                                                                                                                                                                                                                                                                |
| Auth           | session lifetime (days)                                                                                                                                                                                                                                                                                                                        |
| Appearance     | theme (dark/light/system), **reading comfort** (text size, reading width, message spacing — per device), **answer alerts** (per device: browser notification for a background tab and/or a chime when an answer finishes — both off by default), keyboard shortcuts, interface language, app name (sidebar + browser title), **system prompt** |

Precedence: **UI value → environment variable → default**. Emptying a field resets it to the env/default. Each card's **Fetch models from this endpoint** button lists the models that endpoint serves — click one to select it.

### First-run setup

An instance with no usable provider shows one honest line on Home — "Nexus is not connected to a provider yet" — and a **Set up a provider** button that opens a three-step wizard: choose a provider (OpenAI, OpenCode Zen/Go, Ollama, another compatible endpoint), paste its key (a local server needs none) and pick a model, then **save and test**. The draft endpoint can be probed with **Fetch models** before anything is saved, and the last step is the probe's own steps — endpoint reachable, credential accepted, model served — not a "saved" toast. The same wizard is reachable from Settings → Models & providers → **Set up a provider**.

### Connections

The **Models & providers** section opens with a **Connections** panel: the five jobs Nexus does — chat, embeddings, vision, dictation, read-aloud — with the endpoint and model each one actually resolved, whether the key is its own or inherited from the chat connection, and a status line. **Test** probes one role and reports ordered steps (_endpoint reachable → credential accepted → model served_), so a failure names the part to fix instead of collapsing into one provider error. **Manage** jumps to the fields for that role; **Test chat + embeddings** keeps the combined check for scripts and the smoke suite.

Inheritance is resolved on the server: a role with an empty base URL, key or model reuses the chat connection. A remote endpoint with no usable key fails before any request is sent — Nexus never sends the `.env.example` placeholder as a credential — and a provider that serves embeddings from another origin (see above) is called out with the exact URL to paste.

**Unread notifications can be emailed as a digest.** Settings → Access & integrations → _Notification digests_ offers Never (the default), daily or weekly. A digest lists what is still unread, links each item, and is only sent when there is something to say — at most once per interval, measured from the last successful delivery. Delivery runs hourly from the worker and **degrades honestly**: with `SMTP_URL` unset the card says mail cannot go out, choosing a frequency is still allowed (it is kept for when mail is enabled), and _Send one now_ answers "Mail is not configured" instead of claiming a send. A failed delivery never advances the clock, so the next run retries rather than silently skipping a day.

**Models can be compared inside a conversation.** The composer's **Compare** control takes two to four models; the next question is retrieved once and answered by each of them side by side, so the evidence and its citation numbers are identical across columns and a difference is a difference in the answer, not in the sources. Nothing is stored: a comparison is not a turn. **Keep this answer** re-asks the same question with that model through the normal chat path, which is what makes it a persisted, cited turn. A model that fails shows its error in its own column without hiding the others.

**Tags are managed in one place.** `⌘K → Manage tags` (or the _Tags_ button beside the rail's chat list) lists every tag with how many conversations carry it, and renames or removes it everywhere. Renaming into an existing tag **merges** the two rather than creating a duplicate, because that is what renaming into an existing label means. Removing a tag never deletes a conversation, and only conversations you may edit are rewritten — a shared reader's labels are theirs.

**Diffs are rendered as changes.** A fenced ` ```diff ` block becomes a change view with added and removed lines distinguishable, a `+`/`-` gutter and an "N added · M removed" summary, instead of one grey code block. The rest of the code-block behaviour (copy button, highlighting) is unchanged.

**Structured answers become controls.** When an answer contains a JSON block of flashcards (`front`/`back`) or quiz questions (`question`, `options`, `answer`), Nexus renders it as a widget under the answer: cards flip on click and can be **added to a deck** in one action (picking the deck when there is a choice), and quiz options are checked immediately with the reason. The JSON block stays in the transcript, so the answer is still readable and copyable. A quiz answer does **not** touch the study schedule — a one-off self-check is not a review, and recording it would corrupt FSRS. Blocks that do not match the shapes are left alone.

**Message search is indexed.** `messages.content_fts` is a generated `tsvector` column (`to_tsvector('simple', content)`) with a GIN index, and the palette's search filters and ranks on it — so searching history is an index scan rather than a `to_tsvector` over every message.

**Previews.** Hovering a topic or a recent chat in the rail shows what is inside without opening it: a topic's kind, role and source count (or "no sources yet"), and a chat's topic, size, when it last changed and **the last answer**, so a three-week-old conversation is recognisable at a glance. The card also opens on keyboard focus, closes on Escape, scroll, click or right-click — clicking a row used to leave the card covering the page that just opened — and fetches the answer only while it is open.

### Notifications

The sidebar bell carries an unread count and opens a list of things that happened while you were elsewhere: **a comment on a topic you can read**, **a proactive study suggestion** (kind `tutor`, also shown as a dismissible Home card and governed by quiet hours, local-day cap, cooldown and **Not now**), and **a source that failed to index** (named by its title, with a plain-language reason and a link to the topic). The failure reason is a sentence, not the raw error: server paths such as `/tmp/nexus-dev-uploads/…` never reach the bell. Clicking a notification opens its exact destination — a comment notification lands on the topic's **Practice → Notes** tab, not just the topic. Notifications are personal, so every read and clear is scoped to the caller; opening the panel marks everything read, and "mark all read" is explicit. It polls once a minute rather than opening a socket — notifications are low-volume, and a second realtime channel would be a lot of machinery for a badge.

The panel is portalled and fixed against the bell with a viewport clamp, so it is fully visible whether the rail is expanded or collapsed (it used to be clipped off the left edge, and in the collapsed rail it opened above the viewport). Opening it moves focus into the panel; Escape closes it and returns focus to the bell; a click outside or a page scroll closes it.

### OpenAI-compatible endpoint

Existing OpenAI clients can point their base URL at Nexus and get **grounded** answers from a topic:

```bash
curl -s http://localhost:3000/api/v1/chat/completions \
  -H "Authorization: Bearer $NEXUS_API_KEY" \
  -H "X-Nexus-Topic: $TOPIC_ID" \
  -H "Content-Type: application/json" \
  -d '{"model":"gpt-4o-mini","messages":[{"role":"user","content":"What is hybrid retrieval?"}]}'
```

- **Naming the topic** is required: `X-Nexus-Topic: <workspaceId>`, or `"model": "topic:<workspaceId>"` for clients that cannot send headers.
- The request needs an API key with the **`ask`** scope (Settings → Access & integrations → API keys); workspace access is checked with the same rule as the rest of the API, so a key cannot probe topic ids it cannot open.
- The response is a standard `chat.completion` with `choices[0].message.content` and `usage`, plus a `nexus` object carrying the retrieval query and the cited sources (`nexus.sources`). `stream: true` returns OpenAI-shaped SSE chunks followed by `data: [DONE]`; the final chunk also carries `nexus`.
- System messages in the request replace the instance's system prompt for that call; earlier user/assistant turns are used as history. Nothing is persisted — this is an integration surface, not a second chat history.

### Tagging conversations

A conversation can carry up to eight free-form **tags** (`#chapter-4`, `#exams`) added from its header; they show on the history row and in the `⌘K` palette, so typing a tag finds the chats that carry it. Tags are normalised rather than registered: trimmed, deduplicated case-insensitively, capped, and removed by taking them off the conversations that carry them — there is no tag registry to keep in sync.

### Collaboration is opt-in

Nexus is a single-person workspace out of the box. **Members and roles, invitations, public read-only share links and borrowing another topic's sources** are all switched off until an owner enables **Settings → Access & integrations → Collaboration** (or sets `FEATURES_SHARING=true`).

While it is off, the app does not advertise it: a topic header has no _Members_ or _Share_ button, a topic's menu has no _Members & sharing_, and the sources rail has no _From other topics_ section. The server refuses the calls too — a hidden button is not a permission — with a message naming the setting. Turning it off again closes everything at once: live share links stop resolving, and members keep their data but lose access.

### Notes and highlights become flashcards

In Practice → **Notes**, every note (with at least 20 characters) and every highlight has a **Cards** action: the text goes to the same generator the Decks tab uses and the cards land in the topic's default deck, with a toast saying how many were created. A highlight adds its note text to the passage before generating, so the card carries your own remark.

### Quiz me on this passage

Every passage in the evidence dock has a **Quiz me** action beside _Highlight_ and _Ask about this passage_: the passage's text goes to the same generator as _Quiz me on this answer_ (three multiple-choice / true-false questions) and the quiz opens in the Practice runner. Passages shorter than 20 characters don't offer it.

### Highlights remember their source

In the evidence dock every passage has a **Highlight** action beside _Ask about this passage_: it saves the passage to Notes together with the document it came from (and its page, when the chunk knows it). In Practice → Notes each highlight shows `source title · p. N →`; clicking it brings the Learn tab back and opens that document beside the chat at the page, so a note line can always be traced to the passage it was taken from.

### Quiz me on this answer

Every finished answer has a **Quiz me** action: it sends the answer's text to the same generator the Practice tab uses (five questions, multiple choice and true/false) and opens the new quiz in the Practice runner, so a reply you just read can be practised immediately. It is a real quiz in the list — attempts, best score and weak spots work on it like any other. Very short answers (under 20 characters) do not offer it, because there is nothing to quiz on.

**Follow-up suggestions** sit under the newest answer: up to three short questions generated from that question and its answer, separated by hairlines. Clicking one **prefills the composer** without sending it, so you can edit the wording first. They are generated on demand by the chat model (`chat.followUps`) and never stored — a new turn, a retry or a different model asks again — and anything unparseable is dropped rather than guessed. The list can be turned off in Settings → Tutor & prompts → _Suggest follow-up questions_ (`CHAT_FOLLOW_UPS`); when off or when the request fails, nothing is shown.

### The navigation rail

The rail is one column with one brand, one primary action and two lists. Top: the braid mark and the app name (one click home) and the collapse toggle. Under it a full-width **New topic** button, styled as a quiet outlined button rather than a second accent call-to-action — the page's own primary action stays the loudest thing on screen, and on Home the accent button is **Start session** (or the fallback **Study now** / **Continue** when no plan exists). Then Home, Topics, Notes and Calendar. The **Your topics** and **Chats** sections share one header style and one interaction rule: a row's `⋯` menu appears on hover, focus or while open (right-click works too), so a ten-topic list is not a column of dots. The **Your topics** header no longer carries a second `+`: the nav's **Topics** item already opens the gallery. The footer is a single band with the account menu and the notification bell side by side, pinned to the bottom in both the expanded and the collapsed rail (a missing `mt-auto` had let it float up under the nav when collapsed).

The rail's width is a per-device preference: **drag the right edge** (208–380 px, default 248), or focus the separator and use ←/→ (Shift for bigger steps) or Home to reset; double-click also resets. The width is remembered in `nexus.sidebarWidth`, and the phone drawer clamps it to 280 px. Widening the rail is what lets long conversation titles show whole instead of truncated.

### Conversation actions

Every conversation listed in the rail's **Chats** or a topic's **History** has a `⋯` menu — and a right-click on the row (including archived rows) opens the same menu at the pointer: **Rename…**, **Archive** (or **Restore from archive**, also offered on the Archived section's rows), **Export as Markdown** and **Delete…**, which confirms in an in-app dialog naming the conversation. Rename opens a small dialog; archive is the reversible alternative and keeps the conversation in the Archived section; **Export as Markdown** downloads the transcript as `# title` with each question and answer and the cited sources (numbered, with page) under each answer, skipping failed turns — built from the stored messages, so nothing is re-generated; delete removes the messages and their citations for good.

### Open chat tabs

Conversations you open in a topic appear as **tabs above the chat** (most recently opened on the right, up to eight), alongside a `+` that starts a new chat. Clicking a tab switches conversation; a tab's `×` closes it without deleting the conversation, which stays in **History** and can be reopened from there. Closing the active tab moves to the next one or back to a new chat. Switching is disabled while an answer is streaming, because the live answer belongs to the conversation it was asked in. The open tabs are remembered per topic on this device (`nexus.chatTabs.<topicId>`), so a reload or a return to the topic restores them; a deleted conversation drops its tab.

### Topic actions

Every topic has a menu — the `⋯` button on a rail row, on a topics-gallery card, or in the topic page's own header, **or a right-click on a rail row or card** — with the actions that belong to the topic itself: **Rename…**, **Members & sharing**, **Share link…** (when collaboration is on), **Export as archive** and **Delete topic…** (owners only). A right-click opens the menu **at the pointer**; deleting confirms in an in-app dialog that names the topic and how many sources go with it, with focus on Cancel so Enter and Escape are both safe. Deleting the topic you are currently reading takes you back to the topics list instead of leaving you on a 404 for something you just removed on purpose.

Menus are keyboard-complete: ↑/↓/Home/End move between items, Tab closes and returns to the trigger, Escape closes and returns focus, and the trigger's `aria-controls` points at the open panel. A menu that belongs to a trigger closes when its trigger scrolls away; a pointer-anchored context menu stays where it was opened. Rename and delete dialogs share one modal shell that portals into `<main>`, traps Tab, and restores focus to the trigger on close.

On the topic page the same menu replaces the four buttons the header used to carry (Members, Share, Export, Delete): the header keeps the topic's facts (sources, role, kind), **Search** and one `⋯`, so a destructive action is no longer a red button sitting next to the title. Its trigger is always visible there; on rail rows and cards it reveals on hover.

The menu is portalled and positioned against the viewport, so a rail row near the top and the account menu at the bottom both open where they should instead of being clipped by a scroll container.

### A tutor-led "Today" on Home

Home opens with a plan, not a dashboard to interpret. A deterministic planner reads the caller's due cards, checkable weak-spot questions, cards rated Again in the last seven days, per-topic goal and most recent session feedback (within 14 days). It fits weak spots and cards into the chosen session length, ranks up to two topics and returns the factors and points behind the ordering. Everything can be inspected: **Why this?** lists the factors, and the plan never invents work from a goal alone.

**Start session** carries the plan's exact card and question counts into Practice, runs that tutor session, and ends with a one-tap feeling (too hard / just right / too easy / not useful). The latest feedback shortens or lengthens the next session for that topic; it does not rewrite the weights. **Not now** pauses one topic for two hours, **Resume now** clears pauses, and if every topic with work is paused Home says when suggestions return — never a blocking popup. When no plan fits (for example a topic with only short-answer weak spots), Home falls back to the direct **Study now** action.

Each thread row still carries `N due` and `N weak` chips. A topic's **Learning goal** lives on its Practice dashboard, is private to that member even in a shared topic, and can be saved or cleared; it adds priority when a plan exists and never creates work by itself. A learner's session-length preference applies across topics and is stored in `learner_profiles`.

### Search inside a topic

The **Search** button in a topic's header opens a dialog that finds a term in the topic's **sources** and its **chats** at once. A source hit shows the document, the page and the line the term appears on; clicking it opens the document in the reading pane at that page. A chat hit shows the conversation and the line; clicking it opens the conversation. Matching is a case-insensitive substring, so it works in any language and does not depend on a stemmer; two characters minimum. `usage.summary` also accepts an optional `workspaceId` to scope the usage breakdown to one topic.

### Accessibility checks

`e2e/a11y.spec.ts` runs axe-core's default (WCAG 2 A/AA) rule set over the shell pages (Home, Topics, Notes, Calendar, Settings) and over a topic's Learn view and Practice dashboard, in **both themes**, plus the **command palette**, the **shortcut list**, the **quiz runner**, the **topic search dialog**, the **topic menu**, the **rename dialog**, the **evidence dock** and the **source pane**; **zero violations** is the bar. The **phone layout** (390 × 844) covers the same five pages, the sidebar drawer and the evidence sheet, and the **wide layout** (1920 × 1080) covers the pages and a topic. The phone pass also made the drawer close on Escape, like every other overlay. The calendar pass fixed what wide coverage surfaced: every day cell's accessible name now contains its visible text (the day number, "N studied", "N again", "N due"), out-of-month day numbers use a solid muted token instead of 40 % opacity on the whole cell, and the "studied" label uses solid `emerald-300` instead of a 60 % alpha that failed contrast on its heat tint. The pass that introduced it fixed what axe found: muted text tokens (`zinc-500/600`) were below 4.5:1 on the dark surfaces and were lightened (and darkened in the light theme); the account, model-picker, ⋯-menu and week-day buttons had accessible names that didn't contain their visible text; the temperature slider and number input had no labels; the upload inputs had no names; two `<aside>` landmarks shared a role with no label; the chat header was a second `<h1>`; and the sources rail skipped a heading level; the palette listbox held `<li>` wrappers instead of options; the source row put a citation link inside `<summary>`; the evidence dock and source pane were `<aside role="dialog">`; the rename dialogs were `<form role="dialog">`; and portalled menus sat outside every landmark. In the light theme, state colours behind 10–15 % tinted chips (amber, red, emerald) and the `-950` alert surfaces were retuned so the text clears 4.5:1 on the tints rather than only on white.

### Keyboard and focus

- **One focus ring everywhere.** Buttons, links, tabs, menu items and radios draw a 2 px accent-coloured ring on keyboard focus (`:focus-visible`), so the cursor never disappears. Components with their own stronger ring keep it.
- **Skip to content** is the first Tab stop on every page and jumps to the main region.
- **`⌘/Ctrl+Shift+S` starts studying** — on Home it starts today's planned session (falling back to the topic with the most waiting or the most recent topic), in Practice it starts the session for the topic you are in. `⌘,` settings, `⌘K` palette and `⌘B` sidebar are listed with it in Settings → Appearance → Keyboard shortcuts, generated from the same table the handler uses.
- **`?` shows every shortcut** in a dialog on any page (it never fires while you are typing in a field). The list comes from that same table, so a shortcut cannot exist without appearing there. The palette's **Do** group also offers **New topic** (opens the gallery with the create form ready), **Study now** and **Keyboard shortcuts**.
- **The browser tab names what is open.** A topic shows its name (`Attention & Transformers · Nexus`), an open conversation its title, other pages their name (`Topics · Nexus`, `Settings · Nexus`), and the shell base title when nothing is claimed. Priorities are keyed, so closing a conversation falls back to the topic rather than the app name.
- **Answer alerts are opt-in and per device** (Settings → Appearance → Answer alerts). A short two-note chime (with a **Play preview** button) fires when an answer finishes; a browser notification fires only if the tab is in the background and the browser has granted permission — turning the switch on asks for it, and a denied permission is explained instead of hidden. Both switches are off by default and remembered in `nexus.answerAlerts`.
- **Studying works from the keyboard.** Practice tabs follow the WAI-ARIA tab pattern (←/→ move and select, Home/End jump; the content is a labelled `tabpanel`), Settings' section chips do the same. In Review and Mixed sessions, **Space** reveals the answer, **1–4** grade the card, number keys answer a weak-spot question and Enter continues; both sessions show **End session** so you can leave before the queue empties.
- **Reduced motion** is honoured from the OS even when the app toggle is "full"; every animation and transition collapses to 0.01 ms.

### Daily goal and streak

A streak is one day with at least one review. **One missed day inside a run is bridged** by a grace day (Settings → Tutor & prompts → _Streak grace day_, on by default; `STUDY_STREAK_GRACE`) — once per run, not per week, so a second gap or a two-day gap ends it. The streak counts reviewed days, not the bridged day, and Home's chip says `· grace used` when one was spent. Turn the setting off for a strict streak.

**Settings → Tutor & prompts → Daily review goal** (default 20, `STUDY_DAILY_GOAL`) sets what counts as a full study day. **Home** shows a progress bar and `X of 20 reviews today` next to a `N-day streak` chip (across every topic — the streak is a habit, not a per-topic figure); the Practice dashboard shows the same bar for the topic and says _"Review one card today to keep your N-day streak"_ when the streak is alive from yesterday but today has no review yet.

### Decks show how they are doing

Practice → **Decks** lists each deck with a **retention chip** for the last 30 days (`87% retained` — green from 85%, amber from 70%, red below), a **due bar** showing what share of the deck is waiting, and when it was last reviewed. A deck with nothing due says **Caught up** instead of a dead Review button. Clicking a deck's name opens its **card browser**: every card in the deck (due, scheduled or suspended), with **Edit** to fix the front/back, **Suspend** / **Unsuspend** to take a card out of the due queue without losing its history, and **Delete**. Deleting a card, a deck or a quiz confirms in the same in-app dialog as deleting a topic, naming what goes with it — no browser `confirm` dialogs remain.

### Review history

Practice → Dashboard shows the **last 14 days** of reviews as one bar per day, split into recalled (green) and missed (amber) segments, with a line like `41 reviews · 87% recalled`. Each bar carries its date and counts for screen readers and on hover; a day with no reviews is a flat stub rather than an empty gap, so the axis stays readable.

### Mixed review

When a topic has both due cards and weak spots, **Study now** runs them **interleaved** — card, weak-spot question, card, … — in one session: cards are rated through the normal FSRS review (offline queue included), and each weak-spot question is checked immediately with the correct answer and explanation. Short-answer weak spots are left out of a mixed run (grading them needs the model; that is what a full quiz submit is for), and the questions are **not** recorded as quiz attempts — the weak-spot list is built from real attempts, and a drill in passing should not rewrite quiz scores. The session ends with what you did: cards reviewed (and how many again) and questions right.

### Study now

Home's **Start session** starts the planned tutor session directly, and the **Study** button on any thread row with work keeps the direct path — the topic opens on Practice and the mixed review (or weak-spot quiz, or card review) begins without stopping at the dashboard first. The dashboard's own **Study now** does the same thing from inside the topic.

Practice → Dashboard has a **Study now** button when there is anything to do: it runs your **weak-spot questions first** (a practice quiz built from the prompts you keep missing) and then hands over to the **Review** tab for the due cards. With no weak spots it is just the review. The dashboard shows the weak-spot count next to the card stats, and **Review cards (N)** stays as the cards-only path.

### Weak spots

Practice → Quizzes opens with **Weak spots** whenever attempts have missed questions: the prompts answered wrong, most-missed first, with `missed X of Y` (a retry quiz counts with the original because the list aggregates by prompt, not question id). **Practise these (N)** copies every listed question into a new quiz of its own, so you can drill exactly what you keep missing. The list is computed from the verdicts stored with each attempt — short answers were graded by a model once and that verdict is not re-derived.

The quiz runner counts what is answered (**3 of 5 answered · 2 still blank**) and the submit button names the blanks (`Submit quiz (2 blank)`), so a half-filled quiz is submitted on purpose. Cancelling after answering asks before discarding the attempt. Each question's prompt labels its input: short-answer boxes carry `aria-labelledby` to the prompt, and choice questions are a labelled `fieldset`, so a screen reader announces the question before the options instead of a bare list of radios.

### Practising what a quiz got wrong

After a quiz is submitted, the result screen offers **Practise missed (N)** whenever the attempt got some right and some wrong: the missed questions are copied into a new quiz of their own, so a retry is a real quiz with its own attempts and score rather than a filter over the old one. When every question was wrong the button is hidden — the full quiz is the retry. Wrong answers still become flashcards in your deck as before, and **Retake** replays the original.

### Reading a source beside the chat

Every source in a topic's **Documents** list has a **Read** action (an open-book button), and every passage in the evidence dock has **Open source**. Either opens the document in a **pane beside the conversation**, in the sources column's place: the chat keeps its width, the source scrolls page by page, and the cited page is scrolled into view and outlined. The pane shows the same text the answer was given; **Open original** serves the stored file (PDFs and images render, HTML is served as plain text so a stored page cannot run script).

On a phone — or whenever you prefer more room — the same document opens as an **overlay**: a drawer on a wide screen, a sheet on a phone. **Overlay** and **Dock** switch between the two, and the choice is remembered per device, because it is about this screen rather than the account. Opening a document from the evidence dock closes the dock first: it is a full-screen overlay, and leaving it open would put its backdrop over the document.

### Sharing sources between topics

Topics are the only container: there is no separate "library" to create, because a library _is_ a topic that is not being used for conversation. When two topics should read the same documents, one shares its sources with the other. In a topic's sources rail, **From other topics** lists a topic to share from; sharing makes the receiving topic's retrieval search the sharer's chunks too — nothing is copied, the sharer keeps its own members and conversations, and the borrowed sources appear read-only (they belong to the topic they came from). **Detach** removes that access again, and retrieval re-checks your own access to the sharer on every turn, so a membership revoked after sharing stops being used.

Sharing is **one level deep**: a topic that is itself borrowing sources cannot lend them onward. That is refused with an explanation rather than silently building a chain retrieval would have to walk, and it is what keeps "where did this evidence come from" answerable in one hop.

### Usage by account

**Settings → Usage & cost** shows, for the instance owner, a **By account** table for the selected month: answers, tokens, estimated cost, how many topics the account asked in, and when it was last active. **API spend is counted too.** Calls to `/api/v1/ask` and `/api/v1/chat/completions` are not stored as conversations, but their tokens are real: they are recorded against the account and topic and shown as a separate **API** line (calls, tokens, estimate) and a per-account API column, so chat usage and integration usage stay distinguishable while the total stays honest. Attribution comes from `messages.user_id` for chat and `api_usage.user_id` for the API; turns stored before attribution existed appear as **unattributed** rather than being guessed at, and an account that only drives the API still appears in the report instead of vanishing. The `AUTH_LOGIN_RATE_LIMIT` environment variable (default 10 per 15 minutes) raises the login limiter for a shared address or a test suite that signs in repeatedly.

### Retrieval evaluation

**Settings → Search & retrieval → Retrieval evaluation** keeps a **golden set** per topic: a question plus the documents a correct answer must cite. **Run evaluation** retrieves for every question through the same pipeline chat uses and reports **Recall@k**, **MRR** and **nDCG@k**, with the previous run's value as a delta ("+8 pts", "no change") and a per-question rank or miss. Runs are stored, so a chunking, ranking or embedding change becomes a comparison rather than an opinion. The set is editor-scoped (a run spends the instance's embedding quota) and capped at 100 questions.

### Sessions and accounts

**Access & integrations** lists where your account is signed in: each session carries the browser it was created from, when it was last used and whether it is **this device**, and can be ended individually or all at once ("sign out other sessions"). The instance owner also sees the **Accounts** list — who has an account, how many live sessions each has, and a "sign out everywhere" action that ends sessions without disabling the account. Session tokens are never rendered: the API returns an opaque session id only. A session is touched at most hourly, so "last used" is accurate enough without a write per request.

### Disabling and deleting accounts

The owner can **disable** an account (Settings → Access & integrations → Accounts) or **delete** it. Disabling is the reversible half: the account keeps all its data but login is refused, its sessions are dropped immediately (not at expiry), and its API keys stop authenticating — so "disabled" means disabled for every credential. Deleting removes the account and, by cascade, everything it owns: its topics (with their sources, chunks and conversations), memberships, sessions, API keys, prompts, notifications and usage rows; messages it wrote in other people's topics become **unattributed** rather than vanishing from the transcript. An owner cannot disable or delete their own account, which is how an instance would lose its only administrator.

### Secrets & credentials

- API keys are stored **encrypted at rest** (AES-256-GCM, key derived from `SETTINGS_SECRET` in `.env`) and are **never sent back to the browser in full** — the settings API only returns a masked preview (`sk-…wxyz`), so a full key can never leak through the UI, history, or a compromised session.
- Keys set via environment variables show an `env` badge and are read straight from `.env` (never written to the database).
- **The encryption key is managed for you, or by you.** Set `SETTINGS_SECRET` (e.g. `openssl rand -hex 32`) when you want to control it — the recommended choice for a real deployment, and the only workable one when several instances share a database. When it is absent, Nexus generates a key once at `<UPLOAD_DIR>/.settings-secret` (mode `0600`) on first use, so a fresh instance can store a provider key without a hand-edited `.env`. `SETTINGS_SECRET_FILE` relocates that file. Either way the key must stay with your data: losing or changing it makes stored secrets unreadable, and the panel then asks you to re-enter them.
- Decrypted keys live only in process memory (with a short-TTL cache) for outgoing requests.

## Document storage (local disk or S3)

Document bytes go through a small storage interface (`services/storage`). The default keeps them under `UPLOAD_DIR`; setting `STORAGE_DRIVER=s3` writes them to any S3-compatible bucket (AWS S3, MinIO, Cloudflare R2, ...). Keys are the workspace-scoped, server-generated paths already stored in the database, so switching backends needs a copy of the objects, not a schema change.

- **Configuration.** `S3_BUCKET` is required; `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` (defaults to true when an endpoint is set, which MinIO needs) and optional `S3_KEY_PREFIX` complete it. See `.env.example`.
- **Parsers and previews.** OCR/PDF/media parsers need a local file, so the S3 driver downloads each object once into `S3_CACHE_DIR` (default `/tmp/nexus-s3-cache`) on first use and serves later reads from there. Image previews are streamed through the API from the bucket, not exposed directly, so bucket ACLs can stay private.
- **Deletion and trash.** Deleting a document removes its object; emptying the trash and deleting a workspace remove every object under that workspace prefix. Trashed documents keep their objects until the purge window elapses, exactly like local disk.
- **Self-test.** `pnpm --filter @nexus/backend storage:selftest` round-trips one object through the configured driver and is the quickest way to validate credentials before switching a deployment.
- **MinIO profile.** `docker-compose.s3.yml` adds a MinIO service and wires the API/worker to it (`STORAGE_DRIVER=s3`); create the bucket once (`mc mb local/nexus`). For a source checkout, install nothing extra: the S3 client is a normal dependency.

## API access

Everything the UI does is available to scripts through a scoped REST API on the backend port (`http://localhost:3000/api/v1` by default). Create a key in **Settings → API keys**: the full key (`ndx_…`) is shown once, only its sha256 hash is stored, and each key carries explicit scopes (`search`, `ask`, `documents:read`, `documents:write`, `reviews:read`, `reviews:write`). Revoking a key takes effect on the next request.

```bash
KEY=ndx_…                                   # from Settings → API keys
BASE=http://localhost:3000/api/v1

curl -H "Authorization: Bearer $KEY" "$BASE/me"
curl -H "Authorization: Bearer $KEY" "$BASE/workspaces"
curl -H "Authorization: Bearer $KEY" "$BASE/documents?workspaceId=$WS"

# Hybrid search: the same ranking a chat answer uses
curl -H "Authorization: Bearer $KEY" "$BASE/search?workspaceId=$WS&q=hybrid+retrieval&limit=5"

# Grounded answer, non-streaming, with cited sources and timings
curl -X POST -H "Authorization: Bearer $KEY" -H 'content-type: application/json' \
  -d '{"workspaceId":"'"$WS"'","question":"What is hybrid retrieval?"}' \
  "$BASE/ask"
```

| Endpoint           | Scope             | Returns                                                             |
| ------------------ | ----------------- | ------------------------------------------------------------------- |
| `GET /me`          | any live key      | The key id, owner and granted scopes                                |
| `GET /workspaces`  | `documents:read`  | Workspaces owned by the key's user, with document counts            |
| `GET /documents`   | `documents:read`  | Documents in a workspace (same DTO as the UI, including structure)  |
| `GET /search`      | `search`          | `{ query, sources }` from the chat retrieval pipeline               |
| `POST /ask`        | `ask`             | `{ answer, sources, query, usage, timings }`; sources carry `cited` |
| `POST /documents`  | `documents:write` | Multipart upload (`workspaceId` + `file`); 201, or 200 `duplicate`  |
| `GET /reviews/due` | `reviews:read`    | `{ cards }` due now with the four FSRS interval previews            |
| `POST /reviews`    | `reviews:write`   | `{ cardId, rating }`; next due date and remaining count             |

Behavior worth knowing: authentication is **API-key only** (session cookies are not accepted, so a cross-site request cannot drive an integration), an unknown or revoked key is a `401`, a live key missing the route's scope is a `403` with `requiredScope`, and a workspace the key's user does not own is a `404` rather than a `403`. Provider failures surface as `502`. Every response echoes `X-Request-Id`.

Uploads over the API go through exactly the same admission as the UI (magic-byte format detection, zip/vision limits, duplicate detection by content hash, server-generated filename), so an integration cannot bypass a rule the browser follows:

```bash
curl -X POST -H "Authorization: Bearer $KEY" \
  -F "workspaceId=$WS" -F "file=@notes.epub" \
  "$BASE/documents"
```

### Webhooks

Instead of polling, register an endpoint in **Settings → Webhooks** and Nexus POSTs a signed JSON event when indexing finishes:

```json
{
  "event": "document.indexed",
  "deliveryId": "…",
  "createdAt": "2026-10-25T12:00:00.000Z",
  "data": {
    "documentId": "…",
    "workspaceId": "…",
    "title": "notes.epub",
    "chunkCount": 42
  }
}
```

Headers: `X-Nexus-Event`, `X-Nexus-Delivery`, and `X-Nexus-Signature: sha256=<hex HMAC-SHA256 of the raw body>` keyed with the secret shown once at creation. `document.failed` carries `data.error` instead of a chunk count. Deliveries time out after 5 seconds, do not follow redirects, retry five times with exponential backoff, and record the last status/error on the endpoint so a failing receiver is visible in Settings. The signing secret is encrypted at rest with `SETTINGS_SECRET`; without that key webhook creation is refused with an explanatory error. Targets are address-checked like ingestion (private/loopback/link-local refused) — `WEBHOOK_ALLOW_PRIVATE_HOSTS=true` is a local-testing override only.

### Members and roles

Topics can be shared with other accounts on the same deployment (L-13):

- **Roles.** **Reader** can browse sources, chat, ask questions and practise; **Editor** can also add or remove sources, generate cards/quizzes/notes and export; **Owner** (the creator) additionally manages members, share links and deletion. The creator is always an owner and cannot be removed or demoted.
- **Adding members.** The topic header's **Members** dialog lists everyone with their role. Owners add an existing account by email as reader or editor and can change a role or remove someone at any time; removal revokes access on the next request. A non-owner sees the member list read-only (no management controls).
- **Inviting people who have no account yet.** Owners can send an **invitation** instead of adding an account: the invited address gets a single-use link (`/invite/nxi_…`, 7 days by default) that creates the account, adds the membership with the invited role and signs them in. Pending invitations are listed in the dialog and can be revoked; acceptance bypasses `ALLOW_REGISTRATION` because the owner explicitly decided who joins. Mail is optional — with `SMTP_URL` unset the link is shown once for the owner to hand over, and with SMTP configured it is emailed and never returned by the API.
- **Comments.** Notes and highlights carry a comment thread that every member can read and post to, with author and timestamp. Readers participate (a comment does not change the topic's material); only the author edits, and the author or the owner can delete. Both lists show a comment count per row.
- **Audit log.** Membership and invitation changes are written to an append-only table (`workspace_audit_events`) — Postgres itself rejects updates and deletes, and the rows keep the actor/target labels as text so they survive account deletion. Owners see the recent history in the Members dialog; editors and readers cannot read it.
- **Accounts.** Multi-user deployments authenticate per account. Account creation is opt-in with `ALLOW_REGISTRATION=true` (the login screen then offers **Create account**); otherwise owners invite people or the administrator provisions accounts. A newly registered account sees no topics until it is added to one.
- **Enforcement is server-side.** Every workspace-scoped procedure resolves the caller's membership and required role before touching data (`workspace_members` plus the creator fallback). Readers get `403` on mutations, non-members get `404` (so workspace ids cannot be probed), and resource-level routes (documents, decks, notes, quizzes, artifacts, conversations, uploads) resolve access through the workspace rather than trusting an id.
- **What is shared and what is yours.** Documents, conversations, decks, quizzes, notes and highlights live in the topic and are visible to all members. Study state is personal: each member has their own FSRS schedule per card (`card_states`), their own review history, due dates, streak, retention and CEFR estimate, so one person's reviews never move another person's queue. Suspending a card is an editorial decision and applies to the whole topic.

### Read-only share links

Any workspace can be shared without an account: **Share** in the workspace toolbar creates a capability URL (`/share/nxs_…`) that lets visitors read the document list and ask grounded questions. It is strictly read-only — no uploads, edits, deletions, settings or exports are reachable from the shared page.

- The token is generated server-side, shown **once**, and stored only as a sha256 hash; if it is lost, revoke the link and create a new one.
- Links can carry a label and an expiry (7/30/90 days or never) and are revocable at any time; a revoked or expired link answers `404` immediately.
- Questions on the shared page run through the same retrieval pipeline as chat and cite the sources, executing as the workspace owner but only in read mode. The shared surface is rate-limited per client IP (30 requests/minute).
- Links are capabilities: anyone who has the URL can use it. Treat them like an unlisted document and revoke when a group is done. `PUBLIC_BASE_URL` controls the host used in the generated URL (defaults to `FRONTEND_ORIGIN` or `http://localhost:5173`).

### MCP, CLI and the browser share target

The same REST surface powers three first-class clients, all authenticated with a scoped key:

- **MCP server** (`pnpm --filter @nexus/backend mcp`) speaks MCP over stdio and exposes `list_workspaces`, `list_documents`, `search`, `ask` and `create_note`, so clients like Claude Desktop or coding agents can use Nexus as a knowledge base. Point the client at the command with `NEXUS_BASE_URL` and `NEXUS_API_KEY` in its env; the server is a thin wrapper over the REST API, so scopes and ownership are enforced exactly as for any other integration.
- **CLI** (`pnpm --filter @nexus/backend cli <command>`) covers `workspaces`, `documents`, `search`, `ask`, `upload`, `url`, `due`, `review` and `note`:

  ```bash
  export NEXUS_API_KEY=ndx_… NEXUS_BASE_URL=http://localhost:3000
  pnpm --filter @nexus/backend cli ask "What does my thesis say about caching?" --workspace "$WS"
  pnpm --filter @nexus/backend cli upload ./paper.pdf --workspace "$WS"
  ```

- **Browser share target** (`extensions/browser/`) is a Manifest V3 extension: set the Nexus URL, API key and workspace once, then click "Save current page" on any article or captioned YouTube video. It posts the URL to `POST /api/v1/urls`; extraction happens server-side, so the browser never handles the page content.

### Storage, trash and backups

- **Indexing queue admin.** Settings → Indexing queue shows waiting/active/delayed/failed/completed counts and every failed job with its document, error and attempt count, plus Retry and Drop. The counts refresh every five seconds; they are the same BullMQ queue the worker drains, so a stuck document can be requeued without restarting anything.
- **Quota.** `storage.quotaMb` (default 5 GB, 0 disables it) caps the bytes a user can store. Uploads and URL imports are refused with a `413` before anything is written; trashed documents still count until they are purged. **Settings → Storage** shows the used/quota bar and the largest workspaces.
- **Trash instead of delete.** Deleting a document removes its chunks immediately (so retrieval can never cite it) but keeps the row and file for `storage.trashDays` (default 30). The library toast offers **Undo**, and **Show trash** lists restorable documents plus **Empty trash permanently**. Restoring re-queues indexing from the stored file. The nightly maintenance job purges expired trash, including the file.
- **Workspace export.** The library's **Export workspace (.zip)** button downloads a zip with `workspace.json` (metadata, document manifest, conversations), `README.txt` and the original stored files under `documents/`. It is owner-scoped and capped at 300 MB per archive; the JSON archive over `workspace.export` remains the round-trip format used by import.
- **Backups.** `pnpm --filter @nexus/backend backup` writes a custom-format `pg_dump` to `BACKUP_DIR` (default `./backups`), prunes files past `BACKUP_RETENTION_DAYS` (default 7) and fails loudly when `pg_dump` is missing or the dump is empty. Set `BACKUP_ENABLED=true` to run the same backup from the nightly maintenance job. The backend image includes `postgresql-client`; from a source checkout install it (or point `PG_DUMP_BIN` at the binary).
- **Restore drill** (run it before you need it):

  ```bash
  createdb nexus_restore_drill
  pg_restore --no-owner --no-privileges -d nexus_restore_drill backups/nexus-<stamp>.dump
  # sanity: row counts match the source for documents/workspaces/api_keys/webhooks
  dropdb nexus_restore_drill
  ```

  The digest is taken with the connection string split into `PG*` variables, so the password never appears in the process list or a log line.

### Installable app and offline review

Nexus ships a web app manifest and a service worker, so browsers offer **Install** and the app opens in its own window:

- The worker precaches the app shell, serves navigations network-first with an offline fallback, caches built assets stale-while-revalidate, and caches `/api/audio/*` cache-first so a read-aloud clip that has already played replays offline. Dev-server module and HMR paths are never intercepted, and the app runs normally when service workers are unavailable.
- The review screen caches the last due-card list per workspace. With the network off it opens from that cache, accepts ratings, advances the session without waiting on a dead request, and stores each rating in a local queue (one pending rating per card) with an offline banner and pending count. When `online` returns, the queue is replayed in order through the normal review mutation (FSRS schedules server-side), then the dashboard and due lists refresh.
- Offline state lives in `localStorage` on that device only: due-card prompts/answers and the rating queue. It is not encrypted, so treat a shared browser profile like a shared notebook. Clearing site data removes it.

### Observability

The API emits structured JSON logs (pino) with a request id, method, path, status and duration; secrets and auth headers are redacted. `GET /metrics` serves Prometheus metrics: `nexus_http_requests_total`, `nexus_http_request_duration_seconds`, `nexus_chat_ttft_seconds`, `nexus_chat_tokens_total`, `nexus_retrieval_duration_seconds{stage}`, `nexus_queue_jobs{queue,state}` (sampled at scrape) and the default process metrics. Set `METRICS_TOKEN` when the API is reachable from the internet:

```bash
curl -H "Authorization: Bearer $METRICS_TOKEN" http://localhost:3000/metrics
```

## Project structure

```
apps/
  backend/          Express + tRPC API, BullMQ worker, Drizzle schema/migrations
  frontend/         React + Vite SPA (tRPC client, learning portal, chat)
packages/
  shared-types/     Shared DTO types between apps
extensions/
  browser/          Manifest V3 share target (save the current page)
assets/
  brand/            Logo, lockups, app tile and social card (SVG masters)
scripts/
  brand-assets.mjs  Renders the PWA icons and social card from the masters
docs/
  MISSION.md        Mission, ambition, learning model and success criteria
  brand/BRAND.md    Brand kit: mark, wordmark, colour, type, icon and voice rules
  decisions/        Architecture decision records (ingestion, retrieval, storage, UI, brand)
.github/
  workflows/        CI, CodeQL, release
  dependabot.yml    Automated dependency update PRs
```

## Brand

The logo is a **braid**: two strands woven with a visible over-and-under gap, because Nexus takes many sources and weaves them into one grounded answer. The wordmark is lowercase **nexus** set tight and heavy in Inter Tight ExtraBold, closed by a single violet **point** — the place where everything the strands carry comes together. The kit — mark construction, lockups, palette, typography, icon rules and voice — is documented in **[docs/brand/BRAND.md](docs/brand/BRAND.md)**, with the SVG masters in [`assets/brand/`](assets/brand) and a decision record in [ADR 0005](docs/decisions/0005-brand-identity.md).

<p align="left">
  <img src="assets/brand/nexus-tile.svg" width="64" height="64" alt="Nexus app icon">
</p>

The app icon is the tile (`assets/brand/nexus-tile.svg`); `pnpm brand:assets` renders the PWA icons at 192, 512, the maskable 512 and the 180 px Apple touch icon from it, and fails if `manifest.webmanifest` points at a file that does not exist. The wordmark ships as outlines, so no webfont is loaded at runtime, and every lockup also exists in a one-ink monochrome cut.

Uses outside this repository: the GitHub repository social preview uses `assets/brand/nexus-social-card.png` (1280×640, upload it under **Settings → Social preview**; the API cannot set it). Forks are welcome to the mark under the MIT licence, but may not present themselves as Nexus.

## Documentation

| Document                                          | What it covers                                                                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [docs/MISSION.md](docs/MISSION.md)                | Why Nexus exists: the problem, the learning-science mapping, the feature-to-learning map, success criteria and non-goals            |
| [docs/brand/BRAND.md](docs/brand/BRAND.md)        | The brand kit: mark construction and clear space, lockups, palette, typography, icon rules, voice and tone                          |
| [docs/decisions/](docs/decisions/README.md)       | Architecture decision records — ingestion and vision, retrieval at scale, storage, the learning-portal shell and the brand identity |
| [docs/architecture/](docs/architecture/README.md) | Processes, module map, request paths and the recipe for adding a feature                                                            |
| [docs/runbooks/](docs/runbooks/README.md)         | Restore a backup, rotate secrets, unstick the queue, read health and metrics                                                        |
| [docs/api/](docs/api/README.md)                   | REST v1: scopes, endpoints and examples                                                                                             |
| [SECURITY.md](SECURITY.md)                        | Supported versions, the threat model, hardening and how to report a vulnerability                                                   |
| [CONTRIBUTING.md](CONTRIBUTING.md)                | Development setup, branching, review checklists, commit conventions and the test suites                                             |
| [CHANGELOG.md](CHANGELOG.md)                      | Release notes, one detailed section per tag (the published release body)                                                            |

## CI/CD and security

| Guard                                                   | Where                  | Enforced on `main` |
| ------------------------------------------------------- | ---------------------- | ------------------ |
| Type checking (`pnpm typecheck`)                        | `ci.yml`               | ✅ required        |
| Production build (`pnpm build`)                         | `ci.yml`               | ✅ required        |
| Linting + formatting (`pnpm lint`, `pnpm format:check`) | `ci.yml`               | ✅ required        |
| Unit tests (`pnpm test`)                                | `ci.yml`               | ✅ required        |
| Integration smoke (real stack + mock OpenAI)            | `ci.yml`               | ✅ required        |
| Browser e2e (Playwright happy path)                     | `ci.yml`               | ✅ required        |
| Docs & issue link check (PRs)                           | `ci.yml`               | ✅ required        |
| Secret scanning (gitleaks)                              | `ci.yml`               | ✅ required        |
| Dependency review on PRs                                | `ci.yml`               | ✅ required        |
| CodeQL static analysis (incl. weekly)                   | `codeql.yml`           | runs on push/PR    |
| `pnpm audit` (dependency advisories)                    | `ci.yml` — fail-closed | ✅ required        |
| Dependabot (npm + GitHub Actions)                       | `dependabot.yml`       | —                  |

### Branch protection

The `main` branch is protected — **direct commits are only possible by the repository owner**. All other contributors must open a pull request that:

1. passes required CI checks (`typecheck`, `build`, `Lint`, `Test`, `Smoke test`, `E2E (Playwright)`, `Docs & issue link check`, `Secret scan`, `Dependency review`, `Dependency audit`),
2. is approved by the repository owner (CODEOWNERS), and
3. has no stale reviews, force-pushes, or deleted protection.

**Release tags** (`v*`) are protected by an active ruleset: only the repository owner (admin) can create, update, or delete them — the release pipeline (GHCR images + GitHub Release) can therefore only be triggered by the owner.

## Contributing

All work is tracked in [GitHub issues](https://github.com/Pranesh-Selvaraj/Nexus/issues) — every PR links its issue and ships the documentation updates it requires. See [CONTRIBUTING.md](CONTRIBUTING.md) for the full workflow: environment setup, branching strategy, PR checklist, and commit conventions.

## Security

Found a vulnerability? Please **do not open a public issue**. Report it privately — see [SECURITY.md](SECURITY.md) for the process and supported versions.

## Issue tracker

All bugs, enhancements, and planned work are tracked as **GitHub issues** — there is no roadmap section in this README.

- Browse or open issues: [github.com/Pranesh-Selvaraj/Nexus/issues](https://github.com/Pranesh-Selvaraj/Nexus/issues)
- Upcoming work carries the [`roadmap` label](https://github.com/Pranesh-Selvaraj/Nexus/labels/roadmap)
- Small, well-scoped tasks for new contributors carry the [`good first issue` label](https://github.com/Pranesh-Selvaraj/Nexus/labels/good%20first%20issue)

**Project convention**: every pull request must link the issue(s) it resolves and must include the documentation updates it requires (README, SECURITY.md, `.env.example`, CONTRIBUTING) in the same merge — see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT © [Pranesh Selvaraj](https://github.com/Pranesh-Selvaraj) — see [LICENSE](LICENSE).
