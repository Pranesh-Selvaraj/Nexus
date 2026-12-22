# Mission and ambition

Nexus exists to make learning anything as effective as working with a great tutor who has read everything you have — grounded in your own material, built around practice rather than passive reading, and running on infrastructure you control.

This document is the long-form statement of why Nexus exists, what it is trying to become, the principles that constrain how it grows, and how every feature is supposed to improve learning. It separates what ships today from what is ambition, so roadmap items are not mistaken for current behaviour.

## The mission

**Help people turn anything they can read, watch, listen to or photograph into knowledge they can use, remember and build on — with an AI tutor whose answers are grounded in sources the learner can inspect, and a practice loop that makes retention measurable.**

The unit of the product is not a document, a chat or a flashcard. It is a **topic the learner is trying to master**, and everything in Nexus exists to move that topic from "I have the material" to "I can explain and use it".

## The problem Nexus is answering

- **Consumption is not learning.** Reading a book, watching a lecture or saving an article feels productive, but without retrieval, feedback and spacing most of it is forgotten. The tools around those sources rarely connect reading to practice.
- **Learning material is scattered.** A learner's knowledge lives in PDFs, slides, recorded lectures, web articles, screenshots, notes and photos of whiteboards. Generic assistants cannot see all of it and do not preserve where an answer came from.
- **Generic AI is confidently unreliable.** A chat model without retrieval will answer from parametric memory, invent sources and cannot say "your material does not cover this". For learning, a confident hallucination is worse than an honest gap.
- **Study tools are disconnected from sources.** Flashcard apps, quiz generators and note tools usually hold content that is copied away from the book, lecture or article it came from, so provenance and updates are lost.
- **Learning data is someone else's asset.** Most study platforms are closed services that own the learner's data, telemetry and progress. Self-hosted learners have no equivalent that combines ingestion, grounded tutoring and spaced practice.
- **Practice is hard to design.** Making good questions, drills and review schedules is a skill; most learners do not have the time or the training to build them from their own material.

## The ambition: an ultimate learning portal

"Ultimate" here is a direction, not a claim. The ambition is for Nexus to be the single place where a motivated learner can:

1. **Bring any source** — a book, a course, slides, a lecture recording, a web page, a YouTube talk, a photographed diagram, a paper, their own notes — and have it understood, structured and searchable in minutes.
2. **Understand it with a grounded tutor** — asking questions that cite the exact passage, image or timestamp. Answers come from the learner's material; when the learner asks Nexus to research, web sources are a visibly separate, cited lane. The two lanes never mix silently, and when evidence is insufficient the tutor says so instead of inventing an answer.
3. **Practise deliberately** — flashcards, quizzes, dictation, pronunciation, teach-back, real-world tasks and generative exercises built from the same sources, not from generic content.
4. **Retain it** — spaced repetition scheduling every card at the moment it is about to be forgotten, with progress that reflects real retention rather than streaks.
5. **See the learning curve** — a dashboard that shows what is due, what is weak, what was reviewed, and where the learner is on a real proficiency scale.
6. **Be taught, not just supported** — Nexus decides what to practise next, when to suggest it, how long the session should be and which medium explains it best, and every suggestion can say why.
7. **Keep improving** — every session leaves evidence about what helped; the learner model and the choice of teaching strategy get better because of it, measured against learning outcomes rather than time spent.
8. **Own everything** — self-hosted, exportable, scriptable through a scoped API/MCP, and usable offline when the network is gone.
9. **Talk to it naturally** — the harness evolves into a full voice-controlled tutor: the learner can direct plans, sources, sessions and settings by speaking.

The measure of success is not "more features". It is **more learning per hour spent**: does the learner reach a correct, sourced answer faster; do they remember it a week later; can they apply it in a new situation; and can they do all of that without surrendering their data?

### The next evolution: from tools to a tutor that takes the lead

