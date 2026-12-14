# 0019 — Editing a question rewrites it in place

- **Status:** Accepted (supersedes decision 8 of ADR 0015)
- **Date:** 2026-12-09
- **Phase:** post-`v0.4.21`
- **Issues:** #184

## Context

Editing an already-asked question used to **fork**: copy every message before the
edited turn into a new conversation, title it `… (edited)`, and send the edited
question there. The original was never touched.

The reasoning was "the answer you already got is worth keeping". In practice the
edit looked like starting over somewhere else: the conversation you were reading
disappeared from view, the chat list collected `… (edited)` twins, and the person
who only wanted to fix a typo had to find their way back. A correction is not a
branch; the branch was the wrong noun for what people do.

## Decision

Editing is a correction **in place**:

1. `chat.editMessage({messageId, content})` rewrites the question and deletes every
   message **after** it in the conversation's read order, because those turns
   answered wording that no longer exists.
2. The client then re-asks the edited question through the normal streaming path
   with `regenerate: true`, so the answer arrives in the same conversation and the
   removed answer is not silently resurrected.
3. The edit box states the cost before saving: _"Saving re-asks this question here
   and removes N later messages."_
4. `chat.fork` is removed.

## Why in place, and why it is still honest

- The edited question stays exactly where it was, so the surrounding turns keep
  their context and their citation numbers.
- Removing later turns is stated up front, not discovered afterwards. Silently
  keeping stale answers to a question that no longer exists would be the dishonest
  option.
- Answer versions still work: `regenerate` appends the previous text to
  `answer_history`, so "why?" after a regenerate can still compare.

## Consequences

- One conversation per line of questioning, no `(edited)` twins, no orphaned
  originals to delete later.
- Editing an earlier question discards what came after it. That is why the cost is
  written in the dialog; the alternative (branching) is a different product.
- `regenerateTargetId` now means _the assistant row immediately after this
  question_, not _the last assistant row in the conversation_. The old definition
  replaced an earlier turn's answer once a question had been edited.
- Deleting "everything after" cannot use a timestamp boundary: Postgres keeps
  microseconds in `timestamptz` and a JS `Date` keeps milliseconds, so
  `created_at > boundary` matched the edited row itself and removed it. The delete
  reads the conversation in order and deletes by id.

## Alternatives considered

- **Keep the fork, add a "merge back" action.** Rejected: two conversations to
  manage for one correction, and the merge would have to choose an answer anyway.
- **Edit in place and leave the stale answer.** Rejected: the answer would sit
  under a question it never answered.
- **Edit in place but keep later turns.** Rejected: they are answers to the old
  wording; keeping them makes the transcript contradict itself.
- **A branch tree with a visible switcher.** Rejected for now: it is a real feature
  with its own schema, and nobody has asked for branches — they asked for the
  correction to stay put.
