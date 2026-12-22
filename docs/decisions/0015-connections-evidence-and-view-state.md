# 0015 — Connections as roles, evidence beside answers, and state that survives a switch

- **Status:** Accepted
- **Date:** 2026-12-02
- **Phase:** post-`v0.4.21`
- **Issues:** #175, #173

## Context

Three problems kept showing up in the same place: the seam between what Nexus
claims and what it can prove.

1. Provider configuration was one chat connection plus lookalike cards. A
   workspace can use five different providers — chat, embeddings, vision,
   dictation, read-aloud — and each can point somewhere else. The UI re-derived
   inheritance rules in the browser, "Test connection" was a single
   chat-and-embeddings check with one sentence of output, and a missing key was
   reported as the provider's own 401 ("invalid credential"). That message cost a
   user an afternoon: their key was fine, the embedding origin was wrong.
2. An answer's `[n]` markers were inert text and its sources were a list of
   chunks. The passage the answer rests on lived behind a disclosure triangle,
   numbered by chunk within the answer, so "source 3" in one turn and "source 3"
   in the next could be different documents.
3. Switching conversations threw away the question being typed and the reading
   position. Every long answer had to be re-found by scrolling.

## Decisions

### 1. A provider is a role, and the server resolves it

`apps/backend/src/modules/settings/providers.ts` is a registry of five roles
(chat, embeddings, vision, stt, tts), each with its settings keys, whether it may
inherit the chat connection, and the kind of probe that proves it. Inheritance
(base URL, key, and model when unset) is resolved on the server and exposed by
`settings.connections`; the browser renders the result instead of repeating the
rules. Nothing in that payload is key material.

`settings.testRole({ role })` runs one role's probe and returns ordered **steps**
— endpoint reachable, credential accepted, model served — each with an optional
machine-readable failure (`auth`, `plan`, `model`, `endpoint`, `unreachable`).
`settings.testOpenAI` remains as the combined chat + embeddings check used by
scripts and the smoke suite.

**Why:** a connection failure is a claim about which part broke. A single
sentence cannot carry that, and re-deriving inheritance in two languages
guarantees they drift.

**Consequences:** adding a capability means adding a role, not a card. The probe
spends real provider calls, so it is gated to the instance owner in the UI;
readers still see the resolved connection. A remote endpoint with no usable key
fails before any request is sent, and the `.env.example` placeholder is never
treated as a credential.

### 2. Citations belong to the conversation, not to the answer

The chat router numbers an answer's sources per **document**, continuing the
numbers already used earlier in that conversation
(`modules/chat/citations.ts`), and stores the number on each source in the
existing JSONB column. Passages from one document share its number. The client
groups by document, shows the passages inside, and treats `[n]` as a button.

**Why:** a citation is a promise that "source 3" means the same thing later.
Chunk-relative numbering breaks that promise on the second answer.

**Consequences:** no migration — the number rides in `messages.sources`. Error
messages carry no sources, so they never consume a number. Re-indexing a
document does not change its number (the document id does not change).

### 3. Evidence opens beside the answer, not under it

Clicking `[n]` opens an evidence drawer: one card per document with its number,
the relevance band (strong/partial/weak, not a percentage), whether the answer
actually cited it, and every passage with page and heading path. Each passage
offers "Ask about this passage", which turns it into a question in the composer.
On wide screens it is a right-hand drawer (the transcript keeps its width); on a
phone it is a bottom sheet. The compact list under the answer stays for scanning.

**Why:** the learner should be able to check the claim without losing the
answer. A tooltip cannot hold a passage, and an accordion inside the bubble
pushes the answer off screen.

**Consequences:** the drawer is a dialog with a single accessible Close control
(the backdrop is a plain layer, not a second button). Source groups are headings,
not landmarks. The retrieval inspector ("Why these sources?") remains the place
for scores; the drawer is for reading.

### 4. Per-conversation view state lives in the tab

`features/chat/view-state.ts` keeps the unsent draft and the reading position
per `(workspace, conversation)` in `sessionStorage`, with an in-memory fallback
when storage is unavailable. It never touches the server and disappears with the
tab.

**Why:** a half-written question is the most expensive thing on the screen, and
losing it because you glanced at another topic is a self-inflicted wound.

**Consequences:** nothing is synchronised across devices, and nothing here is a
record of learning. Malformed or partial entries degrade to an empty state.

### 5. The composer is a command surface

`features/chat/commands.ts` defines six learning moves (`/explain`, `/quiz`,
`/cards`, `/summarise`, `/socratic`, `/check`). They insert an editable prompt;
they do not send, hide state, or call a model. The palette is a listbox with
arrow-key selection, Enter/Tab to insert, Escape to dismiss for the current text.

**Why:** the moves a learner repeats most are worth one keystroke, but the
instruction must stay visible and editable — it is the learner's request.

**Consequences:** commands are data; adding one is a template and a label. The
palette never opens inside a URL or a word, and never inside code.

### 6. One palette for "take me there"

`⌘K` / `Ctrl-K` (registered in the shared shortcut table, so it also appears in
Settings) opens a palette of pages, topics, recent conversations and two global
actions (connections status, focus the composer). It is a navigation surface
only: it never writes, so opening it mid-draft is safe. Conversations are
included because `/conversations/:id` is a real address; documents are not,
because there is no document route yet.

**Why:** the rail answers "what am I working on", not "where is the thing I am
thinking of". A single box with keyboard selection beats hunting through the
rail, and it teaches the URL structure by showing the destinations.

