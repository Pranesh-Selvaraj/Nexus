# 0013 — A flat rail, and chat that can leave the documents out

- **Status:** Accepted
- **Date:** 2026-12-01
- **Phase:** post-`v0.4.20`
- **Issues:** #157, #158
- **Supersedes:** the rail half of #137 (personal folders)

## Context

Two product complaints arrived together, and they share a cause: features were
added because they were possible, not because the learner asked for them.

**Folders asked for filing before finding.** #137 shipped personal sidebar
folders with assignments, a per-topic move menu, folding and a delete that
leaves topics alone. All of it worked, and none of it was used: a person with
five topics scans five names faster than they can decide which folder a topic
belongs in. Folders also created a second notion of order (manual, per user)
next to the one the product actually knows (what has work due), so the rail
could show a topic filed under "Learning" above the topic that needed review.
The stack was real — two tables, a router, a tree builder, tests, a spec — which
is exactly the shape of feature that survives on sunk cost.

**Chat was always retrieval.** Every answer retrieved chunks, every prompt told
the model to cite them, and every conversation stored its sources. That is the
right default for a topic — it is what makes an answer checkable — but it made
Nexus useless for the ordinary question a learner asks mid-session ("what is a
monad?", "remind me what a p-value is") when the topic has no source for it.
The only workaround was to leave the topic and open another tool.

## Decisions

### 1. No folders; the rail is one flat list of topics

The `folders` and `folder_assignments` tables, the `folders` router, the tree
builder, the move menu and their tests are removed; migration `0027` drops both
tables. The rail renders topics in the order the API returns them, with the
source count, and the `+` in the header goes to the Topics gallery where a topic
is actually created.

**Why:** a sidebar is a map, and a map that can disagree with reality (a topic
filed away, its work due) is worse than a short list. Ordering that matters —
what needs you — is computed, not filed.

**Consequences:** filing is gone for good; there is no "hidden" topic, so a
long list is the failure mode to watch, and grouping (by scope, by kind) would
have to come from data rather than user maintenance. Migration `0027` deletes
the tables, so assignments do not survive an upgrade — they were personal
organisation only, and nothing referenced them.

### 2. A conversation records whether it is grounded

`conversations.grounded` (boolean, default `true`) is the mode of the
conversation; `chat.stream` accepts `grounded` for the turn and persists the
change, `chat.listByWorkspace`/`byId`/`recent` return it, and the rail marks a
plain conversation. When `grounded` is false the server skips retrieval
entirely — no embedding request, no search — emits no `sources` event, returns
no sources with the answer, and swaps the system prompt for a plain one that
drops the citation rules and says the documents are unavailable.

**Why:** grounding is a property of the question, not of the account. A model
told to "answer only from the sources" and handed none will invent citations;
a model told to cite `[1]` with an empty source list will cite nothing. The
prompt and the retrieval have to change together, which is why this is a server
decision and not a presentation toggle.

**Consequences:** plain answers are unverifiable by design, so the source panel
is absent rather than empty, the header says "Plain chat", and the rail badge
makes it visible before opening. Persona instructions still layer on top of the
plain prompt; the configured `prompt.system` setting is ignored in plain mode
because it is written for grounded answers. Temporary chats follow the same
rule and persist nothing either way.

## Alternatives considered

- **Keep folders behind a setting.** Rejected: the setting would be the only
  consumer of the code, and a hidden feature still has to be migrated and
  tested forever.
- **Make folders the default grouping and keep an "unfiled" catch-all.**
  Rejected: that is what #137 shipped, and it is what produced the empty
  "Learning 0" group above the topics that had work.
- **A "no sources" toggle that only hides the panel.** Rejected: the server
  would still retrieve, the prompt would still demand citations, and the answer
  would claim to be grounded while showing no evidence.
- **A separate "plain assistant" app area.** Rejected: the value is asking a
  side question _inside_ the topic you are studying, without losing the topic's
  context (model choice, history, exports).

## Verification

- `0027_plain_chat_no_folders.sql` drops both folder tables and adds
  `conversations.grounded`; applied to the dev database and asserted by
  `information_schema` and `to_regclass`.
- Backend unit tests pin the prompt split: a plain turn sends only the question,
  ignores sources even when supplied, and uses the plain prompt; a grounded turn
  keeps `Cite sources inline` and an `<source id="1">` block.
- `e2e/plain-chat.spec.ts` proves the browser contract: the toggle reaches the
  server, no source panel appears, `chat.byId` reports `grounded: false`, the
  stored assistant turn has no sources, the rail marks the chat `plain`, and
  reopening the conversation keeps the mode.
- The rail is checked by the visual suite (`01c-rail-topics`), which also shoots
  the plain-chat toggle and answer (`03q`, `03r`).