Today Nexus is a strong set of learning tools that waits for the learner to choose one. The next evolution is a tutor that runs the learning loop itself: understand the goal, gather and vet sources, work out what the learner knows, choose the next best activity and medium, deliver it at the right moment, measure what happened, and adapt.

That is a bigger step than adding more activities, so it is constrained by the same principles as the rest of the product. Proactivity cannot become interruption; a wider source base cannot blur provenance; personalisation cannot become surveillance; and a voice interface cannot bypass the permissions or confirmations every other surface respects.

## Product principles

1. **Grounded before generative, with two visible lanes.** Answers must be built from retrieved evidence and cite it. **My sources** (what the learner uploaded or imported) and **Researched sources** (what Nexus found on the web) are always distinguishable: a web result never appears as the learner's material, and "my sources only" is enforced in retrieval, not just requested in a prompt. When evidence is insufficient, the correct behaviour is to say so and point at what might help — never to fill the gap with confident invention.
2. **Active over passive.** Every reading surface should lead to a retrieval action: a question, a card, a quiz, a dictation, a teach-back. Features that only display content are incomplete until they connect to practice.
3. **One topic, many inputs.** The learner should not care whether knowledge came from a PDF, a lecture, a web page or a painting. A topic unifies formats, provenance and practice.
4. **Practice is first-class.** Flashcards, quizzes, drills and review are not add-ons to chat; they are the mechanism by which understanding becomes retention.
5. **Explainable by default.** Retrieval shows its candidates and scores, answers show token usage and timings, documents show how they were parsed, and progress shows its inputs. A learner should be able to ask "why did the system say that?" and get an answer.
6. **Own your data, own your stack.** Self-hosting is a product feature: export everything, run without a vendor, use any OpenAI-compatible provider, and keep the API open enough that leaving is always possible.
7. **Respect attention and accessibility.** No dark patterns, no engagement streaks that reward presence over learning, keyboard and mobile parity, and a design that works for long reading sessions.
8. **Autonomy is explicit and reversible.** The default is to prepare and suggest. Nexus asks before adding web sources, spending significantly or speaking proactively. The learner sets session length, can pause a suggestion with **Not now**, and can turn proactivity down or off.
9. **Improvement is measured, not asserted.** Nexus improves its model of the learner and its choice of teaching strategy through recorded evidence and evaluation. It does not silently train model weights on private learning data.

## How learning science maps to the product

Nexus is not a cognitive-science experiment, but its mechanisms are chosen deliberately:

- **Retrieval practice (the testing effect).** Recalling an answer strengthens memory more than rereading it. Nexus turns sources into questions (quizzes, flashcards, teach-back prompts) and makes recall the primary interaction.
- **Spaced repetition.** Reviewing at expanding intervals fights the forgetting curve. Flashcards are scheduled with FSRS (stability, difficulty, lapses and learning steps), with interval previews before each rating.
- **Immediate feedback.** Errors corrected at the moment they happen are more useful than delayed correction. Dictation shows a word-level diff, pronunciation shows per-word alignment, quizzes mark answers and collect mistakes.
- **Elaboration and connection.** Explaining and connecting ideas deepens understanding. Personas (Socratic tutor, explainer, exam coach, art critic, code mentor...) change the kind of explanation and questioning, and packs connect a plan across sessions.
- **Interleaving and mixed practice.** Quizzes and reviews mix cards and topics rather than blocking one skill, and the dashboard surfaces what is due across topics.
- **Dual coding.** Text and images are processed differently; vision chat and image citations let diagrams, artworks and photographed pages participate in the same retrieval loop as text.
- **Metacognition.** Learners need to know what they know. Due counts, review history, quiz results and CEFR estimates make the state of knowledge visible instead of guessed.
- **Desirable difficulty.** Generation (answering before being told), spacing and mixed practice feel harder but produce better retention. The product favours those over passive summaries, while keeping the difficulty adjustable through review ratings.
- **Teach-back / Feynman technique.** Explaining a concept in your own words exposes gaps. The tutor can grade an explanation against the sources and list what is missing (the ambition is tracked in the backlog).

