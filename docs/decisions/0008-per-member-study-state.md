# 0008 — Per-member study state: `card_states` beside shared cards

- **Status:** Accepted
- **Date:** 2026-11-21
- **Phase:** 11a (collaboration, `v0.4.15`)
- **Issues:** #104

## Context

Until now a flashcard row carried both the content (front, back, source, suspension) and the FSRS scheduling state (due date, stability, difficulty, reps, lapses, learning steps, last review). That was correct while a topic had exactly one user. Phase 10 made a topic shareable, and the same rows are now visible to every member: one reader's review moved everybody's due dates, one member's "suspend" hid the card for the whole workspace, and the dashboard's "due now" counted somebody else's work.

`card_reviews` had the same problem: the review history was not attributed, so retention, streak and the CEFR reading estimate mixed every member's answers.

## Decisions

### 1. Split content from scheduling: `card_states(user_id, card_id)`

`flashcards` keeps the shared material (deck, front/back, kind, source chunk/message, `suspended`, `created_at`). A new `card_states` table holds the FSRS columns with primary key `(user_id, card_id)`. A missing row means "new card, due now" — read paths never materialise rows, so browsing a shared deck does not write a row per member.

**Why:** the shared thing is the card, the personal thing is the schedule. A separate table keeps the two-lifecycle model explicit (content edited by editors, schedule written by the learner) and makes "delete the card" and "delete the member" both cascade correctly.

**Consequences:**

- `suspended` stays on `flashcards`: it is an editorial decision ("this card is wrong"), not a personal preference, and it is why the field is documented as shared.
- Every scheduling read joins `card_states` with the caller's id. `due` treats a NULL row as due now (`due_at IS NULL OR due_at <= now()`), and the `remaining` counter after a review counts only the caller's due cards.
- `GET /api/v1/reviews/due` and `POST /api/v1/reviews` keep their shape; only the semantics narrow to the key's owner.

### 2. Reviews are attributed to a member

`card_reviews.user_id` is `NOT NULL` and indexed with `reviewed_at`. Progress, streaks, retention and the CEFR reading aggregate filter by that column; quiz attempts, dictation events and pronunciation attempts already carried `user_id` and are now filtered too, so an estimated language level is personal.

**Why:** a share of "80 % retention" that includes a co-member's answers is noise, and the existing progress-event table already modelled the personal case. Without the column, per-member state could not be reconstructed from history.

**Consequences:** the review history is per member and cannot be aggregated per card without a join. Deleting an account deletes its reviews and states (cascade) but leaves the cards and the topic's decks intact.

### 3. Migration moves the old state to the topic creator

Migration 0022 creates `card_states`, copies every existing card's scheduling to the **workspace creator** (the only member whose reviews produced that state under the old model), backfills `card_reviews.user_id` from the card's workspace creator, then drops the FSRS columns from `flashcards`.

**Why:** discarding existing FSRS history would reset everyone's due dates; attributing it to the creator is the only defensible reading of "whose schedule was this?". The statement order matters — the copy must run before the columns are dropped, and the `NOT NULL` constraint after the backfill.

**Consequences:** on an instance that already had several members, a co-member's review history is attributed to the creator. That is recorded here rather than guessed per row; the alternative (dropping the history) is worse. Instances upgrading with a single member are unaffected.

## Alternatives considered

- **Keep shared scheduling with a personal "hide until due" view.** Rejected: it keeps the correctness bug (one member's rating changes another's due date) and only hides it.
- **A JSON column of per-member state on `flashcards`.** Rejected: unindexable for "what is due for this user", and it makes concurrent reviews a write conflict on the card row.
- **Duplicating cards per member.** Rejected: content drift (edits and new cards would need fan-out), and it multiplies storage.
- **Resetting all schedules in the migration.** Rejected: loses FSRS history that the owner actually earned.

## Verification

- Unit: `toCardDTO` projects the caller's state, treats a missing row as a new card due now, and keeps suspension shared (`review.service.test.ts`).
- Smoke (real Postgres): two accounts share a deck; the owner's `good` review removes the card from the owner's due list only, the co-member still sees it as new (`reps = 0`), after both review it the card holds exactly two `card_states` rows and two `card_reviews` rows, and the old `POST /api/v1/reviews` path keeps working for the key's owner.
- Migration verified against the live database (0022 applied cleanly, columns dropped, backfill idempotent via `ON CONFLICT DO NOTHING`).
