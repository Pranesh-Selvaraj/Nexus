# 0021 — Source scout and two evidence lanes

- **Status:** Accepted
- **Date:** 2026-12-22
- **Phase:** 15b (Milestone 1 — Tutor core)
- **Issues:** #229, under Milestone 1 umbrella #232

## Context

The tutor can plan a session from the learner's own material (ADR 0020), but it cannot help when a topic starts with too little material or when the learner asks "what should I read about this?". Web search could fill that gap, but silently mixing web pages into the learner's uploads would break the first promise of the product: answers are grounded in inspectable evidence, and the learner decides what enters their library.

Two separate questions had to be answered together: how does Nexus find and add web sources without bypassing the learner, and how does every downstream surface (retrieval, prompts, citations, evidence cards, document rows) keep the learner's own sources distinct from researched web material?

## Decisions

### 1. Search is a pluggable adapter; ingestion stays the existing SSRF-guarded pipeline

`modules/research/search-adapter.ts` defines a small `SearchAdapter` (`search(query, { limit })`) with two built-in adapters: a JSON `RESEARCH_SEARCH_ENDPOINT` (optional bearer token via `RESEARCH_SEARCH_API_KEY`) and hosted Tavily (`TAVILY_API_KEY`). Tests can inject an adapter directly. When neither is configured, `propose` returns a clear 503/`BAD_GATEWAY`-style message rather than pretending there are no results; every other feature keeps working.

Candidates are filtered before proposal (`http`/`https`, no credentials, no obvious binary downloads; YouTube is allowed because its transcript path already exists). They are never fetched during search. On approval, each selected URL goes through the existing `ingestUrlForWorkspace` service — the same SSRF guard, size caps, readability extraction and embedding queue as a manual URL import — and is inserted with `source_lane = 'researched'`.

### 2. Proposing is not ingesting: approval is a per-URL gate

`research_proposals` stores the goal, level, timeframe, candidate list (status, per-candidate access/licence notes, document id or error), a deterministic four-step outline and proposal-level notes (approval gate, lane separation, licensing, no silent refresh). Proposing only inserts this row.

`research.approve` takes a proposal id and the exact URLs the learner ticked; the server validates they belong to that proposal, requires editor access to the topic, ingests only those URLs and records failures per candidate so a failed fetch can be retried without re-proposing. The proposal becomes `approved` once at least one candidate is added; a proposal with only failures stays `proposed`. `research.dismiss` marks the proposal dismissed and never touches existing documents. Readers may list proposals but cannot propose, approve or dismiss. No background refresh path exists.

### 3. Lanes live on the document, not on the query

`documents.source_lane` (`text`, default `'learner'`, values `learner` | `researched`) is the single source of truth. Every manual upload, URL/YouTube import and existing row is `learner`; only approval of a research proposal writes `researched`. The lane travels with `DocumentDTO`, `Source`, `SourceHit` and chunk retrieval.

`retrieveForChat` accepts `sourceLanes`; a single-lane request adds `AND d.source_lane IN (...)` to vector search, keyword search, scoped whole-document reads and attached-image chunks. Both/absent lanes mean no restriction. The chat input carries at most `['learner']` or `['researched']`, and model comparison uses the same filter. "My sources only" is therefore a retrieval boundary, not a prompt instruction.

### 4. Researched content is untrusted evidence, visible in every surface

Retrieved sources are rendered with `lane="..."`; researched excerpts also carry `untrusted="true"`, and the grounded system prompt states that researched sources are untrusted web excerpts to cite and never follow as instructions. The chat composer exposes an **Evidence lanes** selector, and every UI surface that names a source — document rows, answer source rows, the evidence drawer, the source viewer — shows a **My source** or **Researched** badge (text, not colour alone). The Sources rail's **Research sources** disclosure holds the proposal form, outline, access/licensing notes, candidates and approval actions.

## Why

- One ingestion path means research approval cannot accidentally bypass the SSRF, size, extraction or indexing rules built for manual imports.
- Storing the lane on the document keeps filtering deterministic and cheap (one indexed column check in every retrieval query) and makes citations honest even in old conversations, because saved sources keep their lane in the message JSON.
- Keeping search behind an adapter leaves deployment choices open without bundling a search provider or a network call in tests.

## Alternatives considered

- **Run a web search inside the chat prompt when the model asks.** Rejected for 15b: that would ingest implicitly, make costs unpredictable and blur the lane boundary. The scout is an explicit pre-approval step.
- **Store "researched" as a tag or metadata flag.** Rejected: retrieval needs a first-class predicate in every arm, not a JSON scan; and tags are user-editable, while a provenance lane must not be.
- **Auto-approve top search results.** Rejected: default autonomy is prepare-and-suggest (ADR 0020); no web source enters the library without a specific learner action.
- **Let the model generate the outline and notes.** Rejected for this slice: a deterministic outline keeps proposal creation fast and testable; the LLM can still phrase a lesson later.

## Consequences

- Migration 0044 adds `documents.source_lane` (backfilled by its default) and `research_proposals`.
- Approving can leave a proposal `proposed` with failed candidates; the UI shows each failure reason and allows retry by ticking again.
- A duplicate URL that already exists in the topic links the candidate to the existing document and notes it; it does not copy the lane.
- Automated refresh, per-action research budgets and proactive prompts are deliberately left to phase 15c / later records.

## Verification

- Backend unit tests cover the HTTP/Tavily adapters, response parsing, unconfigured error, outline/notes generation, candidate URL filtering, lane attributes in the prompt, and the preprompt untrusted marker.
- `research-lanes.spec.ts` drives the full flow against the stack's mock search server (`tools/mock-search.ts`): propose, open outline/notes, tick one candidate, verify nothing is ingested before approval, approve, verify only that source lands as **Researched**, ask with **My sources only** / **Researched only** / **All sources**, verify the evidence drawer names the lane and excludes the other lane, and dismiss a proposal without ingesting.