## The learner loop

1. **Choose a topic.** Create a subject with an optional goal, or install a pack that provides a plan, starter questions and a deck.
2. **Bring sources.** Upload files, import an article or YouTube transcript, photograph a page, record a lecture, or add notes. Everything is parsed, chunked, embedded and indexed asynchronously.
3. **Understand.** Ask grounded questions, inspect the cited sources and the retrieval candidates, attach images, or switch to a Socratic/explainer persona.
4. **Practise.** Generate flashcards, take a quiz, mine vocabulary, dictate a sentence, record a pronunciation attempt, or work through the pack plan.
5. **Retain.** Review due cards with spaced repetition; the dashboard and topic badges show what is due and what was reviewed.
6. **Measure.** Quiz accuracy, review history, CEFR estimates and activity per topic show whether the material is sticking.
7. **Keep or leave.** Export the topic as a zip or JSON, share a read-only link, invite members with roles, or query everything through the API, MCP server or CLI.

## The tutor loop

The learner loop above is what Nexus supports today. The next evolution turns it into a loop the tutor can run on the learner's behalf:

1. **Orient.** Keep the learner's goal, available time, session length and pacing preferences in view; the learner can change any of them.
2. **Gather.** Use the learner's sources and, when asked, research the web and propose material for approval. Sources carry their lane, provenance and freshness.
3. **Diagnose.** Update a model of what the learner knows from reviews, quiz attempts, weak spots, checks, goals and session feedback. Signals are read live from the owning tables; every new activity appends to the evidence ledger.
4. **Decide.** Rank the next best move from due work, persistent gaps, recent misses, goal and available time. The LLM may phrase or teach; it does not hide the ordering. **Why this?** shows the factors and their weights.
5. **Act.** Run an adaptive session, explanation or activity in the medium that fits — cards, questions, conversation, images, audio, a real-world task.
6. **Measure and adapt.** Record what happened and how it felt, then recalculate the next plan. Session feedback adjusts load; strategy evaluation governs longer-term changes.
7. **Keep the learner in control.** Default to prepare-and-suggest. Ask before adding web sources or spending significantly, respect quiet hours and frequency caps, and make **Not now** and turning proactivity down first-class actions.

