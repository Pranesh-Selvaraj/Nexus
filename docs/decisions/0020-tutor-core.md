# 0020 — Tutor core: an evidence ledger, a deterministic next-move plan, and prepare-and-suggest

- **Status:** Accepted
- **Date:** 2026-12-22
- **Phase:** 15a (Milestone 1 — Tutor core)
- **Issues:** #230 (phase 15a), under Milestone 1 umbrella #232

## Context

Home already answered "what is waiting?" by counting due cards and weak-spot questions and naming the topic with the most work. That is a useful summary, but it is not a tutor: the learner still decides what to do first, how long to spend, whether the mix is right and what to change afterwards. Progress data lived in the modules that produced it (FSRS state, quiz attempts, CEFR estimates), so no part of Nexus held a learner model it could reason over.

The mission now calls for Nexus to take the lead: understand the goal, choose the next best activity, explain why, run it, record what happened and adapt. That requires decisions about what evidence is authoritative, where judgment lives, how much autonomy the tutor gets by default, and what a "session" promises.

## Decisions

### 1. An append-only evidence ledger, with owning tables still authoritative for their own facts

`learning_evidence` records what happened — one `card_review`, `quiz_attempt`, `weak_check` or `session_feedback` per event, scoped to one member and one topic. Evidence writes from study actions are best-effort so a ledger failure never fails the review or quiz the learner just completed.

Due cards and weak-spot questions are still read live from `card_states` / `card_reviews` and `quiz_attempts`, the tables that own them. The ledger does not duplicate or replace those read models. This is why topics created before the ledger get a real plan immediately: they are not cold-started by an empty history.

Per-member state extends to goals and pacing:

- `learner_profiles.session_minutes` is one pacing preference for the learner, chosen from 5, 10, 15, 25 or 40.
- `topic_goals` is keyed by `(workspace_id, user_id)`: a goal belongs to one member in a shared topic, never to the topic's owner. A reader can set and clear their own goal without edit rights on shared content.
- `tutor_snoozes` is keyed the same way and expires by time.

### 2. The planner is deterministic and explains its score; the LLM does not choose the order

`modules/tutor/planner.ts` is pure and unit-tested. It fits available work into the time budget (weak-spot questions first up to 40% of the session or five, then due cards at 30 seconds each, filling spare time with more weak-spot questions when few cards are due) and ranks topics with integer weights:

- each planned weak-spot question: 20
- each planned due card: 2
- each card rated Again in the last 7 days (capped at three signals): 3
- a personal goal for the topic: 5

A goal adds priority but never creates work. Ties break by item count, name and id, so the same state produces the same plan. `score` is the sum of the factors returned to the client; **Why this?** displays those factors and their points. A language model may phrase a lesson or explain a concept later, but it cannot hide why a topic was chosen.

The most recent session feedback within 14 days adjusts the next session's load — `too_hard` uses 75% of the chosen time, `too_easy` uses 120% — and the reason says so. Weights are not tuned from a single tap; strategy adaptation is a later milestone with evaluation behind it.

### 3. A plan session is a promise about counts

The plan item carries exact `cards` and `questions` counts (bounded by the session budget and the planner's caps). Those counts travel with the study intent from Home to Practice, and the session runner caps its lists at those counts. It cannot silently outgrow what the Start button promised.

Completing the session offers one tap — too hard, just right, too easy, not useful — which is recorded as `session_feedback` evidence. Finishing a session does not auto-start another; Home shows the recalculated plan when the learner returns.

### 4. Default autonomy is prepare-and-suggest

Home prepares the plan before the learner arrives. It does not auto-start a session, show a blocking modal, add sources or speak. **Not now** pauses one topic for two hours and the plan moves to the next topic; **Resume now** clears pauses. When nothing unpaused remains, Home says when suggestions return. The plan's session length selector changes the pacing preference immediately.

This is the default the later proactive scheduler (15c) and full voice control (Milestone 4) must respect. Quiet hours, frequency caps and voice output are not part of 15a.

## Alternatives considered

- **Let the LLM choose the next topic directly.** Rejected: opaque ordering, difficult to test, costs a model call on every Home load and makes "why this?" a narrative rather than the actual reason.
- **Persist a materialised plan and mutate it on every event.** Rejected for 15a: the inputs are cheap to read live, a stored plan can go stale against card state, and the counts are re-derived when Home loads. The intent carries the snapshot that matters.
- **Compute the plan in the Home component.** Rejected: every client, API consumer and future scheduler would reimplement the weights; the planner and its tests belong on the server.
- **Auto-start a session when the learner opens Nexus.** Rejected for now: "prepare" captures almost all the value without surprising someone who opened the app to read a source. Auto-start belongs behind an explicit future autonomy level, not the default.
- **Store "not now" as a hidden flag on the card or topic.** Rejected: pausing is a time-bounded learner decision about a suggestion, not a change to the shared topic's content.

## Consequences

- Home now needs a plan query in addition to the overview; the overview keeps the daily goal, streak, week strip, threads and recent sources.
- A topic with only short-answer weak spots and no due cards does not produce a plan item yet (the mixed runner only checks multiple-choice and true/false questions). Home keeps the direct **Study now** fallback for that case.
- Feedback affects load, not weights. If evidence shows the weights or load multipliers are wrong, 15c/Milestone 5 can change them with evaluation rather than tuning them ad hoc.
- Two-lane grounding, source research and proactive delivery are deliberately outside this record; they will ship with their own decision records in 15b and 15c.

## Verification

- `apps/backend/src/modules/tutor/planner.test.ts` covers fit, caps, feedback load, ranking, tie-breaking, goal-only exclusion and explained factors without a database.
- The smoke suite exercises `tutor.today`, `tutor.setSessionMinutes`, `tutor.goal`, `tutor.setGoal`, `tutor.notNow`, `tutor.resume` and `tutor.feedback`.
- `e2e/tutor-plan.spec.ts` covers the Home plan, session length, Why this?, starting and finishing a tutor session, feedback, returning Home and saving/clearing a topic goal.
- Screenshots at desktop, mobile and light themes were inspected locally during phase 15a visual QA.
