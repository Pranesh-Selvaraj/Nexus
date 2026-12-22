# 0022 — Proactive tutor cadence, quiet hours and action budgets

- **Status:** Accepted
- **Date:** 2026-12-22
- **Phase:** 15c (Milestone 1 — Tutor core)
- **Issues:** #231, under Milestone 1 umbrella #232

## Context

Phases 15a and 15b gave Nexus a deterministic next-move plan and an approval-gated source scout, but both wait for the learner to open the app. The mission calls for timing and proactive presence: recalculate plans on a schedule and surface a quiet suggestion without becoming a notification machine. It also calls for explicit limits on paid work — research proposals and model calls — and local outcome measurement instead of third-party analytics.

The default autonomy from ADR 0020 still governs everything here: prepare and suggest. A proactive prompt may ring the bell and appear as a dismissible Home card, but it must never open a modal, speak, send email/push, or start a session.

## Decisions

### 1. A worker schedule recalculates deterministic plans; no model call is made to prompt

`queue.ts` registers an hourly repeatable `proactive-tutor` job (default cron `10 * * * *`, overridable with `PROACTIVE_CRON`; `PROACTIVE_SCHEDULE=false` disables registration for the e2e stack). The worker calls `runProactiveTutor()`, which walks active accounts and runs `checkProactiveForUser()` for each.

`checkProactiveForUser()` reads the cadence preferences, recent prompt timestamps, and `getToday(userId, now)` — the same deterministic planner the Home page uses. No LLM is called to decide whether to prompt or what to say: the title/body come from the plan item (`formatProactivePrompt`), and the link goes to `/topics/:id/practice`. The prompt is stored as a notification with `kind: "tutor"`; the sidebar bell renders it like any other notification, and Home shows the latest unread tutor notification as a compact, dismissible **Tutor suggestion** card. Clicking the card's **Open** button opens the topic's Practice dashboard without starting a session; **Dismiss** marks the notification read. There is no modal, no auto-start and no email/push/voice path.

### 2. Cadence is per learner and computed in their timezone

