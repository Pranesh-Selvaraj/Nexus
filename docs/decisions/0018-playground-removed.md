# 0018 — The playground is removed

- **Status:** Accepted (supersedes decisions 25 and 27 of ADR 0015)
- **Date:** 2026-12-02
- **Phase:** post-`v0.4.21`
- **Issues:** #182

## Context

`/playground` sent caller-written turns to the chat model with no retrieval, no
conversation and nothing stored, and could compare two to four models on the same
turns. It was useful for exactly one thing: seeing what a model does with an
instruction before committing to it.

That need is now met better inside a conversation. **Compare models** (ADR 0015,
decision 37) asks the same _grounded_ question of two to four models, shows the
answers side by side with the same sources and citation numbers, and keeps the
chosen one as a real turn. The playground's comparison could not show evidence at
all, and its answers were never saved — so the only thing it could do that chat
cannot is produce an answer with no grounding, which is the thing Nexus is not for.

Keeping it cost a route, a sidebar entry, a palette destination, an icon, a
contract module with its own tests, a smoke section, a browser spec and a
paragraph of documentation explaining when to use which — for a capability that
duplicates a better one.

## Decision

Delete the feature: `playground.router.ts`, the contract module and its tests, the
page, its route, the sidebar entry, the palette destination, the flask icon, the
smoke and browser specs, and the documentation.

## Consequences

- One fewer way to spend tokens on an answer that cannot cite anything.
- The prompt library keeps its path: a prompt is saved from the composer's `/`
  palette, which is where a person is when they decide an instruction works.
- ADR 0015 decisions 25 and 27 are marked superseded and kept, so the reasoning
  that produced the feature stays readable.
- The `openai.temperature` setting stays: chat still uses it.

## Alternatives considered

- **Keeping the playground for prompt tuning.** Rejected: tuning is what a
  conversation does, with the advantage that the result can be kept. "Save as
  prompt" survives as the prompt library's own create action.
- **Keeping it behind a feature flag.** Rejected: a flag is for a capability whose
  value is uncertain, not for one that has been superseded. Flags that stay on
  forever are just dead code with a switch.