The first tutor-core slices are in progress: phase 15a adds the learner profile, per-topic goals, the evidence ledger, a deterministic next-move plan with its reasons, a plan session with feedback, and pause/resume; phase 15b adds the approval-gated source scout and the two evidence lanes (`My source` vs `Researched`) enforced in retrieval and named in every citation and evidence card; phase 15c adds the scheduled proactive check (quiet hours, local-day cap, two-hour cooldown, snooze, bell + dismissible Home card, never a modal or auto-start), daily research and model-call budgets, and local outcome evidence (prompts, plan starts, session completions, next-day returns). Milestone 2 begins with **teach-back**: the learner explains a concept in their own words and gets grounded feedback against a chosen evidence lane — covered points, gaps, misconceptions and follow-ups with citations, general knowledge visibly separated, and gaps convertible into flashcards — recorded as `teach_back` evidence. Richer activities (Socratic dialogue, roleplay, writing feedback, missions, projects, simulations), generated media, full voice control and strategy adaptation follow in the milestones under [Next steps](#next-steps).

## Feature map: what each part is for

| Area                                                                                                           | What it does                                                                        | Learning mechanism                                                                                            |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Ingestion (PDF, EPUB, slides, sheets, HTML, ZIP, subtitles, audio/video, images, scanned pages, URLs, YouTube) | Turns any source into structured, searchable chunks with provenance                 | Removes the "material is scattered" barrier; structure preserves chapters, pages and timestamps for citations |
| Hybrid retrieval (vector + keyword, HNSW at scale)                                                             | Finds the passages that matter, including semantic-only matches                     | Grounds the tutor in evidence; exact terms (names, formulas, code) survive tokenisation                       |
| Grounded chat with citations and an inspector                                                                  | Answers from retrieved sources; shows candidates, scores and timings                | Retrieval practice with feedback; explainability builds trust and lets the learner audit the evidence         |
| Vision chat and image analysis                                                                                 | Discusses diagrams, artworks and photographed pages; cites the image                | Dual coding; art critique/diagram/equation modes are domain-specific elaboration                              |
| Personas and modes                                                                                             | Socratic, explainer, exam coach, art critic, code mentor, language partner...       | Elaboration, different levels of desirable difficulty, teach-back prompts                                     |
| Flashcards + FSRS                                                                                              | Cards from documents, selections or packs; scheduled reviews with interval previews | Spaced repetition and retrieval practice, the strongest retention levers                                      |
| Quizzes                                                                                                        | Generated questions with grading, results and a mistake notebook                    | Retrieval practice with immediate feedback and metacognition                                                  |
| Dictation + pronunciation + vocabulary                                                                         | Listening and speaking drills with word-level diffs and scores                      | Immediate feedback on productive skills; vocabulary mining feeds spaced repetition                            |
| CEFR and progress                                                                                              | Per-skill estimates and activity history                                            | Metacognition and goal tracking; makes the learning curve visible                                             |
| Domain packs                                                                                                   | A persona, plan, starter questions and deck for a domain                            | Reduces cold-start friction; gives a scaffolded curriculum from the first minute                              |
| Dashboard and topics                                                                                           | Cross-topic due work, reviews, recent sources, suggested next steps                 | Planning, interleaving and habit; answers "what should I do now?"                                             |
| Tutor core (Milestone 1, in progress)                                                                          | Learner profile, goals, evidence ledger, explained next-move plan, session feedback | Metacognition and adaptive difficulty; turns "what should I do now?" from a manual scan into a reasoned plan  |
| Real activities (Milestone 2)                                                                                  | Teach-back, roleplay, writing feedback, real-world missions, projects, simulations  | Generation, elaboration and transfer; practice that goes beyond recognition                                   |
| Media studio (Milestone 3)                                                                                     | Grounded diagrams, whiteboards, illustrated explanations, slides, audio lessons     | Dual coding and multiple representations; the best medium for the idea, always cited                          |
| Full voice control (Milestone 4)                                                                               | Natural full-duplex voice, barge-in, spoken briefings, control of plans and sources | Low-friction conversation practice and hands-free tutoring                                                    |
| Adaptive mastery (Milestone 5)                                                                                 | Evaluation-driven strategy selection and calibration from accumulated evidence      | Self-improving teaching that is measured against retention and transfer, not engagement metrics               |
| Offline PWA                                                                                                    | Cached shell and speech, offline review queue                                       | Practice continues when the network does not; reduces friction                                                |
| Sharing and roles                                                                                              | Read-only capability links; memberships with reader/editor/owner                    | Learning is social; a study group can share sources and progress safely                                       |
| REST API, MCP, CLI, webhooks                                                                                   | Scoped programmatic access to search, ask, upload, review                           | Automates the loop and lets other tools (notes, editors, agents) feed it                                      |
| Backups, exports, S3 storage                                                                                   | Portable data and self-hosted durability                                            | Ownership and trust; a learner can leave with their material                                                  |
| Observability and queue admin                                                                                  | Request ids, metrics, job retry/drop                                                | Operability, so the learning loop stays reliable under load                                                   |

## Who Nexus is for

- **Students** turning lecture slides, textbooks and recordings into review material for exams.
- **Professionals** upskilling from papers, documentation, courses and conference talks.
- **Language learners** combining reading, dictation, pronunciation and vocabulary in one topic.
- **Artists and designers** studying composition, technique and art history from images and texts.
- **Lifelong learners** who collect books, articles and notes and want them to become usable knowledge.
- **Teachers and tutors** assembling a topic with sources, a plan, cards and quizzes for learners.
- **Self-hosters and privacy-conscious learners** who want the capability without a closed SaaS.
- **Developers and agents** who want a knowledge base they can query through an API or MCP.

## What "ultimate" means in measurable terms

These are success criteria, not promises or dates. They exist so the roadmap can be judged against learning outcomes rather than feature count.

- **Activation:** a new user reaches a first grounded, cited answer and a first review within one session; a pack or a single upload is enough to get there.
- **Habit and retention:** spaced reviews continue after the first week; the product reports real retention (review history and ratings) rather than presence streaks.
- **Mastery:** quiz accuracy and CEFR estimates improve over time on the same material; the mistake notebook shows gaps closing.
- **Trust:** answers cite sources that support their claims; unsupported questions are answered with an explicit gap, not invention; the retrieval inspector explains why sources were chosen.
- **Coverage:** any common learning source — text, slides, books, web, video, audio, images — can enter the loop without a separate tool.
- **Performance:** the documented envelope (HNSW retrieval, queue-based indexing, measured load-test numbers) keeps interaction latency low as corpora grow.
- **Portability:** a learner can leave with their documents, conversations, cards and notes in open formats at any time.
- **Privacy and ownership:** self-hosted by default, no third-party analytics required, provider credentials under the deployment's control, scoped sharing instead of public-by-default.
- **Accessibility and reach:** keyboard and mobile parity, offline review, and (roadmap) internationalisation with a validated RTL layout.

## Today versus ambition

Shipped today (see the README and CHANGELOG for detail): ingestion across documents, books, web, YouTube, audio/video and images/OCR; grounded chat with citations and an inspector; vision chat; personas; flashcards with FSRS; quizzes; dictation, pronunciation, vocabulary and CEFR; domain packs; the learning-portal dashboard and topics; offline review; memberships and roles; read-only share links; REST API, MCP, CLI and webhooks; S3 storage, backups, exports; HNSW retrieval and the load-test envelope.

In progress (not yet released): phases 15a, 15b and 15c — the learner profile (session length, proactive cadence), per-topic goals, the evidence ledger, the explained next-move plan on Home, a plan session with one-tap feedback and pause/resume; the source scout (goal/level/timeframe → web search → approval-gated proposal with outline and access/licensing notes) and the two evidence lanes (`My source` vs `Researched`, with lane enforcement in retrieval and labels in citations and evidence); the scheduled proactive check with quiet hours, local-day cap, cooldown and snooze (bell + dismissible Home card, never a modal or auto-start), per-account daily research and model-call budgets, and local outcome counts. Milestone 2's first slice — **teach-back** in Practice — grades an explanation only against retrieved passages from the chosen evidence lane, separates general knowledge, reports empty/lane-isolated sources honestly, emits `teach_back` evidence and turns gaps into grounded flashcards. Everything else in the milestones below is ambition tracked in GitHub Issues, not current behaviour.

The roadmap lives in GitHub Issues. It is criteria-driven; there are no dates or duration estimates.

## Next steps

The order below is dependency order, not a schedule. Each milestone ends when its exit criteria are met and is tracked in GitHub Issues so this plan and the tracker cannot drift apart.

### Milestone 1 — Tutor core (in progress, #232)

Nexus stops waiting to be told what to do. This milestone is split into three phase-sized slices:

- **15a — Learner brain and next-move plan (in progress, #230).** Learner profile, per-topic goals, append-only evidence ledger (reviews, quiz attempts, weak-spot checks, session feedback), a deterministic planner that explains its score, Today's plan on Home with session length, **Why this?**, **Not now** and **Resume now**, a plan session that runs the promised counts and records how it felt, and a private topic goal on the Practice dashboard. Existing study state is read live so topics do not need a cold start.
- **15b — Source scout and two evidence lanes (in progress, #229).** Give a goal, level and timeframe; Nexus researches the web through a pluggable search adapter (`RESEARCH_SEARCH_ENDPOINT` or `TAVILY_API_KEY`), proposes sources and an outline with access/licensing notes, and adds only what the learner approves via the SSRF-guarded pipeline; failed candidates stay retryable and dismissed proposals add nothing. Documents carry their lane (`learner` or `researched`); retrieval filters lanes in every arm, including whole-document and attached passages, so **My sources only** never reads researched material. Answers, citations, the evidence drawer, source viewer and document list name each lane, and the prompt marks researched excerpts as untrusted evidence. Web content is never ingested silently or refreshed.
- **15c — Timing and proactive presence (in progress, #231).** An hourly repeatable worker check recalculates the deterministic plan (no LLM call) and delivers a bell notification (kind `tutor`) plus a dismissible Home card within per-learner quiet hours (IANA timezone), a local-day cap of 1–3 prompts, a two-hour cooldown and **Not now** pauses; never a modal and never an auto-started session. Settings → Tutor & prompts holds the cadence controls and **Check for a suggestion now**; Settings → Usage & cost holds per-account daily research-proposal and model-call budgets enforced by atomic counters (0 disables the ceiling); local outcomes (`proactive_prompt`, `plan_started`, session feedback and next-day returns) live in the evidence ledger. No email, push or voice interruption in this milestone; approved URLs remain the only way a web source enters a topic.

Exit criteria for Milestone 1:

- A new learner can create an empty topic with a goal, have Nexus propose sources, approve them, receive a short plan with visible reasons, complete an adaptive session, and see the next plan change because of what happened.
- "My sources only" never retrieves researched material; every citation and evidence card names its lane; research is never added or refreshed without approval.
- The default stays prepare-and-suggest: no web source, significant spend or spoken output happens without permission; **Not now** and resume behave as labelled; no blocking popups.
- Real outcomes are measured locally (plan acceptance, session completion, recall, next-day return after a prompt); no third-party analytics and no engagement metric treated as a goal.

### Milestone 2 — Real activities

Beyond recall and language drills: teach-back grading (#111), Socratic dialogue, roleplay, writing feedback, real-world missions, projects and simulations. Every completed activity emits evidence the learner model can use, is grounded in a chosen evidence lane, and gives immediate feedback.

- **Teach-back grading (in progress, #111).** **Practice → Teach-back** lets the learner explain a concept in their own words with a choice of evidence lane (All / My sources only / Researched only). Retrieval runs in that lane; the grader receives only those numbered sources with lane/untrusted markers and returns covered points, gaps, misconceptions and gap-targeted follow-up questions with validated citations, putting background knowledge in a separate **Beyond your sources** field. No matching evidence returns an honest `insufficient` attempt without a model call. Attempts are stored in `teachback_attempts` and `teach_back` evidence, and gaps/misconceptions become ordinary flashcards without a second model call. Socratic dialogue, roleplay, writing feedback, missions, projects and simulations remain next.

### Milestone 3 — Visual explanations and media

Ground the best medium in the same evidence: generated diagrams and whiteboards, illustrated explanations, slides, audio lessons and later video. Provider-agnostic adapters, citations attached to generated media, exportable and accessible. Text no longer has to carry every idea.

### Milestone 4 — Full voice control

Nexus becomes a full voice-controlled learning harness: natural full-duplex conversation, interruption/barge-in, wake/session handling, spoken briefings and practice, and voice control over plans, sources, sessions and settings. It respects the same permissions, confirmations and autonomy settings as every other surface. The delivery platform is decided when this milestone starts.

### Milestone 5 — Adaptive mastery

By now the evidence ledger and evaluation harness hold real outcomes. Strategy selection and calibration use them to improve teaching choices — within explicit limits, never by silently training model weights on private data. Evaluation and outcome metrics begin in Milestone 1 rather than waiting for this milestone.

### Supporting work before the next release

The daily-use interface polish and the accumulated `v0.4.22` release remain tracked independently and do not block the tutor core:

- **Interface polish (#224):** all three children are implemented and awaiting release — light-theme consistency and a unified chat composer (#225), Home greeting and a start-a-chat composer (#226), settings breadcrumb and sticky save/reset header (#227).
- **Full interface rework (#233–#236):** implemented and awaiting release — system-following light-first theme and palette, 56 px compact rail with expandable sidebar and Search, 40 px top tab strip, full-viewport Home stage with the centered lockup/composer/Suggested list and one-gesture reveal of the dashboard and recent chats, standalone two-pane Settings with flat rows and floating Save, minimal auth forms, reworked Topics, responsive Notes, Calendar, chat history/lens bars and unified floating elevation. The interface direction is recorded in [docs/design/INTERFACE.md](design/INTERFACE.md).
- **Release (`v0.4.22`, #228):** promote the Unreleased changelog section verbatim as the release body, verify the full gate on the release commit, sweep README / MISSION / HISTORY / ADRs / `.env.example`, update delivered issues, create the annotated tag only when asked, and confirm the published release page matches the changelog.

## Non-goals

Nexus is not trying to be:

- **An accredited school or a credential issuer.** It can support exam preparation, but it does not award degrees or certify competence.
- **A social network or a content marketplace.** Sharing exists to support a study group, not to maximise engagement or distribute proprietary courses.
- **A surveillance product.** Learning analytics exist to help the learner, not to profile them; no third-party tracking is required.
- **A DRM or paywall system.** It assumes the learner has the right to use the material they ingest.
- **A replacement for a teacher.** It is a tutor and practice environment; human guidance, feedback and community remain valuable.
- **A generic chatbot.** Answers are deliberately grounded in cited evidence and learning tasks, with the learner's sources and researched sources kept visibly separate.

## How the architecture serves the mission

- **Retrieval is the boundary.** The model only sees retrieved chunks (with citations), which is what makes "grounded" enforceable rather than aspirational. Chunk provenance, hybrid search and the inspector exist for trust and debuggability. When researched sources arrive, their lane travels with the chunk so retrieval can be filtered and every citation can say where it came from.
- **The learner model sits above the tools.** Study, language, quiz and tutor modules emit evidence instead of each keeping a private opinion of the learner. The planner reads that evidence live, returns its factors, and never asks a model to invent the ordering. This keeps "why this?" checkable and lets future strategies change the decision without rewriting the activities.
- **Asynchronous ingestion keeps the loop fast.** Parsing, OCR, transcription and embedding run in a queue, so a large upload does not block asking questions about what is already indexed.
- **Everything is a topic.** Documents, conversations, decks, quizzes, notes and packs hang off one workspace, so practice, chat and progress share the same scope and permissions.
- **Self-hosting is not an afterthought.** Local or S3 storage, any OpenAI-compatible provider, optional local models and Whisper, Postgres + pgvector and Redis only — the stack is deliberately small enough for one person to run.
- **The API is the same surface as the UI.** Scoped keys, REST, MCP and the CLI use the same retrieval and permissions, so automation cannot bypass the learning or security model.
- **Boring, tested operations.** Migrations, backups with a restore drill, metrics and queue admin exist because a learning habit depends on the tool being available and trustworthy.

## Governance and how to contribute

Nexus is MIT-licensed and developed in the open. Significant technical decisions are recorded as ADRs in `docs/decisions/`; releases carry detailed changelogs in `CHANGELOG.md`; defects, feature requests and deferred work are tracked in GitHub Issues. Contributions should keep the mission in view: a change that adds capability without improving the learner's understanding, retention or trust is not finished.

Start with [CONTRIBUTING.md](../CONTRIBUTING.md), the [README](../README.md), the [decisions](decisions/) and the [issue tracker](https://github.com/Pranesh-Selvaraj/Nexus/issues).

## Reading list

- [README](../README.md) — what the product does today, how to run it and how to use it.
- [CHANGELOG](../CHANGELOG.md) — release-by-release history, including fixes and deliberate omissions.
- [Architecture decision records](decisions/) — why ingestion, retrieval, storage and the learning-portal shell are built the way they are.
- [GitHub Issues](https://github.com/Pranesh-Selvaraj/Nexus/issues) — bugs, feature requests and the roadmap.
