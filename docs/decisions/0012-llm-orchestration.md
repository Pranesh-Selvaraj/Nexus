# 0012 — LLM orchestration: we own the pipeline, and we adopt a framework only when a named trigger fires

- **Status:** Accepted
- **Date:** 2026-11-29
- **Phase:** post-`v0.4.18`
- **Issues:** #128, #127, #133

## Context

Nexus is heading towards a learning harness rather than a chat app: ingestion of arbitrary material, a mastery model with scheduling, adaptive practice, tutoring, assessment and measurement — used frequently and over long periods.

That direction raises a fair question: won't a framework like LangChain (or LangGraph) eventually be needed, and is removing it now premature?

Two facts shaped the answer:

1. **What was installed was not the framework.** The dependency was `@langchain/textsplitters` plus its `@langchain/core` base — used for one call site (`RecursiveCharacterTextSplitter` in `chunking.service.ts`). There was no `langchain` package, no loader or integration packages, no graph runtime. Keeping it would not have prepared us for agentic flows; adopting LangGraph later installs a different package at a version chosen then.
2. **The pipeline is already ours, on purpose.** Parsers with decompression/entry/size limits and an SSRF guard, chunking, pgvector + `tsvector` retrieval with reciprocal-rank fusion and per-dimension indexes, conversation persistence, streaming over WebSocket, BullMQ for durable jobs, FSRS for scheduling, usage accounting per answer. Every one of those is more specific than a generic wrapper, and several are places where a generic loader would have been a regression (a document loader does not enforce a 5:1 decompression ratio).

What remained genuinely unowned was **orchestration of stateful, multi-step flows**: "diagnose → probe → explain → quiz → reschedule", paused for the learner and resumed tomorrow, with per-step retry when a provider fails.

## Decisions

### 1. The pipeline stays ours

Loading, splitting, embedding, retrieving, persistence, scheduling and metrics are product code. They are versioned with the database schema and the prompts, they carry the security limits, and they are covered by the ingestion suite and the smoke run.

**Why:** these are where the learning quality actually lives (what a citation points at, what a day's practice contains, how a card is scheduled). A framework abstraction here buys nothing and costs control over exactly the details that matter.

**Consequences:** we maintain them — including the splitter that replaced LangChain's — and we own their edge cases. This was accepted deliberately when the splitter landed with its own invariant tests (size bound, overlap bound, no text lost, unbreakable runs).

### 2. No framework is installed "just in case"

An unused dependency does not age into readiness. It ages into advisories: LangChain's transitive `langsmith` is the package that already forced the CI audit job to report-only once (#25), and the tree costs ~10 packages and ~180 MB in every image. When the need arrives, the right package is chosen then.

**Consequences:** if LangGraph (or an equivalent) is adopted later, the install and the migration are a deliberate change with a record — not an inheritance from a splitter.

### 3. Adoption happens on a trigger, and the triggers are stated

We adopt an orchestration framework when **one** of these is true:

1. **A flow needs ≥2 pause points with resume** (the learner comes back tomorrow mid-session) or human-in-the-loop approval — i.e. the state machine no longer fits in one function and its state must be durable and inspectable.
2. **Agentic tool use becomes core rather than experimental** — tool calls across turns with per-step retry, budget and fallback.
3. **Multi-provider divergence becomes the bottleneck** — three or more providers with incompatible tool-call or structured-output schemas where an adapter layer is cheaper than our own switches.
4. **Evaluation outgrows fixtures** — dataset runs, judged scoring and regression gates at cohort scale.

**Why a trigger rather than a date or a feeling:** it makes "should we add this?" a question with an answer, and it keeps the decision out of whichever pull request happens to be open.

### 4. The candidates are named, not implied

When a trigger fires, the evaluation starts from: **LangGraph** for durable, resumable flow execution; the **OpenAI SDK's tool calling** for a single-loop tutor; **LangSmith** only if hosted tracing is acceptable for a self-hosted product. Each is judged on that trigger's needs, with the dependency cost measured like any other (see #127).

## Alternatives considered

- **Keep LangChain as insurance for future agents.** Rejected: it is not the graph runtime we would use, it cannot be upgraded into one, and it costs 180 MB plus advisory surface from now until then.
- **Adopt LangGraph now, pre-emptively.** Rejected: no flow currently needs durable step state; building tutoring as a graph before the pedagogy exists would shape the product around the framework.
- **Never adopt a framework.** Rejected as dogma: if trigger 1 or 2 fires, hand-rolling checkpointing and resume over BullMQ is worse engineering than using a runtime built for it.

## Verification

- The splitter that replaced LangChain's splitter is covered by seven invariant tests plus the unchanged ingestion suite; the smoke run (227 assertions) exercises parse → chunk → embed → retrieve across text, PDF, EPUB and image paths.
- The dependency removal was measured on the resolved tree: 10 packages and ~180 MB fewer, and the lockfile no longer references `langchain`, `@langchain/*` or `js-tiktoken`.

## Deliberately not included

- Any framework adoption now.
- A general dependency policy — that lives in #127; this record only fixes the orchestration direction and its triggers.