`learner_profiles` gains `proactive_enabled` (default true), `proactive_daily_cap` (1–3, default 1), `quiet_start_minute` / `quiet_end_minute` (minutes from midnight, default 22:00–08:00) and `timezone` (IANA, default `UTC`; the Settings card saves the browser's timezone). Equal start/end turns quiet hours off.

`modules/tutor/cadence.ts` is pure and unit-tested:

- quiet hours: wrap-around window (`start > end`) and daytime windows, with a local-clock conversion via `Intl.DateTimeFormat`;
- daily cap: count prompts whose timestamp maps to the same local calendar day as `now`;
- cooldown: at least `PROACTIVE_MIN_GAP_MINUTES` (120) minutes between prompts even when the daily cap allows more;
- snooze: `getToday` already excludes topics paused by **Not now** from the plan; if no unpaused work remains but paused work exists, the skip reason is `snoozed`; otherwise `no_plan`.

The same decision returns explicit skip reasons (`disabled`, `quiet_hours`, `daily_cap`, `cooldown`, `snoozed`, `no_plan`) so the Settings panel can explain a check honestly. `tutor.proactiveCheck` runs this exact function for the caller so the **Check for a suggestion now** button and the e2e suite exercise the real rules without waiting for the scheduler.

Settings live in **Settings → Tutor & prompts → Proactive study prompts** with the enabled switch, daily cap, quiet start/end and the check button plus a local outcome line. The card is optimistic locally and persists through `tutor.setProactiveSettings`.

### 3. Daily action budgets are atomic counters, off when 0

A new `daily_action_usage` table stores `(user_id, kind, day, count)` keyed by UTC day. `consumeDailyBudget` performs one `INSERT … ON CONFLICT DO UPDATE … WHERE count + amount <= limit RETURNING count`, so concurrent requests cannot exceed the ceiling. A limit of `0` turns the cap off while usage is still counted.

Two instance settings in **Settings → Usage & cost → Daily budgets**:

- `usage.modelCallsPerDay` (default 2000, `MODEL_CALLS_PER_DAY`) — one unit per user-initiated model action: a chat answer, each comparison model, follow-ups (when allowed), an API answer or chat completion, card/quiz/artifact generation, vocabulary mining, and a vision analysis on a cache miss (cached analyses are free). Optional model work — follow-ups and short-answer model grading — silently skips (or falls back to the deterministic keyword grader) when the budget is spent instead of breaking the main flow.
- `usage.researchProposalsPerDay` (default 100, `RESEARCH_PROPOSALS_PER_DAY`) — one unit per `research.propose`, counted whether or not the search returns usable pages. Approval/ingestion of already proposed URLs is not a research action.

When a required call is over budget the service throws an `ApiError(429)` with a message naming the limit and Settings location; the chat surface shows it as an answer error bubble, research shows a tRPC `TOO_MANY_REQUESTS` message, and the REST API maps it to 429. `usage.budgets` exposes today's counters and limits to the Settings card.

Constant per-action bounds remain in place too: at most 6 proposed candidates, 8 approved URLs per approval, 4 compared models, and the existing retrieval context budget.

### 4. Outcomes are local evidence rows, not an analytics product

The existing append-only `learning_evidence` ledger gains two kinds: `proactive_prompt` (`outcome: "delivered"`, detail with counts/minutes/title) and `plan_started` (`outcome: "started"`, recorded by `tutor.planStarted` when Home's **Start session**/secondary **Start** is pressed). Session completion and recall remain the existing `session_feedback`, `card_review`, `quiz_attempt` and `weak_check` rows.

`tutor.outcomes` returns the last 14 days: prompts delivered, plans started, sessions completed and **next-day returns** (prompts followed by any learner evidence activity on the next local calendar day). The Settings card shows those counts in one line. There is no third-party telemetry and no engagement score.

## Alternatives considered

- **Prompt immediately when the worker interval fires.** Rejected: it ignores the learner's clock, day and pauses. Cadence rules are pure functions so they can be reasoned about and tested.
- **Let the LLM write the proactive prompt.** Rejected for 15c: the plan already has an honest deterministic `reason`; a model call would add cost and latency to a notification, and the budget exists to constrain paid work, not create it.
- **Show a modal or auto-start the planned session.** Rejected: violates prepare-and-suggest (ADR 0020) and the milestone's explicit no-modal/no-auto-start rule.
- **Count budgets from usage rows/messages.** Rejected: follow-ups, comparisons, generation and image analysis are not all stored as messages, and counting after the call cannot prevent overspend. A single atomic counter table covers every action and resets by UTC day.
- **Make proactive prompts opt-in (default off).** Rejected for 15c: in-app bell + dismissible Home card is the prepare-and-suggest surface. The learner can turn proactivity off, lower the cap, set quiet hours, or pause with **Not now**; no external channel is used.

## Consequences

- Migration 0045 adds five profile columns and `daily_action_usage`.
- The hourly worker job can be disabled with `PROACTIVE_SCHEDULE=false` (the e2e stack does this so tests drive `tutor.proactiveCheck` without races); `PROACTIVE_CRON` overrides the schedule.
- Research proposals count against a daily budget even if the search adapter fails; failed attempts are still provider/search work.
- A proactive prompt can be skipped for a whole day if the learner's quiet hours cover the scheduled worker run; the next run retries, and the manual **Check now** button shows why.
- Budget counters use UTC days; the Settings line states this explicitly. Learner-facing proactive caps use the learner's local day.

## Verification

- `apps/backend/src/modules/tutor/cadence.test.ts` covers timezone clock/date conversion, quiet-hours wrapping and equal-bound disabling, local-day caps, the two-hour cooldown, snooze/no-plan decisions, prompt text/link and next-day-return counting.
- `e2e/tutor-proactive.spec.ts` sets quiet hours around the current UTC minute (skipped), pauses every topic (snoozed), resumes and delivers a prompt, verifies cooldown and daily-cap skips, sees the suggestion in the bell and as a dismissible Home card with no modal, persists the Settings toggle across reload, runs **Check for a suggestion now**, and restores defaults.
- The same spec forces the research-proposal and model-call budgets to the next unit above current usage, proves the first action succeeds and the next is blocked with a clear message, and restores both limits.
- The full Playwright suite, typecheck, lint, format check and unit suites are run after the change.