**Consequences:** the palette reads two existing queries (topics, recent
conversations) only while it is open. It is not a search engine: no full-text
search over message bodies (that is #82), and no document results until a
document view exists.

### 7. Mentions scope retrieval, not the prompt

Typing `@` in the composer offers the topic's ready sources. Selecting one adds
a chip and sends `documentIds` with the turn; the server intersects those ids
with the topic and scopes both retrieval arms (vector and keyword) to them. The
mention token itself is removed from the message text: the scope is data, not
wording the model has to interpret.

**Why:** "what does _this_ paper say" is a normal question, and a prompt-level
instruction ("only use document X") is a request the model can ignore. A
retrieval filter cannot be ignored — the other documents are never fetched.

**Consequences:** the scope is per turn and per conversation state, not stored
with the conversation (a follow-up sent later starts unscoped unless you re-add
the chip). Ids from another topic match nothing rather than erroring. With no
sources selected the default is unchanged: the whole topic.

### 8. Editing a question forks the conversation

> **Superseded by ADR 0019.** Editing rewrites the question in place and removes
> the turns after it: a correction is not a branch, and the fork left an
> `(edited)` twin in every chat list.

Saving an edited question copies every message _before_ that turn into a new
conversation in the same topic (`chat.fork`), titles it `… (edited)`, and sends
the edited question there through the ordinary streaming path. The original
conversation is never modified.

**Why:** "that is not what I meant" is a normal move, and the answer you already
have is often the thing you want to compare against. A destructive re-ask loses
it; a branch tree needs a schema this product does not otherwise need.

**Consequences:** no migration and no new message model — a fork is a real
conversation, so History, search, export and sharing already work on it. Editing
the first question forks an empty conversation. The shell is deliberately _not_
navigated to the fork during the edit: remounting the panel would drop the stream
that is about to start.

### 9. A question typed while an answer streams is queued

The composer stays usable during a stream. Up to three questions wait in a
bounded FIFO queue, shown as chips with a remove control; the first is sent when
the stream completes (or fails), through the same send path as a typed message.

**Why:** the next question usually occurs while reading the current answer, and
blocking the composer (or silently dropping the text) is a small, repeated loss.

**Consequences:** the queue is client state, not persisted: closing the tab drops
it, and it is not shared between devices. `queue.ts` holds the rules (limit,
order, label) as pure functions so the behaviour is tested without a browser.

### 10. Reading comfort is per device

Text size, reading width and message spacing are separate per-device settings,
applied as `data-chat-font`, `data-chat-width` and `data-chat-density` on
`<html>` and read by CSS variables. They sit next to the theme, not in instance
settings.

**Why:** the same answer is comfortable at 14 px on a wide monitor and at 16 px
on a phone. A single global typography choice forces one of them to be wrong.

**Consequences:** the choice never leaves the browser (localStorage, like the
theme). Malformed or partial values fall back to defaults per field, so a
hand-edited entry cannot break the layout.

### 11. A turn keeps every answer it produced

Regenerating no longer deletes the previous answer. Each assistant row carries an
`answer_history` (versions plus the active index); the row's own
`content`/`sources`/`usage` stay a denormalised copy of the active version, so
history, export and retrieval need no change. The footer shows `‹ 2/3 ›` and
`chat.selectAnswer` switches version.

**Why:** regenerating is usually "show me a different explanation", not "forget
the first one"; keeping both makes comparison possible and makes a bad
regeneration recoverable.

**Consequences:** one migration adds a nullable JSONB column, capped at five
versions per turn (older ones are dropped). A row written before the feature
seeds its first version on the next regeneration. The cap is a storage decision,
not a product one; it can be raised without a schema change.

### 12. A 👎 carries an optional reason

Feedback accepts a one-line comment (280 characters), stored on the message and
shown under the answer. Choosing 👍 clears it.

**Why:** a bare thumb tells you a change was worse, not what was wrong with it.

**Consequences:** the comment is per message and per user only in the sense that
the row is shared by the conversation's readers; it is not a private note.

### 13. Archive is the reversible alternative to delete

`conversations.archived_at` hides a conversation from the history list and from
the cross-topic recent list while keeping its rows. The chat header archives the
open conversation; an always-open **Archived (n)** section in the history panel
restores one.

**Why:** a long study thread is expensive to rebuild, and deleting is the only
destructive action the chat surface offered.

**Consequences:** archived conversations still count against storage and remain
reachable by id (a link keeps working). Deleting remains available for the cases
where removal is the point.

### 14. Sources can be added from the composer, but not auto-scoped

The composer's paperclip opens a panel with the two ways in the rail already
offers (a file upload and a URL ingest). Both call the same server paths, so
ingestion, limits, magic-byte validation and SSRF protection are unchanged.

A newly added source is **not** automatically added to the `@` scope of the next
question. Indexing is asynchronous; scoping to a document with no passages yet
would produce an empty retrieval and an answer that says it does not know, for a
reason the learner cannot see.

**Why:** attaching the paper you are about to ask about is part of asking, and
leaving the composer to do it loses the thread.

**Consequences:** the source appears in the rail with its indexing state and
becomes citable when ready. The panel is honest about that ("usable once
indexing finishes") instead of implying the next answer will use it.

### 15. Saved prompts are personal, and variables are derived

A prompt library lives in a `prompts` table owned by the user (not the topic): how
you ask is personal and should follow you between topics. A prompt appears in the
composer as a `/` command whose name is a slug of its label. `{{variable}}`
placeholders are parsed from the body on read, never stored, and the composer asks
for their values before inserting; a blank value leaves the placeholder visible
rather than silently emptying the instruction.

**Why:** the instructions a learner repeats are the expensive part of asking, and
storing variable metadata separately would let it drift from the text the moment
someone edits a prompt.

**Consequences:** two prompts cannot share a name for one user (a unique index,
surfaced as a clear conflict). Variables are limited to short identifiers so a
`{{...}}` inside prose or code is left alone. The composer form is a small panel,
not a modal, so focus stays near the text being written.

### 16. Body search lives in the palette, ranked by full text

`chat.search` runs a full-text query over `messages.content` with
`websearch_to_tsquery('simple', …)` and returns up to twenty hits with a
Postgres-generated excerpt, scoped by the same workspace-access predicate as
every other list. The palette shows them as an **In messages** group for queries
of two or more characters, debounced so typing does not search per keystroke.

**Why:** "where did I read that?" is the other half of navigation, and the answer
is usually a sentence inside an old answer, not the conversation title.

**Consequences:** the excerpt is plain text (Postgres's `<b>` markers are
stripped, never rendered as HTML). The search is an exact scan: there is no
`messages` full-text index yet, which is fine for personal corpora and filed as a
follow-up rather than hidden. A hit opens its conversation, not the exact message,
because the conversation route has no message anchor yet.

### 17. First-run setup is a three-step wizard, and the last step is evidence

An instance with no ready connection says so on Home (owner only) and offers a
wizard: choose a provider, enter the endpoint and key, pick a model, then save and
test. `settings.listModels` accepts optional draft `{ baseUrl, apiKey }` overrides
so the endpoint can be probed **before** saving; that override is owner-only,
because it makes the server call an arbitrary URL with an arbitrary key.

**Why:** the failure this feature exists for is "I cannot configure API keys" —
the user reaches a settings page full of fields, saves something, and gets a
provider error they cannot act on. One decision per step, and an ending that shows
what was verified, is a different experience from a form.

**Consequences:** the wizard writes the same settings keys the presets do, so the
panel and the wizard cannot diverge. It does not replace the panel: an instance
with a working connection never sees the wizard unless it asks for it. The Home
banner is hidden for non-owners, who cannot fix it.

### 18. Sessions are listable and revocable; the owner can end any account's

`sessions` gained `user_agent`, `ip` and `last_seen_at`, captured at sign-in and
touched at most hourly by session lookups. `account.sessions` returns opaque
session ids with the browser label and a `current` flag; `account.revokeSession`
ends one, `account.revokeOtherSessions` ends the rest, and the owner-only
`account.users` / `account.revokeUserSessions` list accounts and end any
account's sessions. Tokens are never exposed.

**Why:** a session you cannot recognise cannot be revoked responsibly, and "sign
out everywhere" is the only safe answer to a shared or lost device. Without a
label the list is a column of opaque ids.

**Consequences:** one migration adds three nullable columns. The hourly touch is
a deliberate trade: exact "last used" would mean a write on every authenticated
request. Revoking the current session signs this browser out on its next request
(the client already treats a 401 as a sign-out). Disabling or deleting an account
is _not_ part of this: ending sessions and removing an identity are different
decisions.

### 19. A scoped question about a short source uses the whole document

When a question carries `documentIds` and the named documents together fit under
`rag.fullTextMaxChars` (default 50 000, `0` disables), retrieval is skipped: the
documents' chunks are assembled in reading order into one source per document,
marked `fullText`, and the answer is generated from that. Above the cutoff the
normal scoped retrieval runs.

**Why:** "what does _this_ paper say about method?" needs the paper, not the three
chunks that share words with the question. Below the cutoff this is both more
complete and cheaper (no query embedding, no candidate search).

**Consequences:** the assembled text is built from stored chunks, so it is exact
for text-like formats and inherits any chunking loss for tables. A document that
is too large falls back to retrieval instead of being truncated; a scoped
document with no text (still indexing) also falls back, and the answer says it has
no sources rather than inventing context. The cutoff is an instance setting, so an
operator can disable the mode with `0`. `partsWithinCutoff` was considered and
dropped: sending the first N characters of a long document would answer from a
truncated source without saying so.

### 20. The source viewer shows text first and the original second

"Open source" in the evidence drawer opens a panel with the document's text
grouped by page — the same text the answer was given — scrolled to the cited page,
plus **Open original**, which serves the stored file from
`GET /api/documents/:id/file` behind the same workspace predicate as every other
document read.

**Why:** the evidence drawer proves which passages were used; the reader still
needs to check them in context. Text-first works for every ingested format (and is
searchable/selectable), while the original matters for PDFs and images.

**Consequences:** inline serving is limited to PDFs, images and textual formats;
HTML is served as `text/plain` because a stored page that runs script on this
origin is stored XSS, and office/archive/audio files download instead. The
response is capped at 400 000 characters and says when it is truncated. Page
anchors exist only where the chunks carry a page, so a page-less format opens at
the top.

### 21. Retrieval changes are measured against a per-topic golden set

Each topic can hold golden questions with the documents a correct answer must
cite. A run retrieves for every question through `retrieveForChat` — the same
pipeline, profile, weights and rewrite settings chat uses — scores Recall@k, MRR
and nDCG@k with binary relevance, stores the aggregate and the per-question
detail, and reports the delta against the previous run.

**Why:** seven retrieval changes landed in one change set. Without a number, every
one of them is a claim; with stored runs, a regression is visible and traceable to
the question that broke.

**Consequences:** the set is per topic (a golden answer is only meaningful against
one corpus), editor-scoped because a run spends the instance's embedding quota,
and capped at 100 questions so a set stays reviewable. Metrics are computed over
_documents_, not chunks: the learner's question is "did it find the paper", and
chunk-level recall is unstable across chunker changes — precisely the changes this
tool exists to judge. An empty set is refused rather than reported as 0.

### 22. Usage is attributed to the account that asked, or to nobody

Every message row records `user_id` — for the user turn and the answer — and
`usage.byUser` groups answers by that column. Rows written before the column
existed have no owner and are returned as a null row labelled "unattributed".

**Why:** "which account spent these tokens" has exactly one honest source: who
asked. Inferring it from the workspace owner would be wrong the moment a topic
has more than one member.

**Consequences:** one migration adds a nullable, `set null` foreign key. The
unattributed bucket is visible, not hidden, and disappears as history ages out.
`usage.byUser` is owner-only (it names accounts); the totals and the per-topic
breakdown stay available to any member of the topic. While verifying, two related
gaps were fixed: the login limiter is now configurable
(`AUTH_LOGIN_RATE_LIMIT`) so a suite or a shared NAT address is not locked out,
and `apps/backend/tools/` is now typechecked — an undefined variable had reached
the smoke script precisely because it was excluded.

### 23. A collection is a workspace; attaching grants retrieval access

> **Superseded by ADR 0017.** The entity was a duplicate of a topic and was
> removed; any topic can now share its sources with any other, one level deep.

A shared collection is a `workspaces` row with `is_collection = true` and a
`workspace_collections` link to each topic that includes it. Retrieval searches
the topic's chunks and the attached collections' chunks in one query; the whole-
document and `@`-scoping rules stay scoped to the topic's own sources.

**Why:** the alternative — documents owned by a collection and copied into topics
— duplicates bytes, chunks and embeddings and immediately drifts. Reusing the
workspace model gives collections the memberships, roles, uploads, quotas and
sharing that already exist, and the access check is the same predicate as
everywhere else.

**Consequences:** attaching is a read grant, so an editor of the topic can attach
a collection they can read but cannot write to it. The reader's own access is
re-checked on every turn, because a membership can be revoked after the attach.
Collections are hidden from the topic list; they are created from the rail (or
the API) and are not yet curated in a dedicated gallery. Deleting a collection
cascades the attachment rows but leaves the topics intact.

### 24. Tags are free-form values on the conversation, not a registry

A conversation stores a JSONB array of up to eight tags (trimmed, deduplicated
case-insensitively, 24 characters each) with a GIN index; `chat.tags` returns the
distinct values with conversation counts, and the palette includes them in a
conversation's hint so typing a tag finds it.

**Why:** a tag registry needs renaming, deleting, colours and orphan cleanup — a
schema and three screens — for a personal recall aid. Rewriting the array on the
conversations that carry it is the whole lifecycle.

**Consequences:** renaming a tag means editing the conversations that use it
(there is no bulk rename yet); an unused tag disappears when its last
conversation drops it. Tags are per conversation and visible to everyone who can
read that conversation — they are labels, not access control.

### 25. The playground is a raw completion, not a chat

> **Superseded by ADR 0018.** The playground was removed; comparing models now
> happens inside a conversation (decision 37), where the answers are grounded in
> the same evidence.

`playground.run` sends the caller's turns and optional system prompt to the chat
provider with no retrieval, no conversation row and no persistence, returning the
content, the model the provider reports and the token usage. It is a route
(`/playground`), not a settings panel, because it produces something you keep
(a saved prompt) and should be linkable.

**Why:** tuning an instruction needs a place where nothing else is happening —
the chat always adds retrieval, history and a persona, which is exactly what you
want to isolate while judging a prompt.

**Consequences:** it uses the same provider client, so a broken provider fails
here the same way it fails in chat (and the error is the provider's own message).
Nothing is stored; "save as prompt" is an explicit second action through the
prompt library, which keeps the two features honest about what they each own.
Turns are capped at 20 and 8 000 characters, matching the chat's own limits.

### 26. The OpenAI-compatible endpoint is grounded, named by topic, and stores nothing

`POST /api/v1/chat/completions` accepts the OpenAI request shape, requires a key
with the `ask` scope, and answers from the topic named by `X-Nexus-Topic` or a
`topic:<id>` model. It runs the same retrieval and prompt as chat, returns the
standard completion (plus a `nexus` extension with the cited sources), and
supports `stream: true` with OpenAI-shaped SSE chunks.

**Why:** integrations already speak this protocol, and re-implementing them
against a bespoke API is the reason self-hosted tools stay isolated. Grounding —
not a raw model passthrough — is the reason to point them at Nexus.

**Consequences:** a topic must be named explicitly; guessing one would answer from
somebody's corpus by accident. Nothing is persisted, so API traffic is invisible in
Usage & cost and in history — a deliberate limitation filed as a follow-up rather
than a half-built conversation log. A client's `system` message replaces the
instance prompt for that call rather than being silently ignored.

### 27. Notifications are written best-effort, read per account

A `notifications` table holds a recipient, kind, one line, an optional body and an
in-app link. Two events write to it today: a comment (everyone who can read the
topic, minus the author) and a source that exhausted its indexing retries (the
topic owner). `notify()` never throws — a notification is a courtesy, and failing
the action that caused it because the bell could not be rung is the wrong trade.

**Why:** both events are invisible until someone opens the right topic and
wonders why. One line with a link is enough to close that gap.

**Consequences:** the bell polls once a minute rather than opening a socket.
Opening the panel marks everything read, which is the acknowledgement. Email
delivery stays the invitation system's job. The list is capped at 30 with an unread
count for the rest, so a noisy deployment cannot grow an unbounded panel.

### 28. Comparison sends the same turns to each model, independently

`playground.compare` accepts two to four model names, sends the identical turns and
system prompt to each in parallel, and returns one entry per model; a failure is
reported in that entry rather than failing the request. The UI shows the answers
side by side and ranks nothing.

**Why:** comparing models is only meaningful on the _same_ input — the whole point
is that the turns are identical. `Promise.allSettled` is what keeps one provider
outage from hiding the other answers.

**Consequences:** comparison lives in the playground, not chat: it is a tuning
surface, and a chat with four answers needs a different (and much larger) design
than an honest grid. Requests are capped at four models to bound cost, and the
existing playground rules apply — nothing is stored.

### 29. Rail previews show content, not metadata

Hovering (or focusing) a topic or conversation row opens a card after 350 ms: for
a topic, its kind, role and source count; for a conversation, its topic, size,
when it changed and the **last answer** (fetched by `chat.preview`, trimmed to 220
characters, access-checked). The card is `pointer-events-none` — it annotates a
row, it is not something to click into — and closes on leave, blur, scroll or
Escape.

**Why:** a title alone does not identify a conversation you last opened weeks
ago, and opening it to find out costs a navigation and loses your place.

**Consequences:** the conversation query runs only while the card is open, so
sweeping the rail costs nothing. The card is a dialog for the accessibility tree
(named by the row) but ignores the pointer, which is the compromise that keeps it
from stealing hover from the row underneath.

### 30. Message search reads a generated, indexed tsvector

`messages.content_fts` is generated from the content with the `simple`
configuration and backed by a GIN index; `chat.search` filters and ranks on that
column. The generation is done by Postgres (`GENERATED ALWAYS … STORED`), so the
column cannot drift from the text and no write path had to change.

**Why:** the first version was an exact scan that computed `to_tsvector` per row —
correct, and visibly slow once history grows. `simple` (not `english`) matches how
the palette query is built, so it works for any language without a second column.

**Consequences:** the column adds storage proportional to message text; that is the
price of the index. The smoke suite asserts the plan uses the index (with
sequential scans disabled, because a tiny table would otherwise hide the question)
so a future schema change cannot silently remove it.

### 31. API spend is recorded without storing the conversation

`api_usage` records one row per API call (account, topic, endpoint, model,
tokens), written best-effort after the answer is ready. `usage.summary` reports it
as a separate `api` block, scoped by the same workspace predicate as the chat
totals; `usage.byUser` merges API calls into each account's row and adds accounts
that only ever called the API.

**Why:** an integration that quietly spends the instance's tokens is an honesty
gap — the report said "no usage" while the provider bill grew. Storing the
conversation would have polluted a learner's history with machine traffic, which
the endpoint deliberately avoids.

**Consequences:** one migration. The API block is separate from `answers` so "how
much did the tutor answer" stays truthful. Rows are best-effort: a failed insert
loses a report line, never the caller's answer. Deleting a topic nulls the row's
`workspace_id` (spend still belongs to the account) rather than deleting it.

### 32. Disabling takes effect on every credential; deleting cascades

`users.disabled_at` makes an account unusable without touching its data. Every
entry point checks it: login returns 403 with a distinct message, session
resolution drops the account's sessions and returns unauthenticated, and API-key
verification refuses the key. Deleting the account is a real delete, and the
existing `on delete` rules cascade its data (topics, documents, chunks,
conversations, memberships, sessions, keys, prompts, notifications, usage), while
messages it wrote elsewhere become unattributed. An owner cannot disable or delete
themselves.

**Why:** before this, the only ways to stop an account were to delete it or to
change the shared password. Disabling must be immediate and complete — a
half-disabled account with a working API key is worse than no control at all — and
deletion must be predictable about what it destroys.

**Consequences:** one nullable column. Session rows are removed at disable time so
the "signed out everywhere" claim is true when the call returns, not when sessions
would have expired. Self-protection is a hard rule, not a warning: an instance with
no administrator is unrecoverable without database access. Deleting an account
does not renumber or delete other people's transcripts; their authorship becomes a
visible "unattributed" gap, consistent with how usage reports handle it.

### 33. Recognised JSON answers become widgets; the JSON stays

`parseStructuredAnswers` finds fenced JSON in an answer and recognises two shapes
it already knows how to use: cards (`front`/`back`, also `term`/`definition`) and
quiz questions (`question`, `options`, `answer` as an index or the option text). A
card flips on click and can be added to a deck; a quiz option is checked
immediately. The block itself remains in the Markdown, so the raw answer is never
replaced or hidden.

**Why:** a model returning flashcards wants them flipped, not read as JSON. But
the transcript is the record — replacing content with a widget would make the
answer uncopyable and would lie if the widget misparsed it.

**Consequences:** parsing is conservative and capped (20 items, 2 000 characters),
and anything unrecognised is ignored, so an off-format answer loses a widget rather
than its content. Adding cards goes through the existing card API, so the study
schedule stays correct; quiz answers are deliberately **not** persisted — a
one-off check is not a review, and recording it would corrupt FSRS.

### 34. Diffs are rendered; code is not executed

A fenced `diff` block is parsed into typed lines (meta, hunk, add, remove,
context) and rendered with a gutter and a summary; every other fence keeps the
existing code block. **Nothing executes.** The "code execution" half of the old
roadmap item is dropped rather than half-built: running model-authored code
inside the app's origin is a sandbox project with its own threat model, and a
half-sandbox is worse than no feature.

**Why:** a diff shown as plain code hides the only thing that matters — what
changed. Execution, by contrast, cannot be made honest cheaply.

**Consequences:** diffs are text, so they are also copyable and reviewable. The
parser is forgiving: an unlabelled or plain block degrades to code rather than an
empty box, and `rehype-highlight`'s element children are flattened back to text
before parsing (a detail the first version got wrong: children are React nodes,
not a string).

### 35. A collection is managed from one gallery, using the topic's own components

> **Superseded by ADR 0017.** Collections were removed together with this gallery;
> the rail now shares sources between topics directly.

`/collections` lists collections, and selecting one shows its sources with the
same `UploadDropzone` and `DocumentList` the topic page uses, keyed by the
collection's workspace id. Three new procedures do the managing:
`collection.update` (rename/describe — editor), `collection.remove` (delete —
owner, sources cascade), alongside the existing `create`/`list`/`attach`.

**Why:** a collection is a workspace, not a new entity. Reusing the uploader means
the quota, allowed types, vision handling and indexing states behave identically;
a second implementation would drift.

**Consequences:** there is exactly one way to add a source to a collection, and it
is the way that already exists. Deletion is destructive but honest: it removes the
sources, and topics that included the collection keep working without them —
which the confirmation says in those words.

### 36. Bulk tag operations rewrite arrays — merge, and respect edit rights

`chat.renameTag({from, to})` (with `to: null` meaning remove) rewrites the tag array
of every conversation that carries `from`, in one statement: the old value is
dropped, the new one added, the result deduplicated and sorted. It is limited by a
new `workspaceEditPredicate` — owner, or an `editor`/`owner` member — so a reader
sharing a topic never has their labels rewritten by someone else.

**Why:** tags are values with no registry, so "rename" is a rewrite, and the only
sensible behaviour when the target already exists is to merge. Sorting the result
keeps the display order stable across a rename instead of shuffling it.

**Consequences:** there is no tag table to migrate and no orphaned registry rows;
`chat.tags` already aggregates the counts the dialog shows. The dialog invalidates
the whole `chat` query namespace after a change, because the header, the rail and
the palette all read tags from different queries.

### 37. Comparison inside a chat is transient, and keeping an answer re-asks

`chat.compareAnswers` runs **one** retrieval pass and asks 2-4 models about it,
collecting each answer into a string (`Promise.allSettled`, so one failing model
cannot hide the others). Nothing is persisted. **Keep this answer** sends the
question again through the normal `chat.ask` path with that model, so the kept
answer is a real turn with citations, usage and history.

**Why:** the value of a comparison is the shared evidence — identity of sources is
what makes the difference meaningful. Persisting all columns would either create
four assistant messages for one question or a schema for "alternatives" that
nothing else uses; re-asking keeps one canonical path for what becomes history.

**Consequences:** keeping costs one extra generation, which the button implies. The
composer's send is split into `submit` (routes to a comparison when 2+ models are
chosen) and `handleSend` (always sends), so keeping an answer cannot re-enter the
comparison — a bug the first version had, caught by the browser test.

### 38. Digests are opt-in, hourly-checked, and never claim a delivery

`users.email_digest` (`off`/`daily`/`weekly`) plus `users.digest_sent_at`; a
repeatable worker job registered at `5 * * * *` calls `runNotificationDigests`,
which prefilters in SQL, decides the interval in one pure function
(`isDigestDue`), lists at most 20 unread items, and sends one plain-text mail. The
timestamp only moves when `sendMail` reports success.

**Why:** an hourly check makes "daily" mean _24 hours since the last delivered
digest_ rather than "whenever the server booted", and keeping the interval rule out
of SQL makes it testable — the SQL is only a cheap prefilter. Plain text because a
digest is a list of links, not a newsletter.

**Consequences:** with no SMTP the run is a no-op and the settings card says so; the
preference is still stored, so enabling mail later needs no re-opting-in. A user
with nothing unread is skipped without moving the clock, so the first new
notification after a quiet week does not wait another day.

### 39. Topic actions live on the row, in a portalled menu

Each topic row (rail) and each gallery card offers a `⋯` menu — also opened by a
right-click on the row or card — with Rename, Members & sharing, Export as archive
and Delete (owner only). The panel is rendered through a portal with fixed
coordinates computed from the trigger's rect, choosing up or down by available
space.

**Why:** a topic is the only container Nexus has, so everything that belongs to it
must be reachable without opening it first — that is what list rows are for. The
portal is not decoration: inside the rail the panel was clipped by the list's
`overflow-y` and sat behind the nav, so the first version's clicks landed on
"Notes". Opening members from the rail needs the topic page's dialog, so the
request is parked in `members-intent` and taken on mount — a dispatch alone is lost
when the page is not mounted yet.

**Consequences:** the dashboard topic DTO carries the caller's `role`, because
"Delete" is owner-only and the gallery would otherwise guess. Destructive actions
confirm with the topic's name and its source count, and deleting the open topic
navigates away instead of rendering a dead page.

### 40. Collaboration is a feature switch, off by default

`features.sharing` (boolean, default `false`, `FEATURES_SHARING` for a fleet) gates
member management, invitations, share links and cross-topic source sharing. The
gate is `assertSharingEnabled()` on every one of those procedures, the public share
viewer returns 404 when it is off (so links already handed out stop working), and
`config.public.features.sharing` lets the UI hide what it cannot do.

**Why:** the product's default deployment is one person on their own machine.
Presenting an empty members table, an invitation form and a "share publicly" button
in that state is noise at best and a foot-gun at worst — a capability URL is the
most outward-facing thing Nexus can mint. Turning it on is an owner's decision, and
it should be visible as one.

**Consequences:** hiding is not the guard; the server refuses regardless, so an old
tab cannot act on a feature that was switched off. The audit log is deliberately
_not_ gated — it records automations as well as membership, and a log is not a
collaboration feature. `features.` is owned by the Access section in the settings
catalogue, or the switch would render twice (once there, once in "Other").

### 41. A source is read in the sources column, not in a modal over the chat

Reading a document opens it in a pane that takes the sources column's place (440 px
at `xl`), not a modal over the conversation. The pane is the same `SourceContent` the
overlay uses, so there is one body and two presentations; **Overlay**/**Dock**
switches between them, and the choice is stored per device (`nexus.source-pane`,
default docked). Below `xl` the docked pane is hidden by CSS and the overlay renders
instead, so the phone gets the sheet without a second code path.

**Why:** three columns (history, chat, sources) at 1440 px leave the chat ~350 px
when a fourth is added; the user's request was to read the source _beside_ the chat,
and the sources list is exactly the space available. Replacing it keeps the chat
width and removes a modal that covered the answer being read.

**Consequences:** while a source is open the document list is hidden (it is the same
slot, reused), so the rail's Read buttons are one close away; `nexus:view-source` is
the single entry point (rail button, evidence dock), which keeps the pane's owner in
the topic view instead of both components owning a viewer. The evidence dock closes
itself when it hands a document over — its backdrop would otherwise cover the pane.

### 42. A quiz retry copies the missed questions into a quiz of its own

`quiz.retryMissed({quizId, questionIds})` validates that the ids belong to the quiz
and copies those questions (kind, prompt, options, answer, explanation, source
chunk) into a new quiz titled `… · missed (N)`. The result screen offers the
action only when the attempt has both right and wrong answers.

**Why:** a retry that filtered the original client-side would share its attempt
history and its best score, so "I got the missed ones right" would be
indistinguishable from "I got the quiz right". Copying makes the retry a real
quiz — the list shows it, its score means something on its own, and the original
attempt stays as it was.

**Consequences:** a client cannot author arbitrary questions: it can only name
ids that already exist in a quiz it can read, and the server copies them. The
quiz list grows by one row per retry, which is the point; deleting the retry does
not touch the original. `QuizRunner` is keyed by quiz id in the study panel so
switching to the retry resets answers and result state instead of reusing the
finished attempt's.

### 43. Weak spots come from stored verdicts, aggregated by prompt

`quiz_attempts.results` stores `[{questionId, prompt, kind, correct}]` per attempt
(migration 0041). `quiz.weakSpots` aggregates those rows by **prompt** across the
user's attempts in a topic: misses, attempts, and the latest question row for
that prompt. `quiz.practise({workspaceId, questionIds})` copies any questions that
belong to the workspace into a new quiz; `quiz.retryMissed` delegates to the same
helper restricted to one quiz.

**Why store verdicts rather than re-grade:** short answers are graded by the model
once and that verdict is not reproducible offline; re-grading on read would also
make a past attempt's result change under the learner. Aggregating by prompt is
what makes a retry quiz (which copies questions with new ids) count with the
original, which is what "what do I keep getting wrong" means.

**Consequences:** the practice quiz can only select existing questions — the ids
are validated against the workspace, so the endpoint cannot author questions. The
Quizzes list invalidates `weakSpots` when an attempt is submitted, otherwise the
list would show the cache from before the attempt (caught by the browser spec).

### 44. Conversation actions use the same menu as topic rows

`chat.rename` (editor) plus the existing `chat.archive` and `chat.delete` are
surfaced through `ConversationActionsMenu`, mounted on the rail's recent chats and
on the History rows (active and archived). It is the same portalled `PopoverMenu`
the topic rows use, opened by the `⋯` button or a right-click.

**Why:** a conversation is the other list people scan constantly, and "what is
this one? rename it / archive it / delete it" is the same need the topic menu
answered. Archive stays the reversible choice; delete confirms with the title.

**Consequences:** the actions button is labelled `Actions for <title>`, which puts
the title in the accessible name — a `getByLabel('Sentence')` in another spec then
matched a chat titled "…in one sentence?" as well as the dictation input. The
specs use exact matching; the menu's label pattern is unchanged for consistency
with topics.

### 45. "Study now" is one button that orders the two kinds of practice

The dashboard's primary action is **Study now**: fetch weak spots; if there are
any, build a practice quiz from them and open the runner, remembering to continue
into the Review tab when that quiz is left; otherwise go straight to Review. The
cards-only action is renamed **Review cards (N)** and kept as the secondary button.

**Why:** a dashboard with six numbers and two disconnected practice surfaces
leaves "what do I do now?" to the learner. Weak spots are the material the topic
keeps getting wrong, so they come first, and the cards follow in the same sitting
— one click, two phases.

**Consequences:** the ordering is a product opinion, stated in the hint under the
button ("Study now runs 4 weak-spot questions, then 6 due cards"). A failed quiz
build falls through to Review rather than blocking practice. The existing
happy-path spec looked for "Start review"; the cards button now says
"Review cards (N)" and the spec follows.

### 46. Home's digest counts weak spots across topics and names the next thread

`dashboard.overview` gains `totals.weakSpots` and a per-topic `weakSpots` count,
computed with the same prompt-grouped rule as `quiz.weakSpots`. Home's Today
sentence includes the weak-spot total, the primary button becomes **Study now:
<thread>** for the topic with the largest `dueCount + 2 × weakSpots`, and each
thread row shows a `N weak` chip. `onStartReview` on Home is gone: the button
leads to the Practice dashboard, where the topic-level **Study now** already
decides the order (decision 45).

**Why:** "where do I start?" is a cross-topic question; the topic dashboard
answers "what do I do here?". Weighting weak spots double is a product opinion
stated in the code, not a hidden heuristic: a question you keep missing is worth
more than a card that happens to be due.

**Consequences:** the overview query grows a correlated subquery per topic; it is
bounded by the user's attempts and returns a count, not rows. The e2e spec that
asserted the button names its own topic had to be relaxed — in a full suite other
topics compete for the lead, so it asserts the action and the chip on the row.

### 47. The study history is 14 day-buckets, computed in SQL, drawn without a chart library

`study.progress` gains `history: [{date, reviews, recalled}]` for the last 14 UTC
days, produced by `generate_series` left-joined to a per-day aggregate of
`card_reviews` (recalled = rating ≥ 3, the same rule as retention). The dashboard
draws it as a stacked bar per day with `role="img"` and an `aria-label` per bar,
and a one-line summary of the total and recall share.

**Why:** a retention percentage with no shape hides whether you studied at all
last week. Fourteen days is the window that fits without scrolling and matches
the two-week rhythm of spaced repetition; day buckets in SQL keep the browser from
doing date arithmetic in the user's timezone that would disagree with the
retention figure.

**Consequences:** the query is one aggregate per request, zeros included, so the
chart never reflows when a quiet day is missing. No chart library is added for
fourteen bars; the trade-off is that a future multi-series chart would need a
real one.

### 48. "Quiz me" sends the answer text through the existing generator

An assistant message's action row gains **Quiz me** when the answer is at least 20
characters: the client calls `quiz.generate({workspaceId, text: answer.slice(0,
8000), count: 5, kinds: ['mcq','truefalse']})` — the same endpoint the Practice
tab uses — and opens the result through `nexus:open-quiz`, which switches the topic
to Practice and hands the quiz id to `StudyPanel` (`initialQuizId`, remounted by
key so an already-mounted runner picks the new quiz).

**Why:** a quiz about the answer you just read is the shortest path from
explanation to recall, and the answer already carries its citations — no new
generation path, no new storage, no new DTO. The quiz is a normal quiz, so its
attempts, weak spots and mistake cards work unchanged.

**Consequences:** a reader without editor rights gets the server's refusal as a
toast (the button is not hidden by role — the chat panel does not know the role).
The text is truncated at 8 000 characters, which is the generator's own limit.

### 49. Mixed review interleaves cards and weak spots, and checks questions one at a time

`MixedSession` alternates due cards and weak-spot questions (card, question, …)
built once from `study.cards.due` and `quiz.weakSpots`. Cards go through
`study.cards.review` with the offline queue as before. Each question is checked by
a new narrow `quiz.check({questionId, answer})` — answers stay server-side in
`quiz.get` — which grades one mcq/truefalse question and refuses short answers
(grading them needs the model, which is what submitting a whole quiz is for). A
mixed session records no quiz attempts.

**Why:** the two kinds of practice are different evidence about the same topic —
what the schedule says you are about to forget and what you keep answering wrong
— so they belong in one sitting rather than two phases. `Study now` picks the
mixed session when both exist, a practice quiz when only weak spots exist (which
also handles short answers), and the review tab when only cards are due.

**Consequences:** `quiz.check` exposes the correct answer for a question the
caller can already see; it does not store anything, so a mixed drill leaves the
weak-spot list untouched by design. `WeakSpot` gains `options` so mcq questions
can be presented without another round trip.

Also fixed while verifying: a history refetch that started mid-stream (when only
the question was stored) could resolve after the answer arrived and wipe the
assistant bubble — the panel now waits for the fetched history to contain the
streamed message id before hydrating. That race was what made the browser suite
fail a different spec on each full run.

### 50. A highlight carries its source, and Notes jumps back to it

`notes.highlights.list` left-joins the source document and chunk so a
`HighlightDTO` gains `documentTitle` and `page`. The evidence dock gains a
**Highlight** action that creates the highlight with `documentId` and `chunkId`
(the passage's source id) rather than only its text; Notes shows the source and a
jump that dispatches `nexus:view-source`, which switches the topic back to Learn
(the reading pane lives beside the chat) and opens the source pane at that page.

**Why:** a highlight is the one artefact that literally came from a passage — it
should not lose where. The jump uses the same event the Documents rail already
uses, so there is one reading pane and one way to open it.

**Consequences:** older highlights created from a chat selection have no
`documentId` and therefore show no source link (they still show their quote);
new ones from the evidence dock do. `documentTitle`/`page` are optional in the
DTO so nothing that builds a highlight without a source breaks.

### 51. Home starts the session itself; the intent is peeked, not consumed

`onStudyTopic` parks the topic id (`study-intent`) and navigates to Practice;
`TopicPage` peeks it in a `useState` initializer and clears it in an effect, and
`StudyPanel` runs `studyNow()` once on mount when `autoStart` is set. Thread rows
with work gained a **Study** button that uses the same path, so any thread can
start directly, not only the suggested one.

**Why:** "Study now" that lands on a dashboard and asks you to press "Study now"
again is two clicks for one intention.

**Consequences:** the peek/clear split is not decoration — React StrictMode runs
`useState` initializers twice, so a `take` that cleared the flag in the initializer
consumed the request on the first run and returned false on the second: the
session never started in development (the browser test caught it). `members-intent`
had the same shape and the same latent bug ("Members & sharing" from the rail did
not open the dialog in dev); it now peeks and clears in an effect too.

### 52. Deck rows carry their own retention and last review

`study.decks.list` gains `retention30d` (AVG of Hard/Good/Easy over the caller's
reviews in the deck in the last 30 days) and `lastReviewedAt`, both correlated
subqueries per deck. The Decks tab renders a retention chip with bands (≥ 85 %
green, ≥ 70 % amber, below red), a thin due-share bar with an `aria-label`, the
last-review time, and a "Caught up" label instead of a disabled Review button.

**Why:** the 14-day chart answers "did I study"; a deck list should answer "which
deck is going badly". Per-deck retention is the same rule as the topic figure
(rating ≥ 3) applied to a smaller scope, so the two numbers cannot disagree.

**Consequences:** two more subqueries per deck — bounded by deck count and
indexed by card_reviews' card id. A deck never reviewed shows "not reviewed"
rather than a misleading 0 %.

### 53. Notes and highlights generate cards through the existing generator

The Notes tab gains a **Cards** action on notes (`title + contentMd`) and on
highlights (`quotedText + note`), calling `study.cards.generate({ workspaceId,
text, count })` — the same endpoint the Decks tab uses — into the default deck.
It is hidden below 20 characters, the generator's own minimum.

**Why:** notes and highlights are the learner's own words about the material;
turning them into cards closes the loop between writing and recall without a new
generation path. A highlight's own note is appended to the passage so the card
reflects why the passage was kept.

**Consequences:** nothing new is stored — the cards are ordinary cards in the
default deck, so review, retention and weak spots treat them like any other.
Generation costs a model call; the button disables while it runs.

### 54. A daily goal on Home and the dashboard, and a streak that says when it is at risk

`study.dailyGoal` (number, default 20) is an instance setting. `study.progress`
gains `dailyGoal`, `goalMet` and `streakAtRisk` (a streak exists from yesterday
but today has no review); `dashboard.overview.totals` gains `dailyGoal` and a
global `streakDays` computed from distinct review days across every workspace the
caller can review in. Home renders a goal bar, `X of Y reviews today` and a
streak chip; the Practice dashboard adds the same bar plus the at-risk sentence.

**Why:** "study every day" needs a shape. The goal is a pacing setting, not a
score; the streak stays "a day with at least one review" and says _at risk_
rather than pretending a freeze exists. The global streak counts any topic, which
is what a habit is.

**Consequences:** reviews now invalidate `dashboard.overview` — before this the
Home counts were served from the 5-second cache after a review (caught by the
browser spec, and by the offline sync which had never invalidated them at all).

### 55. A passage can become a quiz from the evidence dock

The evidence dock gains **Quiz me** per passage (`onQuiz`): ChatPanel closes the
dock and calls `quiz.generate({ workspaceId, text: passage.content.slice(0, 8000),
count: 3, kinds: ['mcq','truefalse'] })` — the same path as _Quiz me on this
answer_ — and the runner opens through `nexus:open-quiz`. Passages under 20
characters do not offer the button.

**Why:** a passage you just checked is the material you most want to test, and
the dock is where you are already looking at it. Reusing the answer-quiz path
keeps one generator, one runner entry point and one place to reason about cost.

**Consequences:** none in the schema; the quiz is a normal quiz in the list. The
dock closes first so its backdrop does not sit over the Practice view.

### 56. A floor for focus rings, a skip link, and a shortcut that starts studying

`:where(button, a[href], summary, [role=…]):focus-visible` draws a 2 px
accent-coloured outline with 2 px offset. The specificity is zero, so a component
that draws its own ring still wins. A **Skip to content** link is the first child
of the app shell (first Tab stop) and focuses `#main-content`. `⌘/Ctrl+Shift+S`
dispatches `nexus:study-now`: Home starts the suggested thread, Practice starts
its session; it is registered in `SHORTCUTS` so the Settings table lists it.

**Why:** focus was previously only visible where someone had remembered a
`focus-visible:` class — keyboard users lost the cursor on plain buttons. The skip
link is the cheapest way past a rail with dozens of rows. The shortcut matches the
product's one primary action and reuses the existing intent events.

**Consequences:** `mod+S` is deliberately left to the browser (save); the
shortcut requires Shift. The skip link has to be first in DOM order — placing it
next to `<main>` made the sidebar's first button the first Tab stop, which the
probe caught.

### 57. Topic search is a substring match over chunks and messages, with jumps

`workspace.search({ workspaceId, query })` returns up to 8 source hits (chunk +
document title + page + a snippet around the first match) and up to 8 chat hits
(best matching message per conversation, with a snippet). The dialog lives behind
a **Search** button in the topic header; a source hit opens the reading pane at
the page, a chat hit opens the conversation. Matching is `ILIKE` with escaped
wildcards, not a tsquery.

**Why:** chunks carry the language configuration their document was indexed with
(and messages use `simple`), so a single tsquery would miss half of a
mixed-language topic; a topic's corpus is small enough that substring matching is
honest and instant. The two jumps reuse the existing `nexus:view-source` pane and
the conversation route — no new navigation concept.

**Consequences:** `usage.summary` gained an optional `workspaceId`: its per-topic
breakdown is top-20 by tokens, and the usage browser spec's own topic was pushed
out once the suite had more than twenty answered topics in a day — scoping the
summary makes the assertion deterministic and the endpoint more useful.

### 58. A streak bridges exactly one missed day, once per run

`evaluateStreak(days, now, graceDays)` replaces `computeStreak` as the real
implementation (the old function is a wrapper with zero grace): a gap of two
calendar days between review days is bridged when grace is available, sets
`graceUsed`, and is spent for the rest of the run. A second gap, or a longer one,
ends the run. Grace is one per run rather than per week — a streak is a habit, not
a subscription. `study.streakGrace` (boolean, default true) turns it off.

**Why:** one bad day should not erase weeks of work, and a run that needs a
perfect record is abandoned rather than repaired. The count stays the number of
days actually reviewed, so the number never inflates.

**Consequences:** `study.progress` and `dashboard.overview.totals` expose
`streakGraceUsed`; Home's chip says `· grace used` and the Practice dashboard
explains it. `streakAtRisk` keeps its meaning: today is empty but the run is
alive — reviewing today keeps the streak without spending grace.

### 59. axe-core in the browser suite, with zero violations as the bar

`@axe-core/playwright` runs its default WCAG 2 A/AA rules on `/`, `/topics`,
`/settings`, a topic's Learn view and its Practice dashboard; the spec fails on
any violation. It found and the same change fixed:

- **Contrast**: the stock zinc 500/600 tokens were 4.1 and 2.3 on `#09090b`. Both
  are overridden in `@theme` (dark: `#9494a0`, `#84848f`; light: `#62687a`,
  `#5b6170`) — a token fix, not twenty per-component colour edits.
- **Label in name**: buttons whose aria-label reworded their visible text (the
  account button, the model chip, the `⋯` menus, the week strip). The account
  button now takes its name from its content when expanded and only labels
  itself when collapsed; the week strip carries an `sr-only` date + count before
  the visible weekday, because an `aria-label` would have to repeat the visible
  text verbatim.
- **Critical labels**: the settings slider and its number input had none; the
  upload file inputs had none.
- **Landmarks and headings**: the sidebar, history and sources `<aside>`s share
  one role, so each got a name; the chat header is an `<h2>` (the topic page owns
  the `<h1>`); the sources rail no longer skips a level.

**Why a test rather than a checklist:** every one of these came back after a
redesign at least once; a rule set in CI catches the next regression at the
component that introduced it.

**Consequences:** the run covers both themes at the default viewport, plus the
command palette, topic search, the topic menu, the rename dialog, the evidence
dock and the source pane. The dialog pass fixed: the palette listbox containing
`<li>` wrappers (now groups of option buttons with an `aria-hidden` heading and a
`role="status"` empty message), a citation link nested inside `<summary>` (moved
beside the disclosure), `<aside role="dialog">` in the dock and source pane
(`<div>` — dialog is not an allowed role for `aside`), `<form role="dialog">` in
the rename dialogs (a wrapping `<div>`), `text-white/60` on the indigo Edit
button (3.29:1 → white/85), and portalled menus landing at the end of `<body>`
outside every landmark (portal target is `#main-content` when present). The phone layout (390 × 844) is asserted as well: the five pages, the sidebar
drawer and the evidence sheet; that pass made the drawer close on Escape like the
other overlays. Larger screens are not asserted beyond the default viewport.

The light-theme pass found its own contrast failures, fixed in the same tokens:
`amber-300/400` (#b45309/#d97706) were 4.1–4.2 on the amber tint, `emerald-400`
(#059669) 2.95 on the emerald tint, and the red alert (`red-950/30` over the
light page) 3.97. The light theme now maps state 300/400 to the 800 shades
(#92400e, #991b1b, #065f46) and maps `red/amber/emerald-950` to their 50-tints so
alerts read as light cards rather than dark-red panels at 30 % alpha.

### 60. One brand, one primary action, one footer band in the rail

The rail was reworked: header = braid mark + app name (home) + collapse toggle;
a full-width **New topic** button (opens the topics gallery with the create form
ready); the four destinations; **Your topics** and **Chats** with one shared
section-header style; and a single footer band holding the account menu and the
notification bell (the bell gained an `iconOnly` variant whose panel opens
inward). The duplicate brand lockup at the foot of the rail is gone, and the
chat rows lost their workspace-initial circle, which was noise beside the title.

Two defects were fixed on the way: the accessibility pass had dropped the
`<aside>`'s width/border/background classes when it added `aria-label` (the rail
worked by content width and looked right only because 248 px was close to what
the content measured), and the rail column's wrapper had no `h-full`, so adding
the New topic button pushed the footer 42 px below the viewport.

**Why:** the rail is the most-seen surface in the app; a second wordmark, a
decorative initial per chat and two bordered footer rows were three kinds of
chrome for no function. A visible primary action is the difference between "the
rail is a map" and "the rail is a place to start".

**Consequences:** Home's hero **New topic** and the rail's share an accessible
name; the five browser specs that clicked it now scope to `<main>`. Collapsed,
the rail shows the mark-only header, the plus button, icons, the avatar and the
bell.

### 61. The rail is quiet: outline action, hover-only menus, one topic menu

Follow-up to §60 after a second pass over the rail and the topic header.

- The rail's **New topic** button became an outlined secondary button. As an
  accent fill it sat on screen beside the page's own accent **+ New topic**
  (Home, Topics, Notes) — two indigo buttons with the same name. The page's
  contextual primary action now owns the accent; on Home the header's
  **New topic** is outlined too, so **Study now** is the single accent there.
- Topic rows revealed their `⋯` permanently, one dot per row (ten dots in the
  demo). They now follow the chat rows' rule: visible on hover, focus or while
  the menu is open.
- The `+` in the **Your topics** header opened the topics gallery — the same
  destination as the **Topics** nav item right above it, next to a **New topic**
  button. It was removed; the nav owns browsing, the button owns creating.
- The topic page header carried four buttons (Members, Share, Export, Delete)
  next to Search. They are now the same `TopicActionsMenu` the rail uses
  (Rename…, Members & sharing, Share link…, Export as archive, Delete topic…),
  with the trigger kept visible (`alwaysVisible`) because a header menu must not
  hide until hover. `Share link…` was added to the menu as an optional entry.

**Why:** chrome that repeats itself makes the one action that matters harder to
find, and a destructive button belongs in a menu with the other topic actions,
not beside the title. One interaction rule per row (reveal on hover/focus) is
easier to learn than two.

**Consequences:** `TopicList` lost its `onBrowse` prop; the topic page lost its
`handleExport`/`handleDelete` copies (the menu owns both). The collaboration
spec opens the header menu to assert Members & sharing / Share link… appear only
when the feature is on, and scopes the rail trigger to `<aside>` because two
`⋯` buttons now share the `Actions for <topic>` name.

### 62. Menus at the pointer, dialogs in the app, a bell that fits, a rail that resizes

A pass over the chrome after the rail rework. Five defects, one feature, one
search addition.

- **Context menus.** A right-click opened the menu beside the `…` button, not
  at the pointer. `PopoverMenu` gained an optional `anchor`, and all four
  right-click sites (rail topics, rail chats, history, gallery cards) pass the
  event coordinates. The panel got its `id` (the trigger's `aria-controls`
  pointed at nothing), arrow/Home/End navigation, Tab-to-close, and closes when
  a trigger-anchored menu's trigger scrolls away. Pointer-anchored menus stay
  put — they do not belong to a scrolling element.
- **Delete confirmations.** `TopicActionsMenu` and `ConversationActionsMenu`
  called `window.confirm`. They now render `ConfirmDialog` (focus on Cancel,
  destructive button second) built on a shared `Dialog` that portals into
  `<main>`, traps Tab and restores focus to the trigger. The two duplicated
  rename dialogs collapsed into `RenameDialog` on the same shell.
- **The bell.** Its panel was absolutely positioned inside the rail: expanded
  it started 130 px off-screen to the left, and in the collapsed rail it opened
  above the viewport (y = −90). It is portalled and fixed, anchored above the
  bell and clamped to the viewport, with focus moved into the panel, Escape
  returning to the bell and scroll/resize closing it. Separately, the collapsed
  rail's footer floated under the nav because the lists (the `flex-1` box) are
  unmounted — `mt-auto` pins it to the bottom.
- **Failure notifications leaked server paths.** The worker stored
  `sanitizeForLog(err.message)` as the notification body, so the bell showed
  `ENOENT … open '/tmp/nexus-dev-uploads/…'`. `describeFailure` turns it into a
  sentence naming the source and the action ("… is no longer on the server.
  Upload it again…"), stripping absolute paths. The webhook and document error
  column keep the technical message.
- **Notification links flattened to Learn.** `openHref` only parsed
  `/topics/:id`; a comment notification's `/topics/:id/practice/notes` landed on
  Learn. The shell now parses the whole path (`onOpenPath` → `parsePath`), so
  the tab survives.
- **Rail width.** 248 px truncated most conversation titles. The rail is now
  resizable by dragging its edge (208–380 px, keyboard on the separator,
  double-click/Home to reset), persisted in `nexus.sidebarWidth`, clamped to
  280 px in the phone drawer.
- **Search everywhere.** `search.global` matches source passages and notes
  across every readable workspace (same owned-or-member predicate, ILIKE for
  the same mixed-language reason as topic search). The palette shows **In
  sources** and **In notes**; choosing a source stores a peek/clear intent (and
  fires an event for an already-mounted topic) so the topic opens with its
  reading pane on that document.

**Why:** the chrome had five small lies — a menu that did not appear where you
clicked, a confirmation that was the browser's, a panel that opened off-screen,
a raw filesystem path in a notification, and a link that lost its tab. None
were caught by axe or by the happy paths; all were visible on first real use.

**Consequences:** new backend module `modules/search` (+ `snippet.ts` shared
with topic search), contract `search.ts`, smoke check for cross-topic search
(290 PASS). `PopoverMenu`'s scroll handler ignores focus-induced scrolls by
comparing the trigger rect. E2E specs for topic/conversation deletion click the
in-app confirm button instead of accepting a native dialog.

### 63. Accessibility coverage reaches the calendar and the wide viewport

The a11y spec covered the shell, a topic, the phone and the overlays, but not
the calendar or a wide screen. Adding `/notes` and `/calendar` to the shell
pass (both themes) and a 1920 × 1080 pass over the pages and a topic surfaced
three calendar defects the 1280 px pass never saw:

- Day cells carried `aria-label="2026-12-01: 0 due, 0 reviewed"` while showing
  the day number and counts — label-in-name failures on every cell. The label
  now names the date in the locale and repeats each visible figure and word.
- Out-of-month cells dimmed the whole cell with `opacity-40`, dropping the day
  number to 2.06:1. The dim is now a solid `text-zinc-500` on the number alone;
  the cell's content stays legible.
- The "studied" word was `emerald-400/60` (3.72:1 on its heat tint); it is
  solid `emerald-300` now.

**Why:** "zero violations" is only true for the surfaces the spec visits; an
untested page is an untested claim. The calendar is a surface people open
daily and its cells are the densest small-text grid in the app.

**Consequences:** the spec has six tests (both themes, palette, topic +
practice, evidence/source, phone, wide). Layouts beyond the default 1280 px
are now part of the bar.

### 64. `?` opens the shortcut list; the palette gains the actions it already knew

The shortcuts table already drove the handler and the Settings card, but the
list was only reachable by navigating to Settings. `?` now opens the same list
in a dialog from any page (ignored inside inputs, textareas, selects and
contenteditable), and the palette's Do group gained **New topic** (gallery with
the create form ready — it previously navigated without opening the form),
**Study now** and **Keyboard shortcuts**. The palette's `new-topic` handler was
already in `App` but nothing in the palette produced that action.

**Why:** a shortcut nobody can discover is a shortcut nobody uses; the table
exists precisely so help cannot rot. And a palette action that is handled but
unreachable is dead code waiting to drift.

**Consequences:** `ShortcutActions` gained `openShortcuts`; `Dialog` takes an
optional width so the list can be `max-w-md`. The a11y spec checks the dialog
too (seven tests now), and a browser test asserts `?` opens the list and the
palette's New topic lands on the gallery with the form open.

### 65. Hover cards yield to the click; conversations export as Markdown

Three small UI defects and one feature:

- The rail's hover preview stayed open after the row was clicked — the pointer
  never left the row, so the card covered the page that had just opened.
  `HoverPreview` now closes on click and on right-click (the row menu).
- Settings' section chips hid their scrollbar and cut the last chip off at
  tablet widths. They wrap from `sm` up and keep the single scrolling row on
  phones.
- The notes list took a fixed 288 px at every width; below `lg` it is 240 px so
  the editor is not squeezed beside the rail.
- **Export as Markdown** in the conversation menu: `conversationMarkdown`
  renders `# title`, a topic/date line, `## You` / `## Nexus` turns and the
  cited sources under each answer, skipping error turns. The file name comes
  from the title (`conversationFileName`).

**Why:** the preview card is a hover affordance and must never outlive the
hover; the export is the transcript people already see, in a form they can keep.

**Consequences:** no backend change — the export reads `chat.messages` through
the tRPC client and builds a Blob. Unit tests cover the Markdown shape and the
filename; the conversation-menu browser test asserts the download's name and
content.

### 66. A deck's cards can be read, edited, suspended and deleted

`study.cards.update` (front, back, suspended) and `study.cards.delete` already
existed, but nothing in the UI called them: a card the generator worded badly
could only be removed by deleting the whole deck. The Decks tab now opens a
deck's card browser — `study.cards.list` (new, reader access via the deck's
workspace) returns every card in the deck, not only the due ones, with the
caller's own schedule state. Each row has Edit (inline front/back form),
Suspend/Unsuspend and Delete.

Deck and quiz deletion also stopped calling `window.confirm`; both use the
shared `ConfirmDialog`, naming the deck and its card count or the quiz and its
attempts.

**Why:** suspending is the editorial half of spaced repetition (the README
already promised it applied to the whole topic) and there was no way to do it;
a generator's card is a draft, not scripture.

**Consequences:** `normaliseState` is exported from the review service so the
list and the due query map state the same way. Smoke checks that `cards.list`
returns all three generated cards including the one just reviewed (no longer
due). New browser spec `deck-cards.spec.ts` edits, suspends and deletes a card.

### 67. The practice loop is keyboard-complete, and a mixed session yields to a tab

- The Practice tab row had `role="tablist"` and `role="tab"` but no arrow-key
  navigation, no roving tabindex and no `tabpanel`: only the Tab key could
  reach each button. It now follows the WAI-ARIA tab pattern (←/→, Home/End,
  `aria-controls`, a labelled `tabpanel`), and the Settings chip row got the
  same keyboard model with `aria-controls` pointing at each `settings-<id>`
  section.
- Clicking a Practice tab while a mixed session was running only changed the
  unused `tab` state, leaving the session on screen — the tab row looked dead.
  Choosing a tab now leaves the mixed session (and clears the deck review).
- `MixedSession` had no keyboard shortcuts while `ReviewSession` had them:
  Space reveals a card, 1–4 grade it, 1–N answer a question, Enter/Space
  continues after the verdict. Both deny re-entry while a mutation is pending
  (a double press could previously submit the same rating twice).
- `ReviewSession` gained the **End session** button that `MixedSession` already
  had, so you can leave a review before the queue empties.

**Why:** the reading side was fully keyboard-driven but the practice side — the
part people use daily — was not, and two sessions of the same loop behaved
differently.

**Consequences:** new browser spec `study-keyboard.spec.ts` (arrow to Review,
Space reveal, `3` grade, session complete). A11y spec still zero violations.

### 68. The quiz runner says what is blank, asks before discarding, and labels its inputs

- The runner showed a bare Submit button regardless of progress. It now shows
  `N of M answered` (and `· K still blank`), and the button reads
  `Submit quiz (K blank)` until every question has an answer — a skipped
  multiple-choice is graded wrong, so submitting half a quiz should be a
  visible choice rather than an accident.
- **Cancel** after answering anything confirms (`Discard quiz attempt`) before
  dropping the attempt; with no answers it exits immediately as before.
- A short-answer textarea had only a placeholder, and choice radios were not
  grouped with their prompt. The prompt now has an id: short inputs use
  `aria-labelledby`, and radios sit in a `fieldset` with the same label. (A
  hidden `legend` would be the textbook form, but it duplicates the prompt text
  in the DOM and broke every locator that looks the prompt up by text, so the
  fieldset is named by `aria-labelledby` alone.)

**Why:** the quiz is the one place in the app that silently grades blank as
wrong; and the runner was the last form without question-level labels.

**Consequences:** the a11y spec grew an eighth test (quiz runner, zero
violations); `quiz-retry.spec.ts` asserts the answered count and the discard
dialog; Playwright 73 passed.

### 69. Follow-up suggestions under the newest answer

After an answer finishes, the chat asks the chat model for up to three short
follow-up questions grounded in that question and answer
(`chat.followUps`, `follow-ups.service.ts`) and shows them under the bubble as
"Follow up". Clicking one prefills the composer and focuses it — it does not
send, so the learner edits first.

- **On demand, not stored.** The request is keyed to
  `conversationId:messageId`; a new turn, a retry, a model switch or another
  conversation gets a fresh request. Nothing enters the transcript or the
  database, so suggestions can never go stale or leak between answers.
- **Honest failure.** The parser accepts JSON (`follow_ups` / `followUps` /
  `items`), tolerates code fences or prose around it, and falls back to
  bullet/numbered lines only when there is more than one. When the provider is
  unconfigured, returns junk, or the setting is off, the list simply does not
  render.
- **Setting:** `chat.followUps` (boolean, default `true`, `CHAT_FOLLOW_UPS`),
  in Tutor & prompts. Registered in the sections test (settings count 59).
- **Layout:** rendered after the message list, with a scroll-to-bottom effect
  when the list arrives while the reader is pinned to the bottom — otherwise
  the new list would load half-hidden behind the composer.
- Also fixed while looking at the sources rail: an image document whose file is
  gone no longer shows a broken-image glyph; `DocumentThumb` falls back to the
  file icon on error.

**Why:** a good answer usually raises the next question; offering three concrete
ones turns reading into practising without pretending to know what the learner
wants.

**Consequences:** mock stub branch returns a deterministic list so smoke checks
`chat.followUps` (292 PASS); `follow-ups.spec.ts` asks a question, expects three
suggestions and a prefilled composer; the a11y evidence flow now includes the
section (zero violations).

### 70. The palette previews the highlighted result and filters by kind

The ⌘K palette was a single list. It is now a two-pane dialog: results on the
left, a live preview of the highlighted item on the right, a filter row
(`Everything`, `Pages & actions`, `Topics`, `Chats`, `Messages`, `Sources`,
`Notes`) and a footer with the key hints.

- `PaletteItem.preview` carries what the pane shows, built where the item is
  built: topics attach their kind, source count, role and description;
  conversations their topic and tags and (fetched on demand, only while
  highlighted) the **latest answer**; sources their document title, page and
  snippet; notes their topic and body; pages and actions their route/hint.
- Filtering is a pure `matchesFilter(item, filter)` helper in
  `global-palette.ts`, unit-tested; the active row resets when the filter or
  query changes, the index clamps when a narrower list is shorter, and clicking
  a filter returns focus to the search field so typing continues.
- Grouping and roles are unchanged (role=listbox of groups/options, group
  headings aria-hidden); the preview is `role="region" aria-label="Preview"`,
  hidden below `sm` where the list gets the full width.

**Why:** search is the fastest path through a workspace of topics, chats,
sources and notes; showing the passage, last answer or description before you
commit turns "where is it?" into "is this the one?".

**Consequences:** the palette tests use options/groups as before; a new browser
test opens the palette, checks the preview text for a created topic, narrows to
Notes (empty status) then Topics, and asserts focus returns to the input. The
a11y palette check now includes the preview pane (zero violations).

### 71. Tutor memory: a personal list the prompt carries

Settings → **Personalization** (a new card-only section, scope "this account")
holds a short list of facts the learner wants remembered: exam dates, level,
preferred explanation style — up to 50 (`MAX_MEMORIES`), 3–500 characters each.
`memory.list` / `memory.create` / `memory.delete` are personal procedures that
scope every row to the caller.

- **Prompt block, not a store of someone else's facts.** `AnswerRequest` gained
  an optional `userId`; `streamAnswer` appends `buildMemoryBlock` (newest 20
  memories, 2,000-character budget, one bullet each, under an instruction line
  to use them when relevant and not recite them) to the effective system
  prompt. The chat stream, `compareAnswers`, the API service and the
  OpenAI-compatible route pass the caller's id, so memory follows the account
  across topics and endpoints and can never include a co-member's rows.
- **Migration 0042** adds `memories` (id, user_id cascade, content, created_at,
  index on user_id).
- **Pure formatter, unit-tested**: `buildMemoryBlock` covers the empty case, the
  20-entry cap and the character budget. Smoke round-trips create → list →
  delete; `settings-memory.spec.ts` adds a memory, reloads (server-side, not
  local state), forgets with the shared ConfirmDialog and checks the empty
  state. axe on the section is clean.
- **No automatic extraction.** Nothing pulls facts out of chats: every memory
  is one the learner typed, so the list is predictable and auditable — the
  opposite of a surprise "it remembered something I didn't say" box.

**Why:** a learning harness should know the learner's goal without repeating it
in every topic, and Open WebUI-style personalization showed how small the
surface can be: one textarea, a list, a delete.

**Consequences:** new contract `memory.ts`, backend module
`modules/memory`, router registered in `trpc.ts`. Section `personalization`
joins the Learning group with scope `account` (new SettingScope value, "this
account" badge). Settings count stays 59 (the card is not a setting row).

### 72. The tab names what is open; answer alerts are opt-in per device

- **Document titles.** `platform/document-title.ts` keeps keyed, prioritised
  claims: the shell claims a route title at priority 0 (`Topics · Nexus`), a
  topic its name at 1, an open conversation its title at 2. Closing a claim
  re-applies the next-highest one, so leaving a conversation lands on the
  topic's title rather than the bare app name. App name changes re-apply the
  current claim.
- **Answer alerts** (`platform/answer-alerts.ts`) are per-device prefs stored
  in `nexus.answerAlerts`, both off by default. When an answer finishes the
  chat stream calls `playAnswerChime()` (a synthesised two-note sine envelope
  through Web Audio, no asset to ship) and `notifyAnswerReady(...)`, which only
  posts a `Notification` while `document.hidden` and permission is granted;
  clicking it focuses the window. Every failure is swallowed — an alert must
  never break a chat.
- **Settings → Appearance → Answer alerts** renders the two switches with an
  honest permission line (granted / default / denied / unsupported), requests
  permission only when the browser switch is turned on, and offers **Play
  preview**.

**Why:** a tab strip of many tabs is only navigable when each title says what
it is; and a long answer finishes after you switched away, which is exactly
when a quiet chime or a notification is welcome — if you asked for it.

**Consequences:** no migration, no new server setting (device prefs only).
Unit tests cover title priority/fallback and the prefs guards; the new browser
spec asserts route/topic titles and that both switches persist across a reload.

### 73. Open conversations as tabs above the chat

A tab strip sits above the chat header showing the conversations open in this
topic (most recently opened on the right, capped at 8), plus a `+` that starts a
new chat. The History column keeps listing everything; tabs are the handful in
active rotation.

- **Tab state is per topic, per device.** `features/chat/chat-tabs.ts` keeps a
  list of conversation ids in `nexus.chatTabs.<topicId>` with pure helpers
  (`parseChatTabs`, `addChatTab`, `closeChatTab`) unit-tested for dedupe, the
  eight-tab cap and junk input. Opening a conversation (History, the narrow
  picker, sending a first message) adds its id during render; deleting the
  conversation removes its tab (both the active and archived menus).
- **Closing is not deleting.** × removes the id from the strip; if it was the
  active tab the previous tab becomes active, or the pane returns to a new
  chat. Nothing is sent to the server.
- **Switching is disabled mid-stream**, the same rule History already enforced:
  a live answer belongs to the conversation it was asked in.
- **Accessibility:** the strip is a `nav aria-label="Open chats"` of buttons with
  `aria-current="page"` on the active tab; the close button is labelled
  `Close tab: <title>` with the `×` aria-hidden so label-in-name holds.

**Why:** moving between two conversations in a topic meant a trip through the
History column each time; tabs make that a click and show at a glance what is
open, which is how the app the user liked behaves.

**Consequences:** no backend change. New browser spec `chat-tabs.spec.ts` asks
two questions, switches tabs, closes one and asserts the remaining tab survives
a reload. History rows still pass existing specs (the strip lives in the chat
column, not the History aside).

## Alternatives considered

- **A single "Test connection" that checks everything.** Rejected: it cannot say
  which role failed, and one failing role makes a working setup look broken.
- **Numbering citations per answer (what we had).** Rejected: it silently changes
  what a citation means between turns.
- **A modal evidence view.** Rejected for wide screens: it hides the answer the
  evidence is supposed to support.
- **Persisting drafts server-side.** Rejected: drafts are ephemeral, and
  server-side drafts raise retention questions the feature does not need.
- **Slash commands that execute actions.** Rejected: a command that changes state
  without showing the instruction removes the learner's ability to edit it.
- **Edit in place (rewrite the same conversation).** Rejected: it destroys the
  answer the learner is comparing against.
- **A full branch tree on messages.** Rejected for now: it needs a parent pointer
  and a "current leaf" per conversation, and a fork already gives the useful
  half (keep both, compare side by side) with no schema change.
- **Blocking the composer during streaming.** Rejected: it turns a moment of
  thinking into a wait.
- **A branch tree on messages.** Rejected again for answer versions: the useful
  part is comparing answers to the _same_ question, which a version list covers
  with one nullable column instead of a parent pointer and a current-leaf model.
- **Soft-delete with a trash bin.** Rejected in favour of archive: trash implies
  a retention clock, and the point here is keeping a thread you still want.
- **Auto-scoping a newly attached source.** Rejected: the document is still
  indexing, so the first question would be answered from nothing and look like a
  retrieval failure rather than a timing one.
- **Workspace-shared prompt libraries.** Rejected for now: a shared library needs
  roles, attribution and an edit story, and the personal library is the useful
  half. Filed as a follow-up rather than half-built.
- **Storing variables next to the body.** Rejected: two sources of truth for one
  fact, and the first edit desynchronises them.
- **A separate search screen.** Rejected: the palette already answers "where is
  it?", and a second surface would duplicate the ranking and the access rules.
- **Searching titles only.** Rejected: the question is almost always answered by
  a phrase in the body, and titles are generated from the first question.
- **A separate onboarding route.** Rejected: setup is a five-minute, once-per-
  instance task; a modal over Home keeps the URL space for the product itself.
- **Saving first, then testing.** Rejected as the only path: probing the draft
  catches a wrong URL while the field is still on screen. Saving still happens
  before the final verification, because the probe reads the saved config.
- **Storing the session token for display.** Rejected outright: a token in the
  DOM is a token in a screenshot, a log and a support ticket.
- **A write per request for exact "last used".** Rejected: an hourly touch is
  accurate enough for a session list and costs nothing at rest.
- **Truncating a too-large document to the cutoff.** Rejected: a partial document
  answers confidently from text the learner did not choose, which is worse than
  falling back to retrieval.
- **Serving every original inline.** Rejected: HTML on the app's own origin is
  stored XSS, and a DOCX/EPUB/zip has nothing to render.
- **An embedded PDF viewer component.** Rejected for now: the browser's own
  viewer behind an authenticated route is smaller, works on mobile and cannot
  drift from the file the answer used.
- **Chunk-level relevance judgements.** Rejected: chunks are an implementation
  detail that chunker changes rewrite, so chunk-level recall would punish the
  change the metric is meant to evaluate.
- **An LLM-judge faithfulness score in the same run.** Rejected for now: it needs
  a judge model and a rubric, and a number whose reliability is unproven is worse
  than a number that measures one thing well.
- **Attributing usage to the workspace owner.** Rejected: wrong as soon as a topic
  has more than one member, and silently so.
- **Hiding unattributed history.** Rejected: a visible gap is a fact; a guess is
  a lie with a number attached.
- **Copying collection documents into each topic.** Rejected: duplicated bytes,
  chunks and embeddings, and edits would drift between copies.
- **A separate collection store beside workspaces.** Rejected: it would duplicate
  membership, roles, uploads and quotas just to avoid one boolean.
- **A tag registry with rename/colour management.** Rejected for now: it is a
  schema and three screens for a personal recall aid; a value array has no
  lifecycle to maintain.
- **A playground inside Settings.** Rejected: it is a working surface with an
  output you keep, not a configuration form, and it deserves a URL.
- **Making the playground persist conversations.** Rejected: it would become a
  second chat; the prompt library is the only durable output it needs.
- **An ungrounded OpenAI passthrough.** Rejected: a proxy adds nothing a client
  cannot do itself; the value here is the topic's sources and citations.
- **Guessing a default topic.** Rejected: answering from the wrong corpus is worse
  than a 400 that says how to name one.
- **A websocket notification channel.** Rejected: a poll a minute is invisible at
  this volume and costs a fraction of the machinery.
- **Failing a comment because the notification insert failed.** Rejected: the
  comment is the user's action; the bell is a courtesy.
- **Merging compared answers (MoA-style) automatically.** Rejected for now: an
  automatically merged answer hides which model said what, and the playground's
  job is to show the difference.
- **Comparison inside chat.** Rejected: four answer bubbles per turn is a layout
  and cost decision that chat has not earned yet; the playground is the honest
  place to start.
- **Preview cards with actions (open, delete, tag).** Rejected: a hover card is
  read, not operated; adding buttons turns a glance into a target you can miss.
- **An expression index on `to_tsvector('simple', content)`.** Rejected in favour
  of a generated column: the column can be selected and ranked directly, and it is
  the same shape the chunk index already uses.
- **Keeping the exact scan and documenting the cost.** Rejected: "works at personal
  scale" stops being true the moment someone imports a year of notes.
- **Storing API answers as conversations to reuse usage accounting.** Rejected:
  machine traffic in a learner's history is worse than a second small table.
- **Counting API calls as `answers`.** Rejected: it would inflate the tutor's
  numbers and make the two kinds of spend indistinguishable.
- **Soft-deleting accounts (a `deleted_at` flag) instead of real deletion.**
  Rejected for now: it keeps personal data forever and needs a purge job; disabling
  already covers "stop this account" reversibly.
- **Letting an owner disable themselves.** Rejected: it is a one-click way to brick
  an instance.
- **Replacing the JSON block with the widget.** Rejected: the transcript is the
  record; the widget annotates it.
- **Persisting quiz answers as study attempts.** Rejected: a quiz you answered once
  in passing is not a spaced review, and silently feeding it to FSRS would make
  the schedule lie.
- **Gating collaboration per user rather than per instance.** Rejected: an instance
  either publishes capability URLs or it does not; per-user switches would let one
  member widen the surface for everyone.
- **Only offering actions inside the topic page.** Rejected: deleting or renaming a
  topic then required opening it first, and the topics list is where you already
  are when you decide a topic is wrong.
- **Sending digests from the request path or a cron in the API process.** Rejected:
  the API restarts with deploys, and a digest must not depend on traffic.
- **Advancing the clock on an attempted send.** Rejected: a broken SMTP server
  would silently eat a day's digest every day.
- **Storing every compared answer as a message.** Rejected: one question would
  produce four assistant turns, and the transcript would stop answering "what did
  we conclude".
- **A tag registry table with ids.** Rejected: it exists only to be joined, and
  every rename becomes a migration of two tables. A value that is rewritten is
  simpler and cannot go stale.
- **Letting a reader rename tags on a shared conversation.** Rejected: labels are
  the reader's, and a bulk rename is not a place to discover that.
- **Executing model-authored code in the browser or a container.** Rejected for
  now: it is a sandbox project (isolation, limits, output capture, egress), and a
  partial sandbox is a security bug pretending to be a feature.
- **A prompt-level "only use these sources" instruction instead of a filter.**
  Rejected: the model can ignore it, and the other documents would still be sent
  as context.
- **Document results in the palette.** Rejected for now: there is no document
  route, so a result could not open anything. Filed in #177 with a source
  preview.

## Verification

- Unit: `providers.ts`/`probe` rules, `citations.ts` numbering, `connections.ts`
  status precedence, `commands.ts` matching and insertion, `view-state.ts`
  persistence and corruption handling.
- Playwright: composer palette (keyboard + filtering), citation → drawer →
  "Ask about this passage", settings connections per-role probe, `⌘K` palette
  navigation, and a two-document scope test that asserts the stored answer's
  sources come only from the named document.
- Smoke: combined connection check against the stub, plus the existing retrieval
  and ingestion suite (225 checks).
- Visual QA: desktop drawer, mobile sheet, palette, connections panel (dark), plus
  the light-theme settings capture from the harness.
