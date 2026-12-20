# Changelog

All notable changes to Nexus are documented here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versioning follows [Semantic Versioning](https://semver.org/).

Releases are listed newest first. Every release uses the same layout: a `## [X.Y.Z] - YYYY-MM-DD` heading, an emoji on each section, and one emoji-prefixed, single-line entry per change. The release workflow extracts the section matching the pushed tag and publishes it verbatim as the GitHub Release body. Nexus is pre-1.0: the line continues in small, contained steps (`0.3.1 → 0.4.0 → … → 0.4.5`), and a feature-heavy release gets a patch bump rather than a new major.

## [Unreleased]

- 🃏 **A deck's cards can be read, edited, suspended and deleted.** Clicking a deck's name in Practice → Decks opens its card browser: every card in the deck (due, scheduled or suspended) with inline **Edit** for the front and back, **Suspend**/**Unsuspend** to take a card out of the due queue while keeping its history, and **Delete**. Previously `study.cards.update` existed on the server but nothing in the UI called it, so a badly worded generated card could only be removed by deleting the whole deck. Deck and quiz deletion now confirm in the same in-app dialog as topics instead of a browser `confirm()` (#216).
- 📄 **Conversations export as Markdown.** The conversation menu gained **Export as Markdown**: it downloads a file named after the conversation containing each question, each answer, and the sources that answer cited (numbered, with page), skipping failed turns. It is built from the stored messages, so nothing is re-generated. Also fixed: the rail's hover preview no longer stays open after clicking a row and covering the page that just opened, the Settings section chips wrap at tablet widths instead of hiding behind a scrollbar, and the notes list narrows below `lg` so the editor is not squeezed (#215).
- ⌨️ **`?` shows every keyboard shortcut, and the palette offers the actions it was missing.** Pressing `?` anywhere outside a text field opens a dialog listing every shortcut from the same table the handler and Settings use, so the list cannot drift; Escape or Close returns to the page. The command palette's **Do** group now includes **New topic** (opens the topics gallery with the create form ready), **Study now**, and **Keyboard shortcuts** (#214).
- ♿ **The calendar is accessible and the wide layout is covered.** Automated accessibility checks now include Notes and Calendar in both themes and a 1920 × 1080 pass over the pages and a topic. The calendar pass fixed three defects: every day cell's accessible name now contains its visible text (the day number, "N studied", "N again", "N due") instead of a date code; out-of-month day numbers use a solid muted colour instead of dimming the whole cell to 2:1 contrast; and the "studied" label uses solid emerald instead of a 60 % alpha that failed contrast on its heat tint (#213).
- 🖱️ **Context menus open at the pointer and work from the keyboard.** Right-clicking a topic row, a chat row, a history entry or a topics-gallery card now opens the menu where you clicked instead of beside the `…` button; ↑/↓/Home/End move between items, Tab closes and returns to the trigger, and the menu closes when a trigger-anchored menu's row scrolls away. Deleting a topic or conversation now confirms in an in-app dialog that names the item (focus on Cancel) rather than the browser's `window.confirm`, and rename/delete dialogs share one modal shell that traps Tab and restores focus on close (#212).
- 🔔 **The notifications panel is fully visible and its failures read like sentences.** The bell's panel used to be clipped 130 px off the left edge, and in the collapsed rail it opened above the viewport; it is now anchored above the bell and clamped to the viewport in both states, with focus moved into the panel and Escape returning to the bell. Failed-source notifications now name the source and say what to do ("… is no longer on the server. Upload it again…") instead of showing the raw `ENOENT` with a server path, and clicking a notification keeps its exact destination — a comment lands on the topic's Practice → Notes tab (#212).
- ↔️ **The sidebar can be resized.** Drag the rail's right edge (208–380 px, default 248), or focus the separator and use ←/→, Home to reset; double-click resets too. The width is remembered per device and clamped in the phone drawer, so long conversation titles can show whole instead of truncated. The collapsed rail's footer now stays pinned to the bottom instead of floating up under the navigation (#212).
- 🔎 **Search everything from ⌘K.** The command palette now searches source passages and notes across every topic you can read, in addition to pages, topics, conversations and messages. Choosing a source hit opens the topic with the reading pane already on that document and page; a note hit opens the topic's Notes tab (#212).
- 🧭 **A quieter rail and a single topic menu.** The rail's **New topic** button is now an outlined secondary button instead of a second accent call-to-action, so the page's own primary action stays the loudest thing on screen — on Home the only accent button is **Study now**. Topic rows reveal their `⋯` menu on hover or focus like chat rows do instead of showing one dot per row, and the redundant `+` in the **Your topics** header is gone because the **Topics** nav item already opens the gallery. The topic page header no longer carries four separate Members, Share, Export and Delete buttons: they moved into the same actions menu the rail rows and gallery cards use, which gained a **Share link…** entry when collaboration is on, and the header keeps the topic facts, Search and one menu (#211).
  The image scan is now about the release it is named after. `security-scan.yml` resolved its target as `:latest` while triggering on tag pushes, in parallel with the `Release` job that is still building that image — so the scan for `v0.4.21` reported the development dependencies `v0.4.21` had just removed, failed the language-layer gate, and named a release whose image it never looked at. The reference now derives from the tag (`:<version>`), and the job waits, bounded at twenty minutes, for that tag to exist in the registry before scanning, which removes the race without coupling the two workflows. The release step is also idempotent: publishing a release by hand before the workflow reached that step failed the run with `already_exists`, which is what turned the `v0.4.20` release run red; it now rewrites the notes from `CHANGELOG.md` when the release already exists, so the page and the file cannot disagree.

The interface now treats a provider as a set of capabilities instead of one form. Nexus talks to OpenAI-compatible endpoints for five different jobs — answering, indexing, reading images, dictation and read-aloud — and each can point somewhere else. That was previously re-derived in the browser, checked by a single "Test connection" that reported one sentence, and a missing key came back as the provider's own `401 invalid credential`, which cost a user an afternoon: the key was valid, the embedding origin was wrong. The server now resolves each role (including inheritance from the chat connection) and a probe returns ordered steps — endpoint reachable, credential accepted, model served — with a machine-readable failure, so the panel names the part to fix. No request leaves the process for a remote endpoint without a usable key, and the `.env.example` placeholder is never treated as one. OpenCode Zen and Zen Go publish embeddings from a different origin than chat; the presets now write both base URLs, and a 404 names the exact URL to paste.

Answers became checkable rather than merely readable. Citation numbers are assigned per document and stay stable for the whole conversation, so "source 3" three answers later is the same document; `[n]` is a button that opens the evidence beside the transcript — one card per document with its number, a relevance band instead of a percentage, whether the answer actually cited it, and every passage with page and heading. "Ask about this passage" turns evidence into the next question. A question can also be scoped: typing `@` in the composer picks sources, and the scope is enforced in retrieval (both the vector and keyword arms) rather than requested in the prompt, so an unnamed document can never become a citation.

A turn now keeps every answer it produced. Regenerating used to delete the answer it replaced, so the thing a learner wants to compare against was gone; each turn keeps up to five answers with one active, the footer shows `‹ 2/3 ›`, and switching restores either without re-asking the model. The row's own content stays a copy of the active version, so history, export and retrieval needed no change. A 👎 gained a one-line reason, stored with the vote and shown under the answer, because a bare thumb says a change was worse without saying what was wrong. Conversations can be archived instead of deleted — hidden from the history and recent lists, restorable from an Archived section — since a long study thread is expensive to rebuild.

The chat surface was finished where it leaked: `/` opens six learning moves as editable prompts, `⌘K` finds pages, topics, recent conversations and actions, an unsent draft and reading position survive switching conversations, a question typed mid-answer is queued instead of dropped, and editing a question forks the conversation so the answer you were comparing against is kept. Reading comfort — text size, reading width, message spacing — became a per-device setting.

### ✨ Added

- 🧩 **Provider connections are roles, resolved on the server.** Chat, embeddings, vision, dictation and read-aloud each report the endpoint and model they actually resolved, whether the key is their own or inherited from the chat connection, and can be probed on their own; `settings.connections` returns no key material and `settings.testRole` is owner-gated because it spends the instance's credentials (#175).
- 🎯 **Evidence beside the answer.** Clicking a citation opens a drawer with one card per document — stable number, relevance band, cited marker, and every passage with page and heading — plus "Ask about this passage", which turns a passage into the next question (#173).
- 🔢 **Citation numbers belong to the conversation.** A document keeps the number it first received, so later answers do not renumber it; passages from one document share its number. Stored in the existing JSONB column, so no migration (#173).
- 📌 **A question can be scoped with `@`.** Picking sources in the composer sends their ids with the turn; the server intersects them with the topic and scopes both retrieval arms, so the answer cannot be drawn from a document the learner did not name (#178).
- ⌨️ **`/` learning moves and a `⌘K` palette.** Six moves insert editable prompts (never send them), and one keystroke finds pages, topics, recent conversations and two actions; both are keyboard-first and leave focus in the composer (#173).
- ✏️ **Editing a question forks the conversation.** Saving copies every earlier turn into a new conversation titled `… (edited)` and asks the edited question there, so the original answer is preserved for comparison; no schema change (#178).
- 🗂️ **Questions typed while an answer streams are queued.** Up to three wait in a removable chip row and the first sends when the stream ends — including after a failure — through the same path a typed message uses (#178).
- 📬 **Unread notifications can be emailed as a digest.** Settings → Access & integrations → _Notification digests_ offers Never (the default), daily or weekly. A digest lists what is still unread with links, is sent only when there is something to say, and at most once per interval measured from the last successful delivery — the worker checks hourly at :05, so "daily" means 24 hours after the last digest rather than whenever the server booted. Delivery degrades honestly: with `SMTP_URL` unset the card says mail cannot go out (the preference is still stored for when it can), _Send one now_ answers "Mail is not configured" instead of claiming a send, and a failed delivery does not advance the clock, so the next run retries instead of silently eating a day (#178).
- 🆚 **Compare models inside a conversation.** The composer's _Compare_ control takes two to four models; the next question is retrieved once and answered by each model side by side, so every column was given the same evidence and the same citation numbers — the difference is the answer, not the sources. Nothing is stored: **Keep this answer** re-asks the same question with that model through the normal chat path, which is what makes it a persisted, cited turn. A model that fails shows its error in its own column instead of hiding the others (#178).
- 🏷️ **Bulk tag rename and removal.** `⌘K → Manage tags` (also a _Tags_ button beside the rail's chat list) lists every tag with how many conversations carry it, and renames or removes it everywhere in one action. Renaming into a tag that already exists **merges** the two instead of creating a duplicate, and the rewritten array is sorted so the display order does not shuffle. Removing a tag never deletes a conversation. Only conversations you may edit are rewritten, so a reader sharing a topic does not have their labels changed by someone else (#178).
- 🧭 **The navigation rail reworked.** One brand (mark + app name at the top; the duplicate wordmark at the foot is gone), one primary action (a full-width **New topic** button that opens the topics gallery ready to create), one shared section-header style for **Your topics** and **Chats**, cleaner chat rows (the workspace-initial circle is gone), and one footer band with the account menu and the notification bell side by side (the bell opens inward from there). Two defects fixed with it: the accessibility pass had dropped the rail's width/border/background classes when it added `aria-label`, and the rail column had no full height, so the footer was pushed below the fold (#210).
- 📱 **Accessibility checks on the phone layout.** `e2e/a11y.spec.ts` adds a 390 × 844 pass over the five pages, the sidebar drawer and the evidence sheet — all clean; the drawer now also closes on Escape like every other overlay (#209).
- 🪟 **Accessibility checks now cover dialogs too.** `e2e/a11y.spec.ts` adds the command palette, topic search, the topic menu, the rename dialog, the evidence dock and the source pane. Fixing what axe found there: the palette listbox held `<li>` wrappers instead of option buttons (now ARIA groups with an `aria-hidden` heading and a `role="status"` empty message), a citation link was nested inside `<summary>`, the evidence dock and source pane used `<aside role="dialog">`, the rename dialogs used `<form role="dialog">`, the Edit button's `text-white/60` on indigo was 3.29:1, and portalled menus sat outside every landmark (they now portal into `<main>`) (#208).
- 🌗 **Accessibility checks now cover the light theme too.** `e2e/a11y.spec.ts` runs axe-core over the shell and a topic in both themes, and the light-theme pass found contrast failures of its own: state colours behind tinted chips (`amber-300/400`, `emerald-400`, `red-300`) were 2.95–4.2:1 and the red alert 3.97:1, so the light theme maps state 300/400 to the 800 shades and `red/amber/emerald-950` to their 50-tints, making alerts light cards instead of dark panels at 30 % alpha (#207).
- ♿ **Automated accessibility checks, and the fixes they found.** `e2e/a11y.spec.ts` runs axe-core's WCAG 2 A/AA rules over Home, Topics, Settings, a topic's Learn view and its Practice dashboard and fails on any violation. Fixing what it reported: muted text tokens (`zinc-500/600`) were below 4.5:1 on the dark surfaces and are lightened (darkened in the light theme); the account button, model chip, `⋯` menus and week strip now carry accessible names that contain their visible text; the settings slider and number input, and the upload file inputs, got labels; the sidebar, history and sources `<aside>` landmarks got names; the chat header is an `<h2>` instead of a second `<h1>`; the sources rail no longer skips a heading level (#206).
- 🛟 **A streak survives one missed day.** One gap day inside a streak run is bridged by a grace day, once per run (a second gap or a two-day gap still ends it), and the count stays the number of days actually reviewed. A new setting — Settings → Tutor & prompts → **Streak grace day**, on by default (`STUDY_STREAK_GRACE`) — turns it off for a strict streak; Home's chip says `· grace used` when one was spent and the Practice dashboard explains it (#205).
- 🔎 **Search inside a topic.** The **Search** button in a topic's header finds a term in its **sources** and **chats** at once: a source hit shows the document, page and matching line and opens it in the reading pane at that page; a chat hit opens the conversation. Matching is a case-insensitive substring, so it works in any language, with a two-character minimum. `usage.summary` accepts an optional `workspaceId` to scope the breakdown to one topic (#204).
- ⌨️ **Keyboard and focus polish.** A global `:focus-visible` ring (2 px, accent colour) now covers every button, link, tab, menu item and radio, so keyboard focus never disappears; **Skip to content** is the first Tab stop on every page; and **`⌘/Ctrl+Shift+S` starts studying** — Home opens the suggested thread's session, Practice starts the one you are in — listed in Settings → Appearance → Keyboard shortcuts from the same table the handler reads (#203).
- 🧪 **Quiz me on this passage.** Every passage in the evidence dock now has a **Quiz me** action beside _Highlight_ and _Ask about this passage_: the passage's text goes through the same generator as _Quiz me on this answer_ (three multiple-choice / true-false questions) and the quiz opens in the Practice runner. Passages shorter than 20 characters do not offer it (#202).
- 🎯 **Daily review goal and a streak that says when it is at risk.** A new setting (**Tutor & prompts → Daily review goal**, default 20, `STUDY_DAILY_GOAL`) defines a full study day. Home shows a progress bar with `X of 20 reviews today` and an `N-day streak` chip across all topics; the Practice dashboard shows the same bar for the topic and warns _"Review one card today to keep your N-day streak"_ when the streak is alive from yesterday but today is empty. Reviews now invalidate the Home overview so the counts update immediately, including after an offline queue syncs (#201).
- 🗂️ **Notes and highlights become flashcards in one click.** Every note (≥ 20 characters) and every highlight in Practice → Notes now has a **Cards** action that sends its text through the same generator the Decks tab uses; the cards land in the topic's default deck and a toast says how many were created. A highlight includes its own note text, so the card carries why the passage was kept (#200).
- 🃏 **Decks show how they are doing.** Practice → Decks now shows each deck's 30-day **retention chip** (green ≥ 85 %, amber ≥ 70 %, red below, "not reviewed" before the first review), a **due-share bar**, when it was last reviewed, and **Caught up** instead of a disabled Review button when nothing is due. `study.decks.list` returns `retention30d` and `lastReviewedAt` using the same rating ≥ 3 rule as the topic retention figure (#199).
- 🏁 **Study now from Home starts the session directly.** The Home **Study now: <thread>** button and a new **Study** button on every thread row with work open the topic on Practice and begin the session (mixed review, weak-spot quiz or card review) without stopping at the dashboard first. The request is parked as an intent and peeked on mount rather than consumed there — React StrictMode runs initialisers twice, which was consuming the request on the first run and starting nothing in development; `members-intent` had the same latent bug and is fixed with it (#198).
- 🔗 **Highlights remember their source.** Every passage in the evidence dock has a **Highlight** action beside _Ask about this passage_: it saves the passage to Notes with the document it came from and its page. In Practice → Notes each highlight now shows `source title · p. N →`, and clicking it switches back to Learn and opens that document beside the chat at the page (#197).
- 🔀 **Mixed review: cards and weak spots in one run.** When a topic has both, **Study now** interleaves them — card, weak-spot question, card, … — rating cards through the normal FSRS review (offline queue included) and checking each weak-spot question immediately with the correct answer and explanation. `quiz.check` grades one multiple-choice or true/false question on its own (answers still never leave the server in `quiz.get`); short answers are left to a full quiz submit, and a mixed drill records no quiz attempts so the weak-spot list keeps meaning real quizzes (#196).
- 🛡️ **A mid-stream history refetch can no longer wipe the answer.** After a question was sent, the history request that fired when the conversation was created could resolve after the answer streamed in — carrying only the question — and replace the transcript, so the answer vanished from the screen while the server had it. The panel now waits for the fetched history to contain the streamed message before hydrating. This was the race behind the browser suite failing a different spec on each full run (#196).
- 🎓 **Quiz me on this answer.** Every finished answer now has a **Quiz me** action that turns the reply into a five-question quiz (multiple choice and true/false) through the same generator the Practice tab uses, and opens it in the Practice runner. The quiz is a normal quiz — attempts, best score, weak spots and mistake cards all work on it — and answers shorter than 20 characters do not offer it (#195).
- 📊 **Review history on the Practice dashboard.** The last 14 days of reviews appear as a bar per day — green for recalled (Hard/Good/Easy), amber for missed — with `N reviews · M% recalled` above and a date and counts on every bar for screen readers and hover. Days without reviews keep a flat stub so the axis stays readable. `study.progress` returns the 14 buckets (computed in SQL, zeros included), so the chart matches the retention figure (#194).
- 🏠 **Home counts weak spots across topics and names where to start.** The Today sentence now includes weak-spot questions alongside due cards, the primary button is **Study now: <thread>** for the topic with the most waiting (weak spots weigh double), and every thread row shows a `N weak` chip next to `N due` — so the list itself says where the work is (#193).
- 🧭 **Study now: weak spots first, then due cards.** The Practice dashboard gains a **Study now** button when there is anything to do: it builds a practice quiz from the topic's weak spots (the questions you keep answering wrong), runs it, and then hands over to the Review tab for the due cards — with a hint that says exactly what the session will contain. With no weak spots it is just the review; **Review cards (N)** stays as the cards-only action, and the dashboard now shows the weak-spot count beside the card stats (#192).
- 💬 **Conversation actions on every list.** The rail's **Chats** and a topic's **History** rows now carry the same `⋯` menu as topics — also opened by a right-click: **Rename…** (a small dialog), **Archive** (with **Restore from archive** on archived rows) and **Delete…** (confirmed with the title). `chat.rename` is new; archive and delete reuse the existing procedures, and deleting the conversation you are reading returns you to a new chat (#191).
- 🧭 **Weak spots: practise what you keep getting wrong.** Practice → Quizzes now opens with a **Weak spots** card listing the prompts you have answered wrong, most-missed first, with `missed X of Y`. Attempts store their per-question verdicts (migration 0041), so the list is computed rather than re-graded — and it aggregates by prompt, so a retry quiz counts with the original. **Practise these (N)** copies every listed question into a new quiz of its own, and `quiz.practise` validates that the ids belong to the topic, so it selects questions rather than authoring them (#190).
- 🎯 **Practise only the questions a quiz got wrong.** After submitting a quiz, the result screen offers **Practise missed (N)** when the attempt had both right and wrong answers: the missed questions are copied into a new quiz titled `… · missed (N)`, so the retry has its own attempts and its own score and the original attempt stays untouched. When everything was wrong the button is hidden (the whole quiz is the retry), wrong answers still become mistake cards in the deck, and **Retake** still replays the original quiz. The server only copies ids that already belong to the quiz, so a client cannot author questions through this path (#189).
- 📖 **Read a source beside the conversation.** Every source in a topic's Documents list has a **Read** action, and every passage in the evidence dock has **Open source**; both open the document in a pane that takes the sources column's place, so the chat keeps its width and the cited page scrolls into view and is outlined. It is the same text the answer was given, with **Open original** for the stored file (PDFs and images render; HTML is served as plain text so a stored page cannot run script). On a phone, or when you want more room, **Overlay** switches to the drawer/sheet presentation and **Dock** switches back; the choice is remembered per device. Opening a document from the evidence dock closes the dock first, because its full-screen backdrop would otherwise cover the pane (#185).
- ✏️ **Editing a question keeps you in the same chat.** The **Edit** action now rewrites the question in place: the turns after it are removed (they answered wording that no longer exists) and the question is answered again in the same conversation, with the previous answer kept as a version. The dialog states the cost before you save — "Saving re-asks this question here and removes N later messages" — and the old behaviour, which copied the earlier turns into a second conversation titled `… (edited)`, is gone together with `chat.fork` (#184).
- 🧹 **The playground is removed.** `/playground` sent hand-written turns to the model with no retrieval and stored nothing; its only exclusive capability was answering without evidence, which is the opposite of what Nexus is for. Comparing models now happens inside a conversation, grounded in the same sources, with the chosen answer kept as a real turn — so the route, sidebar entry, palette destination, icon, contract module with its tests, smoke section and browser spec are all gone (ADR 0018, superseding ADR 0015 decisions 25 and 27). Prompt tuning keeps its path: a prompt is saved from the composer's `/` palette, which is where you are when you decide an instruction works (#182).
- 🔒 **Collaboration is opt-in and off by default.** Members and roles, invitations, public read-only share links and borrowing another topic's sources are now behind one switch: **Settings → Access & integrations → Collaboration** (or `FEATURES_SHARING=true`). While it is off the app does not advertise what it cannot do — no _Members_ or _Share_ button in a topic header, no _Members & sharing_ in a topic's menu, no _From other topics_ rail section — and the server refuses the calls with a message naming the setting, so a hidden button is never the only guard. Turning it off again closes everything at once: live share links stop resolving (the public viewer returns 404) and members keep their data but lose access. The workspace audit log stays available either way, because it records automations too and a log is not a collaboration feature (#181).
- 🗂️ **Every topic has an actions menu.** The `⋯` button on a rail row or a topics-gallery card — and a right-click on either — offers **Rename…**, **Members & sharing**, **Export as archive** and **Delete topic…**, with the destructive one owner-only and confirming the topic name and how many sources it takes with it. Renaming happens in a small dialog instead of a browser prompt, and deleting the topic you are reading returns you to the topics list rather than leaving you on a dead URL. Opening _Members & sharing_ from the rail lands on the topic with its members dialog already open, including when the page has not mounted yet (#180).
- 🔗 **Top-level simplification: collections were removed, because a collection was a topic.** The concept duplicated `workspaces` exactly — same members, roles, uploads, quota, ingestion, chunking, retrieval and document list — differing only by a hidden flag and by being attachable. So the flag is dropped (migration 0040), `workspace_collections` becomes `workspace_shares`, `collection.*` becomes `sharing.*`, and the `/collections` page, its sidebar entry, its palette destination, the _Shared collections_ rail section and the create-a-collection form are all removed. Any topic can now share its sources into any topic you can edit: the receiving topic's retrieval searches the sharer's chunks, nothing is copied, the borrowed documents stay read-only, and your own access to the sharer is re-checked every turn. Sharing is one level deep — a topic that borrows sources cannot lend them onward, and is told why instead of quietly building a chain retrieval would have to walk (#179). Existing collections simply become topics and keep their sources.
- 🧾 **Diffs are rendered as changes.** A fenced `diff` block in an answer becomes a change view: added and removed lines are distinguishable, each line has a gutter marker, and a "N added · M removed" summary leads the block. Other code blocks are unchanged. Code **execution** was deliberately not built — running model-authored code needs a real sandbox (isolation, limits, egress) and a half-sandbox is a security bug dressed as a feature (#178).
- 🃏 **Structured answers become controls.** An answer containing a JSON block of flashcards or quiz questions now renders as a widget under the answer: cards flip on click and can be added to a deck in one action (choosing the deck when there is one to choose), and quiz options are checked immediately with the reason. The JSON block stays in the transcript, so the answer is still copyable, and unrecognised or malformed blocks are left alone. Card creation goes through the existing API so the study schedule stays correct; quiz answers are deliberately **not** recorded as reviews — a passing self-check is not a spaced recall, and feeding it to FSRS would make the schedule lie (#178).
- 🚫 **Accounts can be disabled, and deleted.** The owner can disable an account (kept data, refused login, **sessions dropped immediately**, API keys refused) or delete it outright, which cascades its topics, sources, chunks, conversations, memberships, sessions, keys, prompts and usage, while messages it wrote elsewhere become unattributed. Login reports a disabled account distinctly from a wrong password, and an owner cannot disable or delete themselves — the one-click way to leave an instance with no administrator (#178).
- 🧾 **API spend is counted.** Calls to the OpenAI-compatible endpoint and `/api/v1/ask` are still not stored as conversations — but their tokens are real, so each call records account, topic, endpoint, model and tokens in `api_usage`, and Usage & cost shows a separate **API** line (calls, tokens, estimate) plus a per-account API column. The block is scoped by the same workspace rule as the chat totals, an account that only drives the API still appears in the report, and a failed insert loses a report line rather than the caller's answer (#178).
- 🗂️ **Message search is indexed.** `messages.content_fts` is now a generated `tsvector` column (`to_tsvector('simple', content)`) with a GIN index, and the palette's search filters and ranks on it — an index scan instead of a `to_tsvector` over every message, which is what "search history" stops being cheap without. The column is generated by Postgres, so it cannot drift from the text and no write path changed; the smoke suite asserts the query plan uses the index (with sequential scans disabled, since a tiny table would otherwise hide the answer) (#82).
- 👁️ **Rail previews.** Hovering (or focusing) a topic or a recent chat in the sidebar opens a card with what is inside: kind, role and source count for a topic; topic, size, last change and **the last answer** for a conversation. The answer is fetched only while the card is open, trimmed to 220 characters and access-checked; the card closes on leave, blur, scroll or Escape and never steals the pointer from the row it annotates (#178).
- 🔔 **Notifications.** The sidebar bell carries an unread count and opens a list of what happened while you were elsewhere: **comments on a topic you can read** (everyone who can read it, minus the author) and **sources that exhausted their indexing retries** (the topic owner, with the reason and a link). Opening the panel marks everything read; every read and clear is scoped to the caller; the bell polls once a minute rather than opening a socket, and the list is capped at 30 with an unread count for the rest (#178).
- 🔌 **An OpenAI-compatible chat endpoint.** `POST /api/v1/chat/completions` accepts the OpenAI request shape, requires a key with the `ask` scope, and answers **grounded** in the topic named by `X-Nexus-Topic` or a `topic:<id>` model — same retrieval and prompt as chat, with the cited sources in a `nexus` extension that standard clients ignore. `stream: true` returns OpenAI-shaped SSE chunks ending in `[DONE]`; a client's `system` message replaces the instance prompt for that call. Workspace access uses the same rule as the rest of the API, a topic must be named explicitly, and nothing is persisted — API traffic is deliberately not a second chat history (and therefore not counted in Usage & cost yet, filed as a follow-up) (#178).
- 🏷️ **Conversations can be tagged.** Up to eight free-form tags per conversation, added from the chat header and shown on the history row and in the `⌘K` palette (so typing a tag finds the chats that carry it). Tags are normalised rather than registered — trimmed, deduplicated case-insensitively, capped at 24 characters — with a GIN index for lookup and no registry to keep in sync; a tag disappears when its last conversation drops it (#178).
- 🔗 **Sources can be shared between topics.** A topic's sources can be shared into another topic without copying them: the receiving topic's retrieval searches the sharer's chunks too, the borrowed documents appear read-only (they belong to the topic they came from), and detaching removes the access. The reader's own access to the sharer is re-checked on every turn, so a revoked membership stops being used. Sharing is one level deep — a topic that borrows sources cannot lend them onward, and is told why (#178, #179).
- 👥 **Usage attributed to the account that asked.** Every message row now records the user who sent it, and the owner sees a **By account** table in Usage & cost (answers, tokens, cost, topics, last active) for the chosen month. Turns stored before attribution existed appear as "unattributed" rather than being guessed at, and attribution never falls back to the workspace owner. Two gaps found while verifying are also fixed: the login limiter is configurable (`AUTH_LOGIN_RATE_LIMIT`, default 10 per 15 minutes) so a test suite or a shared address is not locked out, and `apps/backend/tools/` is typechecked — an undefined variable had reached the smoke script because it was excluded (#178).
- 📊 **Retrieval evaluation against a golden set.** Settings → Search & retrieval keeps, per topic, golden questions with the documents a correct answer must cite. **Run evaluation** retrieves through the same pipeline chat uses and reports Recall@k, MRR and nDCG@k with the previous run's delta and a per-question rank or miss; runs are stored, so a chunking, ranking or embedding change is a comparison rather than an opinion. Metrics are judged on documents (not chunks, which chunker changes rewrite), the set is editor-scoped because a run spends the instance's embedding quota, and it is capped at 100 questions (#178).
- 🔎 **The source behind a citation opens at the cited page.** "Open source" in the evidence drawer shows the document's text grouped by page — the same text the answer was given, assembled from its indexed chunks — and "Open original" serves the stored file from an authenticated route. PDFs, images and textual formats render inline; HTML is served as `text/plain` because a stored page running script on this origin would be stored XSS; other formats download. The response is capped at 400 000 characters and says when it is truncated, and access uses the same workspace rule as every other document read (#178).
- 📄 **A scoped question about a short source is answered from the whole document.** When the named sources fit under the new **whole-document cutoff** (`rag.fullTextMaxChars`, default 50 000 characters, `0` disables), their chunks are assembled in reading order into one full-text source per document and retrieval is skipped — more complete, and cheaper because no query embedding or candidate search happens. The source is labelled **full text** in the answer and **full document** in the evidence drawer; above the cutoff the same question falls back to retrieved passages instead of being truncated (#178).
- 🖥️ **Sessions are listable and revocable.** Access & integrations shows where the account is signed in, with the browser each session was created from, when it was last used, and a "this device" marker; one session can be ended, or every other one at once. The owner also gets an **Accounts** list with live session counts and "sign out everywhere". Sessions record a browser label and IP at sign-in and are touched at most hourly, so "last used" is accurate without a write per request; tokens are never rendered — the API returns an opaque session id only (#178).
- 🧭 **First-run provider setup.** An instance with no usable provider says so on Home (owner only) and opens a three-step wizard: choose a provider, enter the endpoint and key, pick a model, then save and test. `settings.listModels` now accepts draft `{ baseUrl, apiKey }` overrides (owner-only) so an endpoint can be probed **before** saving, and the last step is the probe's own steps — endpoint reachable, credential accepted, model served — rather than a "saved" toast. The wizard writes the same settings keys as the presets, so the panel and the wizard cannot diverge (#178).
- 🔎 **`⌘K` searches inside past answers and questions.** Two or more characters run a full-text query over message bodies across every topic the caller can read (`chat.search`), ranked by relevance with a Postgres-generated excerpt; hits appear under **In messages** and open their conversation. The excerpt is stripped to plain text (no markup is rendered), access uses the same workspace predicate as every other list, and the query is debounced so typing does not search per keystroke. The search is an exact scan — a `messages` full-text index is a filed follow-up, not a hidden cost (#82).
- 💬 **A prompt library with variables.** Named prompts are saved in Settings → Tutor & prompts and appear as `/` commands in the composer; `{{variables}}` are asked for in a small form before insertion, so a prompt is never inserted half-filled. Variables are parsed from the body on read rather than stored, so editing the text cannot leave stale metadata, and a duplicate name for one user is refused with a clear message (#178).
- 📎 **A source can be added from the composer.** The paperclip opens a panel with the two ways in the rail already offers — choose a file, or paste a web page — and both call the same upload and SSRF-guarded ingest paths, so limits and validation are unchanged. The new source is not auto-scoped to the next question: it may still be indexing, and scoping to a document with no passages yet would answer "I don't know" for the wrong reason (#178).
- 🔁 **Every answer is kept per turn.** Regenerating appends a version instead of deleting the previous answer; the footer switches between them (`‹ 2/3 ›`) and `chat.selectAnswer` makes the chosen one current, with the row's content kept as its denormalised copy so existing queries are unchanged (#178).
- 🗒️ **A 👎 can carry a reason.** The vote stores an optional one-line comment and shows it under the answer, so a retrieval change can be judged on more than a count (#178).
- 🗄️ **Archive instead of delete.** A conversation can be archived from the chat header: it leaves the history and recent lists and is restorable from an always-visible Archived section (#178).
- 📖 **Reading comfort is per device.** Text size, reading width and message spacing are separate settings applied before first paint, so a phone and a wide monitor can each be comfortable (#178).

### 🔧 Changed

- 🔐 **Saving a provider key no longer requires a hand-edited `.env`.** Secrets were encrypted under `SETTINGS_SECRET`, so a fresh instance answered "SETTINGS_SECRET is not set" at the moment a user was trying to paste a key — and could not save it at all. The key now resolves from `SETTINGS_SECRET` first (unchanged, and still required when several instances share a database), then `SETTINGS_SECRET_FILE`, and otherwise is generated once at `<UPLOAD_DIR>/.settings-secret` with mode `0600` and created exclusively so two processes cannot both win. The settings panel says which mode is in effect, `.env.example` and SECURITY.md explain that the key must travel with the data, and the only remaining failure is a read-only filesystem, whose error names both remedies. Stored secrets encrypted under a key that no longer exists are still unreadable — the panel asks for re-entry, as before.

- 🔍 **The security scan inspects the tag it runs for** (`:<version>`, not `:latest`) and waits for the image to reach the registry, so a release can no longer be judged by its predecessor's findings; the release publish step updates an existing release instead of failing (#170).
- 🎛️ **The settings page answers "is this connected?" first.** Models & providers opens with the five roles, their resolved endpoints and models, and a per-role probe whose steps say which part failed; the combined chat + embeddings check stays for scripts and the smoke suite (#175).
- 🧭 **The transcript is width-constrained and centred,** with density controlled by the reading-comfort setting instead of a fixed column width (#178).

### 🐛 Fixed

- 🧭 **The compare-models picker is no longer clipped by the composer toolbar.** The toolbar became a horizontal scroll container, which clipped anything absolutely positioned inside it — the model list opened but the composer sat over it and clicks landed on the wrong element. The picker is now portalled and placed from the button's rectangle, the way the rail's menus already are (#186).
- 🧪 **The browser suite matches the new settings layout and title cleaner.** Settings now opens on Models & providers and splits the digest card into its own Notifications section, so the specs pick their section first; the reading-comfort reset is _Reset appearance_; the language switcher lives in Appearance; and conversation titles no longer take the stub's citation-bearing reply as a title, so the happy-path and preview specs look for the question-prefix fallback instead (#186).
- 🔑 **A missing key is no longer reported as the provider's error.** The `.env.example` placeholder was resolved as the effective key and sent, so a remote endpoint answered `401 invalid credential` and the panel blamed the configured key; the placeholder is now ignored, a remote endpoint without a usable key fails before any request, and 401/402/403 are reported as key or plan refusals (#175).
- 🔗 **A provider that serves embeddings from another origin names it.** OpenCode Zen and Zen Go answer chat on `/zen/...` and embeddings on `/inference/...`; routing embeddings to the chat base URL returned 404 and read like a rejected key. The presets write both bases and the failure message gives the URL to paste (#175).
- 🧵 **Stream completion uses the stream's own conversation.** A fork or a switch could leave the render-time conversation behind the stream's, so invalidation targeted the wrong conversation; terminal events now prefer the id the stream reported (#178).

### 🔒 Security

- 🛡️ **`semver` is patched against GHSA-rfgr-cjwv-66j6.** The advisory covers `semver < 7.8.6`, reached only through the job queue (`bullmq`). The override is scoped to `bullmq>semver` rather than lifting every dev-tool `semver` 6, which babel and eslint still expect; `pnpm audit --prod` is clean again.
- 🛡️ **`ws` is patched against GHSA-37g9-w4hg-h9qr.** The advisory covers `ws < 8.23.0`: unbounded automatic pong responses let a peer exhaust memory. The backend's direct dependency moves to `^8.23.0` and the override is recorded in `pnpm-workspace.yaml` (where pnpm v11 reads overrides), which also covers the copy `openai` ships; `pnpm audit --prod` is clean again and the dependency policy still records every direct dependency.

## [0.4.21] - 2026-12-01

A patch release for a defect that should never have shipped: the published backend image could not start.

The container died in the module resolver before it reached its own boot sequence. `@nexus/contracts` is consumed from source — the package's `main` points at `src/index.ts`, and its internal imports are written with `.js` specifiers because that is what a bundler-aware TypeScript setup emits. tsx and vite map those specifiers in development, and Node 22's native type stripping happily executes the `.ts` entry file, but it resolves `./contracts/api-v1.js` literally. No `.js` files existed in that package, because it had no build step: the repository only ever type-checks it. So `node dist/apps/backend/src/index.js` failed immediately with `ERR_MODULE_NOT_FOUND` in the published image, and had done so for at least one release — nothing in CI ran the image, so nothing caught it. The build stage now compiles the contracts package's JavaScript next to its sources before the workspace is copied into the runtime stage; development and tests keep consuming the TypeScript, so no local workflow changes.

The same investigation found the image shipping its development dependencies. The runtime stage copied the build stage's entire pnpm store — the full dependency graph, including `@esbuild/linux-x64`, `cross-spawn` and the test tooling — which is why the image scan reported 12 fixable HIGH/CRITICAL findings in the language layer, the one layer the gate fails on precisely because a merge can fix it. A separate stage now installs a production-only tree from the same lockfile in the same workspace layout, so the symlinks the runtime depends on stay valid while nothing dev-only travels with it. npm is also removed from the runtime image: the container runs `node`, never npm, and npm's own dependency tree inside the base image accounted for eight of those findings, including advisories that no Nexus release could ever resolve.

Verification was done against the built image rather than at the level of the Dockerfile: the entrypoint now reaches `[boot] waiting for database` instead of dying in the resolver, the store contains no `esbuild`, `cross-spawn`, `vitest` or `playwright`, no global npm remains, and `express`, `bullmq`, `pg` and `openai` all resolve. The same failure was reproduced on the previously published `0.4.19` image before the fix, so the defect and its remedy are both demonstrated, not assumed.

### 🐛 Fixed

- 🚑 **The published backend image starts.** `@nexus/contracts` is consumed from source with `.js` specifiers in its internal imports; Node resolves those literally, and the package was never compiled, so the container failed with `ERR_MODULE_NOT_FOUND` before booting. The build stage now emits the package's JavaScript next to its sources for the runtime image, leaving the repository's use of the TypeScript untouched (#167).
- 🧹 **The image no longer ships development dependencies.** The runtime stage copied the build stage's whole pnpm store, which put `@esbuild/linux-x64`, `cross-spawn` and the test tooling inside a production container and produced 12 fixable HIGH/CRITICAL findings in the image scan's language layer. A production-only install now provides the runtime store in the same workspace layout, so the workspace symlinks stay valid (#166).
- 📦 **npm is removed from the runtime image.** The container only runs `node`; npm's bundled dependency tree accounted for eight of those findings, none of which a Nexus release could fix.

### 🧪 Changed

- 🔍 **The image is verified by running it**, not by reading the Dockerfile: the fix was checked by building the image, starting the entrypoint, and inspecting the dependency store and the global npm installation inside the container.

## [0.4.20] - 2026-12-01

A product-correction release in two parts: one feature removed because it was not earning its keep, and one control added because the product was answering a narrower question than people were asking.

The removal is the sidebar's personal folders. They worked — two tables, a router, a tree builder, collapsible groups, a per-topic move menu, a per-device memory of which groups were folded — and they were the wrong shape for the problem. Organising five topics into folders takes longer than reading five topic names, so the folders stayed empty while the rail kept an "unfiled" catch-all under an empty "Learning" group, and a topic with cards due could sit below a folder that had nothing in it. Folders also introduced a second order (manual, per user) beside the one the product already knows (what needs attention), and the two disagreed. The tables, router, tree builder, tests, spec and interface are gone, migration `0027` drops `folders` and `folder_assignments`, and the rail is a flat list of topics with their source counts and a `+` that goes to the gallery where topics are created. Filing decisions are not migrated because they were personal organisation only, and nothing referenced them.

The addition is a plain chat. Every conversation used to retrieve from the topic's documents, and every prompt told the model to answer only from them and cite them — correct for a topic, wrong for the ordinary question a learner asks mid-session ("what is a monad?", "remind me what a p-value is") when the material has nothing on it. **Sources on** keeps the grounded behaviour; switching to **Plain chat** sends `grounded: false`, and the server skips retrieval entirely (no embedding request, no search), emits no source event, stores no sources with the answer, and swaps the system prompt for one without the citation rules that would otherwise make the model cite a list it was never given. The choice is stored on the conversation, so reopening a plain chat stays plain, and the rail marks it `plain` before you open it. Recent conversations now also appear in the rail under your topics, so a chat is reachable without remembering which topic it belonged to.

### 🔒 Security

- 🔎 **The image scan fails only on what a merge can fix.** The weekly Trivy job failed on every fixable HIGH/CRITICAL finding, including OS-layer advisories inside the base image — findings no pull request can resolve, because the remedy is a newer base digest that arrived only when someone remembered to bump it. A permanently red check that nobody can turn green is a check people learn to ignore, so the gate is now split by what a merge can act on: language-layer findings in the image we build fail the job, OS-layer findings are reported to Code Scanning without failing, and the runbook states the triage rule instead of leaving it to interpretation (#149).
- 📌 **Base image digests stay current on their own.** Both images were pinned by digest, which made a scan reproduce and a base bump a one-line reviewable diff — but the pins only moved by hand. `scripts/base-digests.mjs` reads the `FROM` lines, asks the registry for the current digest of each tag and rewrites the pins (unit-tested, with a `--check` mode); a weekly workflow opens a pull request when a digest moved, and a new **Base image digests** CI job fails when the pins drift, so a stale pin is caught in review rather than by a scanner months later.
- 🪲 **cross-spawn pinned past GHSA-ghv9-86vm-4v8m.** A new advisory (command injection on Windows when spawning batch files) affected `cross-spawn@7.0.6`, pulled in by eslint and its plugins; the Dependency audit job failed on it for every pull request. The workspace override pins `>=7.1.0 <8` — the fix is a patch release, and moving a dev tool to a new major to satisfy an advisory buys risk the advisory does not justify (#163).

### ➕ Added

- 💬 **Plain chat beside grounded chat (#158).** A `Sources on` / `Plain chat` switch in the composer area, with the mode shown in the chat header and remembered per conversation. In plain mode the server performs no retrieval at all, returns and persists no sources, and uses a prompt written for an assistant with no documents: it answers from its own knowledge, says when it is unsure, and never invents citations. Grounded chat is unchanged — same retrieval, same prompt, same citations and source panel.
- 🧭 **Recent chats in the rail (#158).** The sidebar now lists recent conversations across every topic you can read (at most twelve), each showing its topic, a `plain` badge when it does not read your sources, and highlighting when it is the conversation on screen. Access uses the same predicate as the topic list, so the list cannot show a conversation from a topic you are not a member of.

### ➖ Removed

- 🗂️ **Personal sidebar folders (#157, reversing #137).** The `folders` router, the `folder_assignments` table, the tree builder and its tests, the per-topic `⋯` move menu, the collapsible groups and the remembered fold state are removed. Migration `0027` drops both tables; topics are untouched by the change, and the rail renders one flat list ordered by the API. See [ADR 0013](docs/decisions/0013-chat-grounding-and-flat-rail.md) for why the feature did not earn its complexity.

### 🐛 Fixed

- 🔑 **An API key with no value can be set from the UI.** The secret field rendered its action button only when a value already existed (`displayValue || decryptionFailed`), so an unset provider key showed "unset" and offered no control at all — the one thing the settings page exists for could only be done by editing the environment. The button is always rendered now, labelled **Set**, **Change** or **Re-enter** from the field's state and disabled while the section is read-only, and an e2e spec sets a key, saves, and checks that the stored value is masked and the button becomes Change (#155).

### 🔧 Changed

- 🎛️ **The rail's `+` creates a topic instead of a folder**, and the account menu, topic list and recent chats share one column order. The icon set loses the folder glyph and gains a book glyph for the grounding switch.
- 🧪 **The suite says what it means.** A backend test pins the prompt split (plain turns carry only the question and ignore supplied sources; grounded turns keep the citation rules and the `<source>` block), and `e2e/plain-chat.spec.ts` proves the browser contract end to end — toggle reaches the server, no source panel appears, `chat.byId` reports `grounded: false`, the stored answer has no sources, the rail badge appears and the mode survives reopening.

## [0.4.19] - 2026-11-29

A security and supply-chain release with one removal behind it. Uploaded files are now parsed in an isolated thread with a real, enforced deadline; every direct dependency has a recorded decision and a CI gate that rejects an unreviewed addition; published images carry a bill of materials and a signed build statement and are scanned weekly; and the one dependency that was larger than its job — LangChain — is gone, replaced by 177 lines we own and test.

No user-facing features change in this release. What changes is what a hostile file can reach, and what a consumer of the images can verify.

### 🔒 Security

- 🧵 **Parsers run in an isolated worker thread, and the deadline actually stops them.** Two defects had one cause: parsing ran inside the API process. The wall clock was enforced with `Promise.race`, so the request returned "Parsing timed out" while the parser kept burning CPU and memory on untrusted bytes — repeatable by any client — and the parser shared an address space with the provider API keys, `AUTH_PASSWORD`, the S3 credentials and the database pool. `parseDocument` now runs the parser in a worker started with `env: {}` and a 1 GB heap cap, and terminates it when the deadline expires. The thread reads the file itself and receives its parser flags explicitly (`parseStoredFile` resolves `vision.enabled`, `vision.ocrEnabled` and `vision.ocrLanguages` in the parent), so a parser never needs the database and therefore never needs credentials. Scope is explicit: audio (STT) and images with vision enabled call a provider an empty environment cannot reach, so those keep the in-process path and are recorded as the remaining gap on #129; PDF, DOCX, PPTX, XLSX, ODT, RTF, EPUB, ZIP, HTML, text, subtitles and images with vision off are isolated.
- 📋 **A recorded decision for every direct dependency, enforced in CI.** `dependency-policy.json` holds one entry for each of the 68 direct dependencies across the four workspace packages: what it does for this product, whether we **own** it (we could write it smaller) or **buy** it (the audited upstream is the safer choice — crypto, parsers, protocols, drivers), the rejected alternative, and which packages use it. `scripts/check-dependencies.mjs` fails on a dependency with no entry, an entry with no dependency, and an entry missing its reason; it also has a `--self-test`, so a checker that cannot fail cannot pass green. The new **Dependency policy** job is a required status check on `main`, and the PR template asks for the decision on the same pull request that adds the dependency.
- 🧾 **Published images are verifiable and scanned.** Both images now publish an SBOM and a `mode=max` provenance attestation; a new **Security scan** workflow runs Trivy against the published images weekly, on every release tag and on demand, uploads SARIF to Code Scanning and fails only on HIGH/CRITICAL findings that have a fix available — an unfixable advisory cannot be resolved by a merge, and failing on it teaches people to ignore the check. Both base images are pinned by digest, so a scan result reproduces and a base bump is a one-line, reviewable diff. Runbook §5 documents verifying an image (`imagetools` for SBOM and provenance, the same Trivy command locally).

### 🔧 Changed

- 📦 **LangChain is gone.** It was installed for a single call site — `RecursiveCharacterTextSplitter` in the ingestion chunker — and brought `@langchain/core` (with OpenTelemetry stubs, the AWS credential/signature packages and `openai` as peers), `js-tiktoken` (21 MB of tokenizer data) and `rxjs` with it. `modules/ingestion/splitter.ts` implements the same contract: separator descent (`\n\n` → `\n` → sentence → clause → word → hard cut), maximal merging, and a bounded overlap that starts at a word boundary so a citation never begins mid-word. Measured on the resolved tree: **10 packages and ~180 MB fewer**, and the lockfile no longer references `langchain`, `@langchain/*` or `js-tiktoken`. The pipeline's cheap ~4-chars/token estimate is kept rather than reintroducing a tokenizer.
- 📐 **The orchestration direction is recorded.** ADR 0012 states that the pipeline — loading, splitting, embedding, retrieval, persistence, scheduling, metrics — stays ours, that no framework is installed "just in case", and that adoption happens when a named trigger fires: durable multi-step pause/resume, core agentic tool use, provider divergence, or evaluation at cohort scale. Candidates are named (LangGraph, the OpenAI SDK's tool calling, LangSmith) so a future decision starts from a shortlist rather than a default.

### 🐛 Fixed

- 🔁 **`automations note.append` asserted too specifically in the smoke suite.** The assertion pinned the document that fired the rule; a re-indexed document legitimately produced the line first. It now asserts the substitution contract (`<name> indexed with <n> chunks`), which is what the feature promises.
- 🧪 **The parser test needed a database once `parseStoredFile` resolved settings.** It now pins the parser options explicitly, so the ingestion suite stays database-free.
- ⚙️ **The first draft of the scan workflow referenced a tag that does not exist** (`trivy-action@0.36.0`; the tag is `v0.36.0`). A workflow triggered only by tags and schedules gets no pull-request run, so a wrong reference would first fail on a release — every `uses:` reference is now validated against its tag before merge.

### 📝 Notes

- 🧪 **Verification:** typecheck, lint (0 warnings), formatting, **392 unit tests**, build, **16/16 Playwright suites**, smoke at **227/227** against real Postgres/Redis with the mock provider (the proof ingestion still works end to end inside the isolated thread, across PDF, EPUB and image paths), `pnpm audit --prod` clean, and the dependency-policy check green with its self-test.
- ⚠️ **Deliberately not included:** audio and vision-enabled image parsing remain in-process (they need provider credentials; closing that needs a deliberate decision about passing keys into the parser), SBOMs are registry attestations rather than separate release assets, the image scan targets `latest` rather than the exact release digest, and base-image digest bumps are still manual. The environment scrub is asserted by construction (`env: {}`) and confirmed with a spike, not by an automated assertion — the thread has no way to report its own environment without a production test seam.

## [0.4.18] - 2026-11-29

Settings stopped being a page and became an information architecture: eleven categories worded as the questions a learner asks, a rail that follows the scroll, and a search box that matches labels, descriptions, keys and whole section concepts. The shell was rebuilt around the same idea — a near-black column with a real account menu, a rail that folds to icons, and one accent used sparingly — so the chrome is quiet and the content is not.

Alongside that came the surfaces the portal was missing: **temporary conversations** that never touch the database, a **model selector with reasoning effort declared by the provider**, a **global notes surface**, **personal folders** for the rail, a **study calendar** that shows what was practised rather than only what is due, **automations** that fire on indexing and note events, a **light theme**, a **usage and cost** view, and owner-only gating for instance settings.

### ✨ Added

- 🧭 **Settings has categories, a rail and search.** Eleven sections worded as decisions rather than modules (Models & providers, Search & retrieval, Tutor & prompts, Vision & OCR, Voice & speech, Language learning, Usage & cost, Files & storage, Background jobs, Access & integrations, Appearance, Branding), each split into cards that state their own sub-question. The rail lists them with counts and tracks the scroll; below `lg` it becomes a chip row. One search box filters labels, descriptions and keys _and_ each section's own concepts, so "queue" finds Background jobs and "webhook" finds Access & integrations even though those sections hold no setting rows. Actions moved into a sticky header with an unsaved-change counter, and the four former cards (API keys, webhooks, storage, queue) became bodies inside the same pattern.
- 📐 **Every section says who it affects.** `scope: 'instance' | 'personal'` is declared once and shown in the header ("THIS INSTANCE" / "THIS DEVICE"); the split exposed that Appearance claimed to be per-device while holding the app name, so Branding is now its own instance section. A test fails if a section is left without a scope.
- 🔒 **Instance settings are owner-only.** Any signed-in member could previously change the provider endpoint, the keys, the upload limit and the queue. Settings mutations now run on an `ownerProcedure` (the local account, which SECURITY.md already defines as the instance owner), `settings.permissions` tells the client what it may do, and a member sees instance sections read-only with "only the instance owner can change these" instead of controls the server would reject.
- ⌨️ **A shortcut table generated from the handlers.** `platform/shortcuts.ts` is the single list the global handler iterates and the Settings page renders, so `Ctrl/⌘ ,` (settings) and `Ctrl/⌘ B` (collapse the rail) cannot drift from what the app does. The modifier label follows the platform.
- 🌗 **A light theme, chosen per device.** Components stopped naming colours for chrome and use semantic tokens (`bg-surface`, `border-line`, `bg-rail`, `bg-popover`); because Tailwind v4 emits `var(--color-zinc-900)` rather than a literal, one `[data-theme='light']` block redefines those tokens and the zinc/nexus/state scales the components already read, flipping every surface coherently. Dark stays the default — a light-OS visitor is not silently handed a redesign — and `system` follows the OS while it is selected. highlight.js ships only a dark stylesheet, so its token colours are restated for light.
- 💬 **Temporary conversations.** A toggle that persists nothing: no conversation row, no message rows, no title call, nothing in History or the export. Retrieval and citations still run, so a temporary chat is private, not ungrounded. This inverts the usual history rule for one mode — with nothing stored, the bounded request history _is_ the transcript (20 turns × 8000 chars) — and `done.messageId` is optional because a temporary answer has no stored id.
- 🎛️ **A model selector, with reasoning effort gated by the provider.** A chip in the composer lists the provider's models with capability badges and writes the choice to the conversation (`conversations.model`, migration 0023), so it survives a reload and does not leak into the next chat. Effort is offered only when the provider declares support — OpenRouter's `supported_parameters`, Ollama's `capabilities`, or a curated table for documented OpenAI families — and `reasoningEffortFor()` returns nothing otherwise, so a compatible server never receives a field it did not advertise. With the mock provider no effort control appears at all.
- 🗒️ **A global notes surface.** `/notes` is the same notes with a cross-topic view: grouped by topic, searchable by body text (in SQL, with `%`/`_` escaped), an editor with 700 ms debounced autosave and an explicit Saving/Saved/Not saved indicator, a Markdown preview through the shared renderer, and a two-step delete. `notes.notes.all` joins each note to its topic and keeps ownership a workspace predicate.
- 🗂️ **Personal folders in the rail.** Filing is per user — a shared topic, a personal place to keep it — so the folder belongs to the user and the assignment is a `(user, workspace)` pair (migration 0024). Folders render as collapsible groups with their topics nested, an unfiled group, a per-topic `⋯` move menu and a per-folder delete; folds are remembered per device, and deleting a folder leaves its topics untouched.
- 🗓️ **A study calendar.** `/calendar` answers what is due and when _and_ what was actually practised: two numbers per day from `card_states.due_at` and `card_reviews.reviewed_at`, bucketed in the caller's IANA zone (validated against `pg_timezone_names`, then `AT TIME ZONE`, so DST and half-hour offsets do not shift a month). The month is a heat map with absolute thresholds, the day panel lists the cards studied with their ratings and time, and a range summary reports reviews, distinct cards, time studied, active days, retention and the busiest topics. Home gains **The week ahead**.
- ⚡ **Automations.** `automations` + `automation_runs` (migration 0025): three triggers (`document.indexed`, `document.failed`, `note.created`) and two actions (`note.append` with `{{title}}`-style templating, `webhook.deliver` with optional HMAC-SHA256 signing). Every firing is a run row with status and detail — including failures and their reason — because a rule that silently does nothing is worse than no rule. Outbound targets are validated at creation through the same guard manual webhooks use, and the runner never propagates an error: indexing succeeding matters more than an automation running.
- 📊 **Usage and cost.** `usage.summary` reports answers, prompt/completion tokens, a per-topic breakdown and a per-day series from what the provider actually reported. Cost appears only when the operator sets the two price settings — no bundled price table, because an out-of-date price per model is a wrong number presented as fact; an unconfigured instance shows "—" and says why.
- 🖥️ **A shell built for reading.** Near-black rail with hairline dividers, stroke icons and a soft active state; **the account menu** (popover with avatar header, Settings, Sign out, keyboard hints and real focus/Escape behaviour) replaced the separate Settings button and inline sign-out; the rail **folds to 56 px** with `Ctrl/⌘ B` and remembers the choice per device; **toasts moved to the bottom right**, where they no longer cover the surface they report on.
- 🎨 **Branding follows the same rule.** The app icon, PWA icons and social card are a matte near-black tile with the braid in the accent colour (regenerated from the SVG masters, cache-buster bumped) instead of the violet gradient, matching the shell; the browser tab title lost its em dash.
- 🧱 **ADR 0011** records the settings information architecture — the frontend owns the categories, one section per decision, a scroll-tracking rail, and search that also matches a section's own concepts — with the rejected alternatives (backend group as the IA, routed sub-pages, accordions, autosave).

### 🔧 Changed

- 🧩 **The settings API grew two procedures** (`settings.permissions`, `usage.summary`) and two settings (`usage.pricePromptPer1k`, `usage.priceCompletionPer1k`), plus seven new triggers for the audit trail and a `usage` settings group.
- 🧪 **The e2e suite now runs on its own database** (`nexus_e2e`), emptied before each run, because the specs target the newest matching row and leftovers from an earlier run in a shared database were indistinguishable from product bugs. The API also logs `[boot] database: host/db`, since a `DATABASE_URL` silently resolving to the development database cost real debugging time.
- ♿ **Study and Language sub-tabs are real tabs** (`role="tab"`, `aria-selected`, named `tablist`), which is also what let the sidebar "Notes" and the Practice "Notes" tab be told apart in tests.

### 🐛 Fixed

- ↔️ **English text inside a right-to-left document was laid out as an RTL run.** The bidi algorithm folds a Latin sentence into the surrounding RTL paragraph, so the full stop moved to the first position and `TTFT: —` became `— :TTFT`. Surfaces that are not translated yet now carry `dir="auto"`, and the shell uses logical spacing (`text-start`, `border-e`, `ms-*`).
- 🗂️ **`AT TIME ZONE $1` with a bound parameter made Postgres reject the query.** The validated zone is injected as a quoted literal instead — safe because it was checked against the database's own timezone list first.
- 🧾 **`db:generate` produced a migration that would have re-added existing columns.** The phase-11a migration was hand-written, so the drizzle snapshot had drifted from both the schema and the real database; migration 0023 carries only the chat columns and the snapshot chain is back in sync — verified by migrating a clean database from zero.
- 🍞 **Toasts covered the page they described** (they were anchored top-centre over the settings toolbar and the calendar summary); they now sit bottom-right.
- 🗓️ **The invite page re-fetched its preview on every language change** and the sidebar's `+` collided with Home's "New topic" in accessible names; both fixed, and the language switch now refuses to shrink and labels each language with its own name.

### 📝 Notes

- 🧪 **Verification:** typecheck, lint (0 warnings), formatting, **382 unit tests**, build, **16/16 Playwright suites**, the smoke suite at **227/227** against real Postgres/Redis with the mock provider, and `pnpm audit --prod` clean.
- ⏳ **Still open, deliberately:** the rail is not yet grouped by scope (Personal / Instance) — scope is a badge per section; `review.due` automations need a scheduler; `document.failed` fires automations but no `tag.add`/`review.schedule` actions exist; embedding-token accounting and budget alerts; attaching a note to a chat as a cited source; manual folder ordering and a rename dialog; and a third dot in the calendar for days with plans but no practice.

## [0.4.17] - 2026-11-29

Nexus is now translatable without shipping a translation. English remains the only catalogue in the repository and the source of truth; any other language is a locale pack an operator drops next to the bundle, validated against the English keys when it loads. A pack that is incomplete falls back to English string by string, so one can be published half-done and keeps working after every future release, and a pack that declares `dir: "rtl"` mirrors the entire document — sidebar, header, tabs, composer — with no code change. With no pack installed the interface is simply English and the switcher is not rendered at all.

The direction work is language-independent and lands now rather than later: the shell uses logical spacing, and every surface that is still English carries an explicit direction so it is not re-ordered by the bidi algorithm inside a right-to-left page.

### ✨ Added

- 🗂️ **User-supplied locale packs.** `locales/index.json` lists `{ code, name, dir }` and `locales/<code>.json` carries the messages with the same keys as `apps/frontend/src/i18n/en.ts`. Packs are fetched at runtime, registered with i18next and applied to `<html lang dir>`. The directory is mounted read-only into the `frontend` container by `docker-compose.prod.yml` (`./locales`), so adding a language needs no rebuild, and it is gitignored: translations are operator data, not product code. A missing manifest is not an error — it means "English only", whether that is a 404 from nginx or a malformed file.
- 🔍 **Validation that reports instead of rejecting.** `validatePack()` flattens both catalogues and returns the strings the pack supplies, the keys it is missing (these fall back to English) and the keys English does not have (warned about in the console, because they are almost always typos and can never be displayed). Non-string and empty leaves are dropped one at a time, so a malformed line costs that line, not the language; a pack that disappears after being remembered leaves the interface in English rather than fetching a 404 forever.
- 🎛️ **A switcher that only exists when there is something to switch to.** The login screen, the invite page and Settings show English plus every installed pack, each labelled in its own script; with no pack installed the control and the Settings language card are not rendered, so there is no dead option in an English-only instance.
- 🧱 **ADR 0010** records the model — one shipped catalogue, packs as user data, direction as a pack field rather than a hardcoded language list, the ordered slice, and the interim `dir="auto"` policy for surfaces that are still English. `nginx.conf` gains a dedicated `/locales/` location (JSON only, `no-cache`, 404 instead of the SPA fallback for a missing pack) and `README.md` documents the three-line install.

### 🔧 Changed

- 🈯 **The shell, login, invite, home dashboard, topic chrome and document list read from the English catalogue.** Sidebar and mobile drawer, header actions, mode tabs and sub-tabs, back link, role badge, source count, stat labels, empty states and loading text hold no interface strings of their own, so a pack has a stable key set to translate.
- 📐 **The shell uses logical utilities** (`text-start`, `border-e`, `ms-*`/`me-*`) instead of `pl-3`/`border-r`/`text-left`, so a right-to-left pack produces the same layout mirrored rather than English spacing around foreign words.
- 🔤 **User- and provider-supplied text is direction-agnostic.** Topic names, conversation titles, document titles and the chat composer carry `dir="auto"`, so an English name inside an RTL page is not re-ordered by the bidi algorithm.

### 🐛 Fixed

- ↔️ **English text inside a right-to-left document was laid out as an RTL run.** The bidi algorithm folds a Latin sentence into the surrounding RTL paragraph, so the full stop moved to the left edge ("Review your due cards…" rendered as ".Review your due cards…"), quoted hints scrambled into `Try: "Summarize…`, and the voice header's `TTFT: —` became `— :TTFT`. Surfaces that are not translated yet — study, language and voice panels, the vision sheet, the share and members dialogs, the chat empty state, the document rows, and every server-provided settings label and hint — now carry `dir="auto"`, which derives direction from the first strong character: left-to-right today, right-to-left by itself once the surface is translated.
- ✂️ **The language switch was clipped on the invite page.** The `inline-flex` group was compressed by its `justify-between` row and cut the second button to a sliver; it now refuses to shrink, and each language is labelled with its own name rather than a single glyph, which was unusable on the screen where someone is trying to sign in.
- ♻️ **The invite page re-fetched its preview on every language change.** The load error was translated inside the fetch effect, which made the current language an unlisted dependency (and the reload pointless); it is stored as a key and translated at render, which also cleared the last lint warning in the workspace.

### 📝 Notes

- 🧪 **Verification:** typecheck, lint (0 warnings), formatting, **333 unit tests**, build, **10/10 Playwright suites** and the smoke suite at **204/204** against real Postgres/Redis with the mock provider; `pnpm audit --prod` clean; `nginx -t` and `docker compose config` valid. 70 screenshots at 1440×900 and 390×844, with six right-to-left captures taken through a gitignored fixture pack — no language ships in the repository.
- ⚠️ **No translation is included, deliberately.** The interface is translatable; which languages exist is decided by whoever runs the instance. Chat, study, language, voice, the settings body and the dialogs are still English strings and render left-to-right inside an RTL shell — extracting and translating them is the next slice of #105.
- ⏳ **Also not included:** a pack management UI or completeness scoring, an account-level (rather than per-device) language preference, a code-based server error contract, locale-aware number and time formatting, and cross-tab synchronisation.

## [0.4.16] - 2026-11-27

The portal now navigates on URLs instead of React state. Every screen — a topic in any of its four modes, a Practice sub-view, a conversation, Settings — has a real address, so a refresh, an installed-app relaunch, a bookmark or a pasted link lands where the learner expects, and Back/Forward walk the history. Conversation links carry only the conversation id, and the topic plus the ownership check are resolved server-side.

### ✨ Added

- 🧭 **Every screen has a URL.** `/topics/:id`, `/topics/:id/practice`, `/topics/:id/practice/review` (and the other Practice sub-views), `/topics/:id/voice`, `/topics/:id/language`, `/conversations/:id`, `/settings` and `/topics` are real addresses. A pure route table converts both ways, and the shell derives the sidebar highlight, the mobile drawer and the public share/invite pages from the same route instead of three hand-rolled pathname regexes.
- 🔗 **Conversations are linkable on their own.** `/conversations/:id` carries only the conversation id: `chat.byId` resolves it to its topic and re-applies the ownership predicate, so a foreign or deleted id is a `404` and the UI explains it instead of opening an empty chat. The sidebar's History list writes that URL when a conversation is opened.
- 📝 **ADR 0009** records the navigation model — one pure route table, `history.pushState` for real Back/Forward, `replaceState` for redirects that must not be returned into, controlled mode props, and conversation links resolved server-side — plus the rejected alternatives (`react-router`, hash routing, state with a sync effect, `/topics/:id/conversations/:id`).
- 🧪 **A deep-link test suite.** Eight route-table unit tests round-trip every route the shell can produce (including a trailing slash, an unknown mode, a sub-view outside Practice and the public tokens), and a Playwright spec reloads a topic deep link, opens `/practice/notes`, checks that mode clicks rewrite the URL, walks Back/Forward, reloads Home and Settings in place, and asserts both unknown-path screens.

### 🐛 Fixed

- ♻️ **A refresh always dropped the learner back on Home.** Navigation lived in React state, so reloading during a review, re-opening the installed app or sharing a link lost the context. The URL is now the source of truth; a mode segment that no longer exists falls back to Learn instead of dead-ending, and the chat page is keyed by topic so a mode switch (or moving between a conversation link and a mode URL) does not remount a running answer.
- 🗂️ **An unknown path rendered a blank page.** `/nope/nowhere` now explains that nothing lives there and offers a way home, and the sidebar/home entry is highlighted correctly for topic and conversation routes.

### 📝 Notes

- 🧪 **Verification:** typecheck, lint, formatting, 320 unit tests, forced build, 8/8 Playwright suites and the smoke suite at **204/204** against real Postgres/Redis with the mock provider; `pnpm audit --prod` clean. 64 screenshots at desktop and mobile, including the deep link before and after a reload and the not-found screen.
- ⏳ **Deliberately not included:** a dedicated cross-topic library mode (the optional half of #106, which stays open), a copy-link affordance in the topic header, URL state for in-session Practice sub-tab switching, and i18n/RTL (#105) which is the next slice.

## [0.4.15] - 2026-11-27

This release makes a shared topic genuinely collaborative and fixes the study model underneath it. Members can discuss a specific note or highlight in place, the owner can see who added, demoted or removed whom, and someone without an account can be invited with a single-use link that creates the account and the membership. Study state moved from the card to the member, so one person's reviews no longer move everybody's due dates, streaks, retention or language level.

The codebase is also now organised by feature instead of by layer. The backend boots from a 12-line entrypoint instead of a 1025-line file, every feature lives in one module folder, the environment is validated once at boot, and the 1435-line contract package is split by domain. The frontend keeps its two biggest components from owning a third of the code, and the repository has a written architecture, runbooks and an enforced boundary rule. Routes, payloads and screens are unchanged by that restructuring.

### 🔧 Changed

- 🧱 **The composition root is split.** `index.ts` (1025 lines) became a 12-line entrypoint; `main.ts` owns process concerns (database wait, migrations, local account, servers, shutdown), `http/app.ts` builds the Express application without I/O, and eight `http/rest/*.routes.ts` files carry the REST surfaces (auth, upload, ingest, media, archive, share, export, ops). The app can now be constructed in a test without opening a socket.
- 🧩 **The backend is a modular monolith.** 152 files moved: fourteen modules (`workspaces`, `documents`, `ingestion`, `retrieval`, `chat`, `study`, `language`, `voice`, `vision`, `settings`, `api-keys`, `webhooks`, `dashboard`, `pack`) each hold their router, services, tests and parsers; `platform/` holds config, auth, storage, queue, observability and errors; `shared/` holds DTO mapping, upload paths, multer and sanitising. The old flat `services/`, `routers/`, `middleware/`, `utils/`, `queues/`, `routes/`, `types/` and `domain-packs/` directories are gone.
- ⚙️ **Configuration is validated once.** `platform/config.ts` parses the environment with zod, applies defaults, exposes typed `config`, and refuses to boot with every invalid key listed. `AUTH_PASSWORD`, `ALLOW_REGISTRATION`, `AUTH_COOKIE_SECURE`, `LOCAL_USER_EMAIL`, `PORT` and `FRONTEND_ORIGIN` are read from it; five unit tests pin the defaults and the failure messages.
- 🗃️ **The database schema is split by module.** The 829-line `db/schema.ts` became `db/schema/{auth,workspaces,documents,chat,study,language,voice,settings,enums,types}.ts` re-exported from a barrel, and the whole data layer moved to `platform/db/`. `drizzle-kit generate` reports no schema changes, so migrations and snapshots are untouched.
- 🧾 **One REST error contract.** `platform/errors.ts` defines the `{ error }` body, `ApiError` and `sendApiError(res, err)`, replacing four hand-rolled copies of the mapping; wording and statuses are unchanged.
- 🧠 **The worker is named as an entrypoint.** `src/workers/embedding.worker.ts` became `src/entrypoints/worker.ts` beside the API entrypoint, with scripts, smoke suite, e2e server, compose command and Dockerfile following.
- 🖥️ **Two frontend god-components are gone.** `ChatPanel` went from 1570 to 1206 lines with `types`, `utils`, `icons`, `SourcesPanel` and `RetrievalInspector` extracted; `StudyPanel` went from 1289 to 130 lines with `Dashboard`, `ReviewSession`, `Decks`, `Quizzes` (and `QuizRunner`), `Artifacts`, `Notes` and `constants` extracted. One shared lazy Markdown wrapper replaces the two copies.
- 🧭 **The frontend has an app shell and a platform layer.** `src/app/` holds `App` and `main` (and `index.html` points at it), `src/platform/` holds the tRPC client, session invalidation and the offline queue, and `use-review-sync` moved into the study feature. `upload/` became `documents/` and `share/` became `sharing/`.
- 🧰 **Presentation primitives exist.** `src/ui/{Button,Field,Panel}` carry the loading state, hint/error/`aria-invalid` and the card surface; the login screen uses them, and its local field classes and duplicated submit markup are gone.
- 📦 **The contract package is split and renamed.** `packages/shared-types` (`@nexus/shared-types`, 1435 lines in one file) is now `packages/contracts` (`@nexus/contracts`) with eighteen domain files behind a 19-line barrel; cross-domain references are explicit imports.
- 🏷️ **Naming follows one legend.** `LoginScreen` → `LoginPage`, `PortalNav` → `Sidebar`, `MicButton` → `MicControl`, and the `packs` namespace became `pack`, so module, folder and tRPC namespace share one singular domain noun.
- 🛠️ **The CLI is separated from the harness.** `src/cli/{cli,mcp,backup,storage-selftest}.ts` are typechecked, linted and compiled into the image; `tools/{smoke,load-test,mock-openai}.ts` stay development-only.
- 👥 **The Members dialog now manages three things instead of one.** It lists members with their roles, adds an existing account, invites a new one (with the one-time link state when no mail server is configured), lists pending invitations with a revoke action, and shows the recent membership activity to the owner.
- 🗂️ **Discussion lives where the material is.** Both the notes and the highlights lists carry a comment badge, and a thread expands under the row it belongs to instead of opening a separate view.
- 🗃️ **Scheduling moved off the card.** The FSRS columns left `flashcards` for `card_states(user_id, card_id)`; `suspended` stays on the card because it is an editorial decision, and a missing state row means "new card, due now" so browsing a shared deck writes nothing.

### ✨ Added

- 📐 **ADR 0006** records the modular-monolith boundaries, the naming legend, the entrypoints and the single configuration source; the ADR index links it.
- 🚧 **Boundaries are enforced by lint.** A module cannot import another module's router or tests, and `src/ui` cannot import `src/features`. A probe import is rejected in CI.
- 🧪 **A frontend component-test harness.** Vitest + Testing Library (jsdom, jest-dom, user-event) with 12 tests covering the button, the field, chat formatting and the login flow (tabs, success, mapped 401 with cleared password, closed-instance hint). `pnpm test` now runs 291 tests across three packages.
- 📚 **Architecture, runbook and API documentation.** `docs/architecture/` (processes, module map, every request path, feature recipe), `docs/runbooks/` (restore, rotate each secret, stuck queue, health), `docs/api/` (REST v1 scopes, routes, curl examples) — linked from the README.
- 🚀 **`pnpm release:prepare <version>`** verifies the changelog section, bumps all four package versions, supports `--dry-run`, and prints the tag commands without committing or pushing.
- 🧾 **CONTRIBUTING documents branch prefixes** (`feat/ fix/ refactor/ docs/ chore/ ci/ release/`) and the full commit-type vocabulary, and every package declares `engines.node >= 22`.
- 💬 **Comments on notes and highlights.** Any member can discuss a specific note or highlight in place: each comment carries its author and time, the notes panel shows a comment count on every row, and a thread expands inline. Readers can post (a comment changes no material); only the author edits, and the author or the topic owner can delete. The anchor is resolved inside the caller's workspace before anything is stored, so a guessed id from another topic is a `404`.
- 🧾 **An append-only membership audit log.** Adding a member, changing a role, removing someone, and creating, revoking or accepting an invitation each write one row to `workspace_audit_events` — inside the same transaction as the change. Postgres itself rejects updates and any delete except the cascade that removes a deleted topic, and actor/target labels are captured as text at write time so deleting an account never rewrites history. Owners read the recent activity in the Members dialog; editors and readers get `403`.
- ✉️ **Email invitations for people who have no account yet.** The Members dialog can invite an address: a single-use `/invite/nxi_…` link (7 days by default, 1–30 configurable) creates the account, adds the membership with the invited role and signs the person in. Pending invitations are listed and revocable, a replay returns `409`, a revoked link `410`, and at most one invitation per address can be pending. Mail is optional: with `SMTP_URL` unset the one-time link is shown to the owner for manual hand-over, and with SMTP configured it is emailed and never returned by the API. New settings: `SMTP_URL`, `MAIL_FROM`, `APP_BASE_URL`, `INVITE_TTL_DAYS`.
- 📅 **Per-member study state.** Flashcards keep the shared content (deck, front, back, source and the shared `suspended` flag) while FSRS scheduling moved to `card_states(user_id, card_id)` and reviews are attributed with a `NOT NULL` `card_reviews.user_id`. Due lists, interval previews, deck counts, the cross-topic dashboard, progress numbers, streaks, retention and the "still due" counter are computed from the caller's own state, and the CEFR reading/writing/listening/speaking aggregates filter on the caller, so a shared topic no longer blends one member's practice into another's progress view.
- 📝 **ADR 0007 and ADR 0008** record the collaboration model (why comments hang off `(kind, id)`, why the audit log stores labels instead of foreign keys, why an invitation may create an account) and the per-member scheduling split with its migration rule.
- 🧪 **Tests for every new behaviour.** Nine unit tests for the invitation lifecycle and token shape, three pinning the per-member card projection, three for request-log token redaction, four for the mail and invitation configuration, and five component tests for the invite page. The smoke suite gained twelve checks covering the comment permission matrix and counts, per-member scheduling, progress/CEFR/dashboard, the audit actions and the invite create/preview/accept/replay/revoke/list flow.

### 🐛 Fixed

- 🧭 **A feature used to span two layers.** Adding a capability meant touching `routers/`, `services/`, `middleware/` and sometimes `utils/`; it is now one module folder, with the boundary written down and linted.
- 🧱 **A typo in an environment variable failed at request time.** It now fails the boot with a list of invalid keys; an empty `AUTH_PASSWORD` still means "auth disabled".
- 🧪 **The UI had no tests below Playwright.** The login flow, the primitives and the chat formatting helpers are covered by unit tests, so a regression fails in seconds rather than in a browser run.
- 🔁 **The release version could drift.** Four `package.json` files were bumped by hand and a tag could be pushed without its changelog section; the release script now refuses both.
- 🧹 **The smoke harness was never typechecked and the CLI was never built.** The CLI is compiled and typechecked with the API; the harness remains intentionally excluded and is documented as such.
- 🙈 **A shared topic leaked study state between members.** Scheduling lived on the card row, so any member's review rescheduled everyone, one member's suspend hid the card for the whole workspace, and the dashboard, retention, streak and CEFR figures blended every member's answers. Fixed by the `card_states` split, attributed reviews and per-caller filters in every study, dashboard and language query. A two-member smoke scenario pins it: the owner's `good` review leaves the co-member's card new and due, and the card ends with exactly one state row per member.
- 🪵 **Share and invitation tokens were written to the access log.** Request logging now masks the token segment of `/api/share/nxs_…` and `/api/invites/nxi_…` URLs, so a capability that lives in the URL cannot be replayed by anyone who can read logs.
- 🧷 **The append-only audit log conflicted with deleting an account or a topic.** The first design used `ON DELETE SET NULL` foreign keys, which Postgres implements as an `UPDATE` that the trigger rightly refuses, so deleting a user failed; and a blanket "no delete" trigger blocked the workspace cascade. Actor and target labels are now stored as text (no foreign keys) and the trigger rejects a delete only while the topic still exists, so history is immutable, accounts delete cleanly and deleting a topic still removes its history.
- ⏱️ **A freshly created card could be hidden from the due list.** The first per-member predicate compared `COALESCE(due_at, now())` against a client timestamp, which could place a new card a fraction of a second in the future; it is now `due_at IS NULL OR due_at <= now()`.
- 🔁 **Two simultaneous invitation accepts could both succeed.** The invitation is claimed with a conditional `UPDATE … WHERE accepted_at IS NULL` inside the transaction that adds the membership, so the loser gets `409` and nothing is granted.

### 📝 Notes

- 🧪 **Verification:** typecheck, lint, formatting, 312 unit tests, forced build, 6/6 Playwright suites, the integration smoke suite at **202/202** against real Postgres/Redis with the mock provider, and `pnpm audit --prod` clean. Migration 0022 was applied to the live database and the append-only trigger asserted by attempting an `UPDATE`.
- ⏳ **Deliberately not included:** comment notifications and mentions (#125), audit export and a retention policy (#126), "sign in to accept" for an address that already has an account (#124), i18n and an RTL locale (#105), deep links and a dedicated library mode (#106), OpenAPI generation from the contract schemas, typing the JS smoke harness, and merging `quiz`/`artifacts`/`notes` into the `study` namespace (they are documented as sanctioned sub-namespaces).
- 🗃️ **Migration `0022_phase11_collaboration` moves existing scheduling to the topic creator.** On a topic that already had several members, the pre-split review history is attributed to the creator (the only member whose reviews produced it under the old model) rather than dropped. The copy runs before the FSRS columns leave `flashcards`, and `card_reviews.user_id` is backfilled before it becomes `NOT NULL`.
- 🔑 **Invitation acceptance bypasses `ALLOW_REGISTRATION` on purpose.** An explicit invitation from an owner is a narrower permission than open sign-up; an invited address that already has an account must supply that account's password, which proves mailbox ownership before the membership is granted.
- 🚪 **On an instance without `AUTH_PASSWORD` every request is the local owner**, so invitations only become useful once authentication is enabled.

## [0.4.14] - 2026-11-11

Nexus has an identity of its own. The mark is a **braid** — two strands woven with an over-and-under that alternates at each crossing — because the product takes many sources and weaves them into one grounded answer. The wordmark is lowercase **nexus** set tight and heavy in Inter Tight ExtraBold and closed by a single violet **point**. Every surface that carries the name now comes from one set of SVG masters: the sidebar, the mobile header, the login screen, the tab icon, the installable PWA, the repository page and the social card. The login screen was rebuilt at the same time so a self-hosted instance offers sign-in and registration plainly, tells a first-time visitor which account to use, and explains itself when registration is closed.

### ✨ Added

- 🧵 **The braid mark.** Two sampled-cosine strands on a 32-unit grid, a 3.45-unit round-capped stroke, crossing at two points with an **alternating** over/under: the front strand is cut at the first crossing, the back strand at the second. The gaps are geometry rather than a painted background, so the mark sits on any colour, and the silhouette survives 16 px because the strands merge into one woven band instead of dissolving.
- 🔤 **A wordmark in outlines.** "nexus" in Inter Tight ExtraBold at −4.5 % tracking, converted to paths and committed, so no webfont is requested at runtime and no font can silently substitute. The braid is scaled so its ink matches the wordmark's x-height, which is why the lockup reads as one line rather than a symbol glued to a label.
- 🟣 **The violet point.** A 20-unit circle sits 8 units after the last glyph, on the baseline, carrying the violet gradient. It is the smallest accent that still reads as deliberate, and it gives the interface one reusable accent colour that is not the mark.
- 🧩 **Fourteen SVG masters** in `assets/brand/`: the mark in colour, brand and monochrome; horizontal and stacked lockups in light, inverse and one-ink cuts; the wordmark with its point; a rounded app tile; a favicon tile; a full-bleed maskable tile; and a 1280×640 social card.
- 🛠️ **`pnpm brand:assets`.** Renders the raster assets from the masters with the Chromium the frontend's Playwright dependency already installs, validates every PNG's dimensions and colour type, assembles a real `/favicon.ico` from the 32 px PNG, copies the favicon master and fails when `manifest.webmanifest` references a missing file. Two runs produce byte-identical output.
- 🖼️ **A complete tab-icon set.** An SVG favicon, a 32 px PNG fallback and a 32×32 ICO for browsers that request `/favicon.ico` directly, all cache-busted with `?v=` so an installed icon cannot outlive a rebrand.
- 📖 **A brand kit** in `docs/brand/BRAND.md`: construction and clear space, minimum sizes, the violet and neutral palette with the approved gradients, lockup rules, icon and safe-zone rules, the do/don't list, voice and tone, regeneration steps and the Inter OFL attribution.
- 🗄️ **ADR 0005** records the identity decision and the alternatives rejected while exploring — an "N" monogram with node terminals, hub-and-spoke graphs, a lens and an aperture, an orb, a card stack, a portal arch, a marker underline, a prism and a spark — each because it read as category furniture, lost detail below 48 px, or competed with the wordmark. `docs/decisions/README.md` indexes all five records.
- 🔐 **A login screen that offers the whole surface.** When `ALLOW_REGISTRATION=true` it shows **Sign in / Create account** tabs; on a closed instance it names the local account and fills it in one click; password reveal, Caps Lock warning, an 8-character hint, busy states and specific errors replace the old single-button form.
- 🧾 **`localEmail` on `/api/auth/config`.** The login screen learns which account to suggest, exposed only when authentication is on and registration is off (withheld when registration is open, `null` in no-auth mode).

### 🔧 Changed

- 🖥️ **The app wears the braid.** Sidebar (36×18), mobile header (32×16) and the login tile use the mark, sized by width because the braid is a wide mark; `NexusLogo` crops its viewBox to the braid's ink box so the UI does not waste 60 % of the height on padding.
- 🏷️ **Page identity matches the product.** The title is "Nexus — grounded learning workspace" instead of "Nexus - AI RAG Workspace", the description and Open Graph/Twitter metadata describe the learning portal, and the PWA manifest carries the new name, icon set and versioned URLs.
- 📚 **The README opens like a product page,** with a centred dark/light lockup, the tagline, badges, and a Documentation table that links the mission, brand kit, ADRs, security policy, contribution guide and changelog.
- 🔑 **The sign-in surface is documented where people look.** `.env.example` has one "Sign-in and the admin account" block with `LOCAL_USER_EMAIL`, `AUTH_PASSWORD`, `AUTH_COOKIE_SECURE`, `SESSION_TTL_DAYS` and `ALLOW_REGISTRATION` as visible defaults, and states that there is no separate admin login — the local account is the instance owner.
- 🧪 **The smoke suite asserts the login contract.** Two checks cover the closed-instance hint and its absence in no-auth mode, so a refactor cannot quietly leak or drop it.
- 🧹 **The repository is cleaned of regenerable weight.** Turbo caches, build output, Playwright reports, runtime upload fixtures and ~90 MB of stale phase screenshots were removed, a redundant `.gitignore` entry dropped, and the contribution guide's smoke command corrected to the stub environment it actually needs.

### 🐛 Fixed

- 🖼️ **The install icon was a placeholder.** The PWA shipped a generic node triangle that contained nothing that said "Nexus"; the 192/512 icons are now rendered from the tile master, with a distinct maskable icon inside the 80 % safe circle and an opaque 180 px Apple touch icon.
- 🌗 **There was no favicon and no tab-quality icon.** Browsers fell back to a blurred PNG scaled from 192 px; the app now serves an SVG favicon, a 32 px PNG and an ICO, and the tab icon no longer survives a rebrand by cache.
- ♻️ **Existing installations would have kept the old icon.** The service worker prerendered both icons into a shell cache whose name never changed, so unchanged worker bytes meant a stale icon forever; the cache version is bumped (v4) so the new assets are fetched on the next visit.
- 🔓 **The login page only ever offered one mode.** "Create account" was invisible unless `ALLOW_REGISTRATION=true`, nothing explained that registration was closed, and nothing told a first-time visitor which email to use; the page now shows both modes when available, names the local account when closed, and explains how an owner can open registration.
- 💬 **Login errors were raw API strings.** They are now mapped to actionable copy (`401` → "That email and password do not match.", `429` → "Too many attempts — wait a minute and try again.", network → "Could not reach the server. Is the API running?"), and a rejected password is cleared instead of left in the field.
- 🧪 **Nothing guarded the brand assets.** The PWA end-to-end spec now asserts a dedicated maskable icon is declared, every manifest icon is served, and the favicon is served as `image/svg+xml`.
- 🧹 **The contribution guide's smoke command could not run as written** — it lacked the stub's `OPENAI_BASE_URL`/empty-key environment, so a fresh contributor got "No embedding provider configured"; it also now points at a clean database and a separate Redis database, because stale BullMQ jobs from earlier runs leave documents stuck in `processing`.

### 📝 Notes

- 🧪 **Verification:** typecheck, lint, format and build clean; 266 backend and 6 shared-types unit tests; 6/6 Playwright suites; 58 visual captures plus the login screen in its open, register, closed and error states, desktop and mobile; the integration smoke suite at 175/176 on a clean database with the auth contract checks passing. `pnpm audit` still reports one pre-existing moderate advisory in eslint's dependency tree (tracked in #115) — this change adds no dependencies.
- ⚠️ **The GitHub social preview is a manual step.** Upload `assets/brand/nexus-social-card.png` under Settings → Social preview; GitHub exposes no API for it, and the repository avatar is manual too.
- 🧷 **Two known issues were filed while working, not fixed here:** the `minimatch` advisory behind the failing audit gate (#115) and an environment-dependent `settings.update` smoke assertion (#116).
- ⏳ **Deliberately deferred:** a `favicon.ico` redesign beyond the 32 px entry, raster lockup exports for tools that cannot render SVG, curated README screenshots, and any interface-wide typography change — the app keeps the system sans stack and only the logo is typeset.

## [0.4.13] - 2026-10-25

Topics are now genuinely shared. Workspace memberships with reader/editor/owner roles replace "only the creator can touch this", every workspace-scoped query resolves the caller's membership before it runs, and the Members dialog lets an owner add people by email, change roles or revoke access. Account creation is opt-in, so a self-hosted deployment can stay single-user or open registration and build a small study group.

### ✨ Added

- 👥 **Workspace memberships and roles (L-13).** `workspace_members` (migration 0021) stores a role per user per workspace; every existing workspace is backfilled with its creator as owner. **Reader** can browse, chat, ask and practise; **Editor** can add/remove sources, generate cards/quizzes/notes and export; **Owner** (the creator) manages members, share links and deletion. The creator is always an owner and cannot be demoted or removed.
- 🧑‍🤝‍🧑 **A Members dialog.** The topic header shows the caller's role and opens a member list; owners add an existing account by email as reader or editor, change roles and remove people, while other members see the list read-only. Removal takes effect on the next request.
- 🔐 **Opt-in registration.** `ALLOW_REGISTRATION=true` (with `AUTH_PASSWORD` set) enables `POST /api/auth/register` and a **Create account** option on the login screen, with scrypt-hashed passwords and the same login rate limit. Registered accounts have no access to any topic until an owner adds them.
- 🛡️ **Membership-aware UI.** Topic headers show Owner/Editor/Read only, the Share and Delete actions are owner-only, readers lose the upload dropzone and the delete/retry/generate controls in the library, and shared topics appear in Home, Topics and the sidebar with their role.
- 🔌 **Role metadata for clients.** `workspace.list` and the REST `/api/v1/workspaces` payload expose the caller's role and topic metadata, and `members.list/add/updateRole/remove` are session-only.

### 🔧 Changed

- 🔎 **Every workspace query resolves membership.** The routers' ownership helpers and the inline ownership joins now use a shared `workspaceAccessPredicate`/`assertWorkspaceAccess` pair (creator or member), and resource lookups (documents, decks, cards, notes, quizzes, artifacts, conversations) join through the workspace before any mutation. Readers get `403` on writes; non-members get `404`.
- 📚 **The library rail and study tools follow the role.** Uploads, delete/retry/card generation and export are hidden or rejected for readers; review and chat remain available so a shared topic is still a learning space.
- 🧾 **Backups and share links stay owner/editor territory.** Zip export requires editor, share-link management requires owner, and the public share link remains a read-only capability endpoint with no membership involved.

### 🔒 Security

- 🧱 **Server-side role enforcement, not UI-only.** Access is resolved from `workspace_members` (creator fallback) on every request; the UI gating mirrors it but is never the boundary. Resource-id routes resolve the owning workspace, so an id from another topic cannot be used as a shortcut.
- 🕵️ **No workspace probing.** A missing membership and a missing workspace both return `404`; an existing membership without the required role returns `403`, so role names are only revealed to people already inside the topic.
- 👑 **The owner cannot be locked out.** The creator is treated as owner even without a membership row, cannot be removed or demoted, and owner-only operations (member management, share links, deletion, workspace settings) are checked independently of the editor role.
- 🔑 **Registration cannot escalate.** New accounts start with zero memberships, the endpoint is disabled by default, requires authentication to be enabled, validates email/password, hashes with scrypt and shares the login rate limiter; there is no self-service way to join a workspace except being added by its owner.
- 🧾 **Membership changes are auditable through the returned DTOs** (email, role, created date) and removal is immediate; the UI exposes the current role on the topic header.

### 🐛 Fixed

- 🚪 **A shared topic used to be unusable by anyone but its creator.** Inline `workspaces.user_id` checks meant every read and write returned `404` for a member; those checks now resolve membership and role, so a shared topic behaves like a normal topic for readers and editors.
- 👁️ **The UI had no concept of a non-owner.** There was no way to add a collaborator, no role display and no way to revoke access; the Members dialog and role-gated actions cover those gaps.
- 🧪 **Multi-user behaviour is now covered end to end in the smoke suite** (a second account signs in, is added as reader, cannot upload/delete, is promoted to editor, can upload, still cannot delete the workspace, and loses access when removed), so the access boundary is exercised on every run.

### 📝 Notes

- 🧪 **Verification:** 266 unit tests, smoke **174/174** (including the ten new membership/role checks against the auth-mode instance), **6/6** Playwright suites (single-user paths still pass, roles resolve to owner), and **58** visual captures including the Members dialog and the role badge; `typecheck`, `lint`, `format:check`, `build` and `pnpm audit` are clean.
- 🗄️ **Migration 0021** adds the role enum and `workspace_members` and backfills every existing workspace's creator as owner; no other table changes.
- ⏳ **Deliberately deferred:** email invitations and notifications (accounts must already exist), per-conversation or per-artifact sharing, comments, an audit log of membership changes, SSO/OIDC, and workspace-level settings ownership (app settings remain per deployment). Memberships use the existing `workspaces.user_id` as the immutable creator; ownership transfer is not implemented.
- 🧷 **Shared study state:** decks, cards, quizzes, notes and conversations are shared with the topic, so an editor's changes are visible to all members and a reader's reviews affect the shared deck schedule; per-member study state would need a schema change.

## [0.4.12] - 2026-10-25

Learning a new subject now starts from a curated pack. The Topics gallery ships five first-party domain packs (Spanish A1, Python foundations, reading a painting, cell biology, music theory); installing one creates a complete topic with a plan, a starter deck, starter questions and a welcome conversation — all editable, because a pack is a starting point, not a separate product.

### ✨ Added

- 🎒 **Five first-party domain packs (L-14).** Each pack bundles a persona suggestion, a short plan, three starter questions and a starter flashcard deck: Spanish for beginners (A1), Python foundations, How to read a painting, Cell biology essentials and Music theory basics. They are static, reviewed content compiled into the backend — no remote downloads, no code execution.
- 🗂️ **A pack gallery on the Topics page.** Each card shows the domain, description, deck size and plan length with **Install pack**; once installed it becomes **Open topic**, pointing at the workspace that already holds it, so a pack cannot be installed twice by accident.
- 🧭 **Installation creates a real topic.** The installer writes the lesson plan as an editable note (`Practice → Notes`), creates a starter deck whose cards are due immediately (`Practice → Decks`), opens a "Start here" conversation summarising the plan and how to practise, and stores the pack metadata (icon, persona suggestion, plan, starter prompts) on the workspace.
- 💬 **Starter questions in the chat.** Pack topics show a "Try asking" strip above the conversation with the pack's three questions; clicking one copies it for the composer, so the first session has a concrete next action.
- 🏷️ **Pack identity in the UI.** The topic header shows the pack icon and the plan/help text points to the notes; workspace DTOs and the REST `/api/v1/workspaces` payload carry the metadata for clients.

### 🔧 Changed

- 🗃️ **Workspaces gained optional metadata.** Migration 0020 adds `workspaces.metadata` (JSONB) for `packId`, `icon`, `personaId`, starter prompts and plan; ordinary topics leave it null, and the existing workspace payloads include it without changing any other field.
- 🧩 **Topics remain the single object.** Installing a pack creates a normal workspace with a note, deck, conversation and cards rather than a parallel "course" entity, so everything stays editable with the existing study, chat and library tools.
- 📚 **Documentation** describes the packs and their contents and states explicitly that they are starting points.

### 🔒 Security

- 🧱 **Packs are inert content.** Installing a pack only writes rows the caller owns (workspace, deck, cards, note, conversation); it cannot execute code, contact the network or read another user's data, and pack content is shipped in the repository rather than fetched at runtime.
- 🧾 **No new authorization surface.** `packs.list` and `packs.install` are protected procedures scoped to the signed-in user; installation reuses the same workspace ownership rules as manual creation.
- 📦 **`qs` advisory closed (GHSA-6pq8-jhm2-2vcw).** `qs.stringify` with `arrayFormat: 'comma'` could throw an uncaught `TypeError` on array elements with a non-callable own `toString`, a denial-of-service vector reachable through Express query parsing; the workspace override now requires `qs >= 6.16.1` (previously >= 6.16.0, which admitted the vulnerable 6.16.0). `pnpm audit` is back to zero.

### 🐛 Fixed

- 🧭 **New learners faced an empty topic after creating one** with no idea what to do first; a pack now provides a plan, questions and due cards from the first minute.
- 🧪 **The visual harness could not re-install a pack on a reused database** because the pack showed "Open topic"; the harness now removes the previous pack topic first, and the Playwright pack suite does the same so runs are repeatable.

### 📝 Notes

- 🧪 **Verification:** 266 unit tests, smoke **164/164** (packs list shape, install metadata, starter deck with ≥5 cards, plan note, welcome conversation; plus all prior checks), **6/6** Playwright suites including a pack-install flow that opens the plan in Notes and the deck in Decks, and **57** visual captures including the gallery and an installed pack topic. `typecheck`, `lint`, `format:check`, `build`, `pnpm audit` and `pnpm peers check` are clean.
- 🗄️ **Migration 0020** adds the nullable `workspaces.metadata` column; existing topics are unaffected.
- ⏳ **Deliberately deferred:** user-authored/importable packs, pack versioning and updates, pack-specific retrieval profiles, more domains (history, maths, law, music OMR), and the remaining collaboration work (memberships/roles, comments, audit log) and i18n.
- 🧷 **Pack content is intentionally small.** Each starter deck has 5–6 cards and the plans have 5–7 steps; they are seeds for the learner's own sources and questions, not a replacement for a full curriculum.

## [0.4.11] - 2026-10-25

Nexus is now a learning portal rather than a document chat tool. The app opens on a universal dashboard, topics replace workspaces as the primary object, and every topic is organised around four ways to learn: Learn, Practice, Voice and Language. The underlying features are the same ones from the previous phases — the rewrite is the navigation, the framing and the dashboard that makes them feel like a course, not a file manager.

### ✨ Added

- 🏠 **Universal learning dashboard.** Home aggregates everything the learner owns: topics, sources, cards due now, reviews completed today and words ingested, a "Continue learning" grid with due badges, a suggested next step (the topic with the most due cards), suggested activities (ask, make flashcards, take a quiz, practise a language) and the most recently added sources. Backed by one new `dashboard.overview` endpoint instead of N per-workspace calls.
- 🗂️ **Topics as the primary object.** A `Topics` gallery lists every learning space with its source count and due work, searchable, with inline creation (name plus an optional learning goal) and backup import. The sidebar keeps a quick topic list, so switching subjects is one click from anywhere.
- 🧭 **Topic page with four learning modes.** Each topic has **Learn** (grounded chat plus a Sources rail for uploads, URLs and the library), **Practice** (study dashboard, flashcards, quizzes, studio artifacts and notes), **Voice** (push-to-talk tutor) and **Language** (vocabulary, dictation, pronunciation, CEFR progress), with Share, Export, re-index and Delete in the topic header.
- 📊 **A dashboard aggregate with real numbers.** `dashboard.overview` returns per-topic source/due/processing counts, total documents, due cards, reviews today, words ingested and the six most recent documents, so the portal can answer "what should I do now?" without a round-trip per topic.
- 📱 **A responsive shell.** Sidebar navigation on desktop, an off-canvas drawer and compact header on mobile, and an accessible learning-modes navigation (`aria-label="Learning modes"`) on every topic.

### 🔧 Changed

- 🧱 **Workspaces are presented as topics throughout the shell** (the API and database keep the workspace name, so integrations and existing data are unaffected). Creating a topic opens it directly; the old "select or create a workspace" empty state is gone.
- 💬 **Chat and sources no longer compete for the main column.** The Sources rail (upload, URL import, document cards, trash) lives on the Learn mode; Practice, Voice and Language get the full width.
- ⏳ **Chat stays mounted across mode switches**, so a streamed answer or an in-flight request survives moving to Practice and back.
- 🧪 **Test suites and the visual harness were retargeted** to the new navigation and wording (create topic, Learn/Practice/Voice/Language, dashboard first), rather than papering over the change with compatibility labels.
- 📝 **Documentation** now leads with the portal model: a new "learning portal" section, a decision record (ADR 0004) for the shell, and refreshed feature copy.

### 🔒 Security

- 🔐 **The rewrite changes no authorization surface.** Every mode uses the same authenticated tRPC procedures as before; the only public route remains the capability share page, which is rendered outside the authenticated shell exactly as before.
- 📉 **The dashboard aggregate is owner-scoped.** `dashboard.overview` filters workspaces, documents, decks and reviews by `workspaces.user_id`, so a multi-account deployment cannot see another learner's summary.

### 🐛 Fixed

- 🧭 **There was no cross-topic view of due work,** so learners had to open each workspace to discover what needed review; the dashboard and topic badges surface it directly.
- 🗂️ **The old sidebar mixed conversation history, workspaces and settings in one column,** which scaled poorly and made source management fight the chat for space; the new shell separates navigation (topics), learning modes and the sources rail.
- ♿ **The learning-mode navigation is labelled for assistive technology** (`Learning modes`), and the previous ambiguity where a "Mode" label collided with the persona selector was resolved with exact labelling.

### 📝 Notes

- 🧪 **Verification:** 266 unit tests, smoke **159/159** (including a `dashboard.overview` aggregate assertion: topics/documents/due/recent shape and the API workspace counted), **5/5** Playwright suites (updated to the new navigation: create topic → Learn → Practice → Voice/Language, offline review, sharing), and **55** visual captures against the new shell with 0 failed steps (dashboard, topics, topic modes, library rail, settings, queue, sharing, offline, mobile). `typecheck`, `lint`, `format:check`, `build` and `pnpm audit` are clean.
- 🗄️ **No database migration.** The dashboard reads existing tables; "topic" is a presentation name for a workspace.
- ⏳ **Deliberately deferred:** in-app URLs/deep links for topics and conversations (state-based navigation still), a dedicated library mode beyond the Sources rail, onboarding tours, theme switching, and the remaining collaboration work (memberships/roles, comments, audit log) and domain packs from the previous phase plan.
- 🎨 **Visual language:** dark zinc surfaces with an indigo accent retained, but spacing, headings, cards and empty states were reworked for a calmer reading and study experience; all previously shipped screens (settings, API keys, webhooks, storage, queue, sharing, offline) are reachable and unchanged in behaviour.

## [0.4.10] - 2026-10-25

Phase 7 starts the collaboration track with read-only sharing: any workspace can be published as a capability link that lets someone read the library and ask grounded questions without an account — and that cannot modify anything. Token-based sharing is deliberately the first step before memberships and roles, because it adds a new surface instead of rewriting every existing ownership query.

### ✨ Added

- 🔗 **Read-only share links (L-13).** **Share** in the workspace toolbar creates a capability URL (`<PUBLIC_BASE_URL>/share/nxs_…`) with an optional label and expiry (7/30/90 days or never). The token is 32 random bytes, returned exactly once and stored only as a sha256 hash, so the database cannot be replayed into a working link. Existing links are listed with creation date, expiry and status, and can be revoked; the list never re-displays the URL by design.
- 🌐 **A public shared-workspace page.** `/share/<token>` renders without a session: workspace name and description, the visible document list with format/word counts, and a question box whose answers come from the normal retrieval pipeline and cite their sources. It is strictly read-only — there is no path from the shared surface to uploads, edits, deletions, exports, settings, chat history or API keys.
- 🔌 **Two capability endpoints.** `GET /api/share/:token` returns the read-only workspace view and `POST /api/share/:token/ask` answers a question with `{ answer, sources, query }`. Both ignore cookies and API keys, are rate-limited per IP (30 requests/minute), send `Cache-Control: no-store`, and treat revoked, expired and unknown tokens identically (`404`).
- 🧾 **Management API.** `share.list`, `share.create` and `share.revoke` are session-only, so an API key cannot mint a capability URL for a workspace; creation and listing resolve workspace ownership first.

### 🔧 Changed

- 🧭 **The workspace toolbar now has a Share action** next to the Chat/Study/Voice/Language tabs, opening a dialog that explains the read-only semantics before a link is created.
- 🌍 **Link URLs use a configurable public host.** `PUBLIC_BASE_URL` sets the origin written into share URLs (falling back to the first `FRONTEND_ORIGIN`), so links created from a LAN or proxied deployment point at the address visitors can actually reach.
- 📱 **The public page is a separate app entry**, not the authenticated shell: it renders even when logged out, has no sidebar or settings, and does not read a session.

### 🔒 Security

- 🔑 **Tokens are hashed at rest and shown once.** A share URL is a bearer capability; only its sha256 is stored, so a backup or database read does not reveal working links. Revocation takes effect immediately, expiry is checked on every request, and the management list cannot recover a lost token.
- 🚧 **The shared surface is structurally read-only.** The public routes only call the read path of retrieval and the answer pipeline; they cannot reach upload, delete, settings, export, queue admin or key management, and they never return document contents, stored file bytes or conversation history.
- 🧱 **Abuse controls are explicit.** Both endpoints share a 30/minute per-IP limiter, tokens must match the `nxs_` format before any database lookup, and responses are marked non-cacheable so a shared answer does not linger in intermediary caches.
- 🧾 **Sharing is documented as a capability.** SECURITY.md states that possession of the URL is the only credential, so links should not be posted publicly and should be revoked when a sharing session ends; answers execute as the workspace owner for provider access but cannot write anything.
- 🧪 **Verification includes the negative cases:** revoked/expired/unknown tokens return `404`, the management list never contains a token, and the public page cannot trigger a mutation.

### 🐛 Fixed

- 🛠️ **The workspace header had no place for workspace-level actions.** The tab bar now hosts Share without disturbing the mode switch, and the dialog closes on backdrop click while trapping its own interactions.

### 📝 Notes

- 🧪 **Verification:** 266 unit tests, **158/158** smoke checks (link creation returns the URL once, list hides tokens, public view and ask work without a session, revocation and unknown tokens are `404`, plus the existing suites), **5/5** Playwright suites including a share flow that opens the public page, asks a question and sees revocation, and 55 visual captures including the dialog, one-time URL and shared page. `typecheck`, `lint`, `format:check`, `build`, `pnpm audit` and `pnpm peers check` are clean.
- 🗄️ **Migration 0019** adds `workspace_share_links` (workspace/user foreign keys with cascade, unique token hash, expiry, revocation). Links are per-workspace and unaffected by later document changes: the view always reflects the current library.
- ⏳ **Deliberately deferred to the rest of L-13:** workspace memberships and roles (owner/editor/reader), invitations by email, per-conversation or per-artifact share links, comments and the audit log. Memberships require changing every ownership check in every router, so they will land as one migration with a security test per router rather than being mixed into this read-only surface.
- 🧷 **Limits of capability sharing:** there is no per-link usage analytics, no password on a link, no domain restriction, and a link grants access to every visible document in the workspace (trashed documents are excluded). Rotating a link means revoking it and creating a new one.

## [0.4.9] - 2026-10-25

Phase 6 makes Nexus operable: an admin view of the indexing queue with retry/drop, a zip workspace export that contains the original files, and a storage abstraction so documents can live in S3-compatible object storage instead of a single host's disk. Local disk stays the default; object storage is opt-in.

### ✨ Added

- 🛠️ **Indexing queue admin (P-3).** Settings → Indexing queue shows waiting, active, delayed, failed, completed and paused counts read straight from BullMQ, plus every failed job with its document title, sanitized error, attempt count and failure time. Each job can be **Retried** (job id equals document id; the document returns to `processing` with its stored error cleared) or **Dropped** without retrying. The card refreshes every five seconds, and the endpoints are session-only so an API key cannot clear queue state.
- 🗜️ **Zip workspace export (B-5).** The library's **Export workspace (.zip)** button now downloads an archive containing `workspace.json` (workspace metadata, document manifest without inline payloads, and full conversations), `README.txt` and the original stored files under `documents/`. Exports are owner-scoped, capped at 300 MB per archive with an actionable error above that, and the JSON archive over `workspace.export` remains the round-trip format used by import. Both paths share one query/builder in `workspace-archive.service`.
- 🗄️ **S3-compatible document storage (P-6).** `STORAGE_DRIVER=s3` moves document bytes to any S3-compatible bucket (AWS, MinIO, R2); local disk remains the default and needs no configuration change. Keys are the existing workspace-scoped paths, the API proxies image previews so buckets stay private, parsers download objects once into `S3_CACHE_DIR` via a `materialize` step, deletion removes the object, and deleting a workspace removes every object under its prefix. `S3_ENDPOINT`, `S3_REGION`, `S3_FORCE_PATH_STYLE` (defaults to true with an endpoint, as MinIO requires), `S3_KEY_PREFIX` and the credential variables configure it; `docker-compose.s3.yml` adds a MinIO service and wires the API and worker to it.
- 🧪 **`storage:selftest`.** `pnpm --filter @nexus/backend storage:selftest` round-trips one object through the configured driver (put/get/materialize/delete) and prints the backend description, so S3 credentials can be validated before a deployment switches over.

### 🔧 Changed

- 🧩 **Export building is shared.** The tRPC `workspace.export` procedure and the zip download now call one `exportWorkspaceArchive` implementation, so the two formats cannot disagree about documents or conversations.
- 🧱 **All document file I/O goes through the storage driver.** Uploads and URL imports write through `put` (with rollback on enqueue failure), the worker resolves parser input through `materialize`, chat attachments and vision analysis read through `get`, image previews stream through `get`, trash purge deletes the object, and workspace deletion clears the prefix. Audio cache and workspace archives keep their own local directories (they are not document storage).
- 📊 **Startup logs name the backend.** The API and worker print `document storage: local disk (<path>)` or `s3 (<bucket>[/prefix])`, so a deployment can see which backend it is actually using.

### 🔒 Security

- 🔐 **Bucket credentials stay server-side.** S3 credentials come from the environment, previews are proxied through the authenticated API rather than exposed by the bucket, and no presigned URLs are issued. Keep the bucket private.
- 🧾 **Exports are owner-scoped plaintext copies.** `GET /api/workspaces/:id/export.zip` requires a session and returns `404` for a workspace the caller does not own; the zip contains original files and conversation history in clear text, so treat a download like the library itself.
- 🧹 **Queue actions are session-only.** `admin.queue`/`retryJob`/`removeJob` cannot be called with an API key, and job errors are sanitized before display (`sanitizeForLog`), so a provider response cannot inject markup into the admin view.
- 🗂️ **Storage keys are validated.** Absolute paths, backslashes and `..` segments are rejected before any filesystem or object-store operation, and workspace deletion only removes the caller's workspace prefix.

### 🐛 Fixed

- 🧷 **Export failures were silent in the UI.** The previous JSON download resolved through a tRPC refetch and swallowed errors; the zip path reports the API's error message in a toast and uses the server-provided filename.
- 🧪 **Queue failures lacked a document-level explanation.** Failed jobs only surfaced in worker logs; they now show the document title and sanitized error in Settings, with retry/drop actions that update the document state.

### 📝 Notes

- 🧪 **Verification:** 266 backend unit tests across 32 files (5 new local-storage tests: round-trip, materialize, delete/prefix, traversal rejection, description), **152/152** smoke checks (zip magic/content-type, manifest/readme/file entries, foreign-workspace 404, admin counts, unknown-retry NOT_FOUND), **4/4** Playwright suites, and 52 visual captures including the queue card; `typecheck`, `lint`, `format:check`, `build`, `pnpm audit` and `pnpm peers check` are clean.
- 🔬 **S3 was verified end-to-end, not just configured.** Against an S3-compatible mock: uploaded a document through the API, the worker materialized and parsed the object from the bucket, the document reached `ready`, an uploaded PNG was served back through `GET /api/images/:id` with identical bytes, and deleting the workspace removed every object under its prefix. The shared `storage:selftest` repeats the adapter round-trip for any deployment.
- 🧭 **Decision record:** `docs/decisions/0003-document-storage-abstraction.md` explains the `StorageDriver`/`materialize` shape, path-style S3 defaults, keeping local disk as the default, and the alternatives (always-S3, presigned URLs, streaming parsers, a media service).
- ⏳ **Deliberately deferred:** multi-user sharing and roles (L-13), domain packs (L-14), i18n (U-7), cursor pagination across the UI, OpenTelemetry traces / Sentry-compatible reporting, and a Helm chart. The queue is still one `embedding` queue (no parse/embed/tts split); the admin view covers failed jobs, not per-queue priorities. Switching to S3 has no object-copy/migration command — existing local files must be copied into the bucket under their stored keys.

## [0.4.8] - 2026-10-25

Phase 5 is about running Nexus at a size it was not designed for. Retrieval now plans against per-dimension HNSW indexes instead of scanning every vector, the workspace moved onto chunks so the ANN scan can filter without a join, and a load-test harness measures the result rather than guessing (100k chunks: 7ms p50 versus 152ms for the exact-scan path). Release images are built for amd64 and arm64, and an optional GPU profile runs local Whisper.

### ✨ Added

- ⚡ **Approximate retrieval with HNSW (R-17).** Migration 0017 backfills `chunks.embedding_dims` and creates one partial HNSW index per supported embedding dimension (384, 512, 768, 1024 and 1536 as `vector`; 2048 and 3072 as `halfvec`, because `vector` HNSW stops at 2000 dimensions). Retrieval pins the active dimension as a validated literal in the filter and the cast, so the planner can match the right partial index and fall back to an exact scan only when that is actually cheaper.
- 🧱 **The workspace is denormalised onto chunks (R-17).** Migration 0018 adds `chunks.workspace_id` (backfilled from the document, cascade FK, indexed) and the worker writes it on every insert. Retrieval, keyword search and attached-image lookup now filter on the scanned table, so the ANN scan no longer needs a join before it can apply the workspace predicate. The migration is idempotent, and it sets `hnsw.iterative_scan = relaxed_order` per database (skipped on pgvector versions that do not support it) so a selective filter cannot starve the result set.
- 🧪 **A load-test harness (R-17).** `pnpm --filter @nexus/backend load-test` seeds a synthetic workspace with N chunks of the configured dimension, prints the query plan, reports p50/p95/max for the vector arm and removes the workspace unless `--keep` is passed. `LOAD_TEST_CHUNKS`/`LOAD_TEST_DIMS`/`LOAD_TEST_QUERIES` make it reproducible through pnpm. The README envelope table now carries measured numbers instead of an estimate.
- 🏗️ **Multi-arch release images (P-9).** The release workflow sets up QEMU and publishes both the backend and frontend images for `linux/amd64` and `linux/arm64`, so Apple Silicon, ARM servers and Raspberry-Pi-class hosts pull a native image instead of emulating one. Both images still update `latest` on a stable tag.
- 🎙️ **An optional GPU transcription profile (P-9).** `docker-compose.gpu.yml` adds a `faster-whisper` sidecar with an NVIDIA device reservation and points the API and worker at it through `WHISPER_LOCAL_URL`; `WHISPER_MODEL` selects the model. CPU-only deployments are unaffected, and the local sidecar is still only used as the fallback when the configured provider transcription fails.

### 🔧 Changed

- 🔍 **The vector arm's SQL is dimension-pinned.** The query orders by a cast to the active dimension and compares against the same cast type, so the partial index and the similarity expression agree; the similarity column uses the identical expression to keep the distance consistent with the ordering.
- 🗂️ **Storage/workspace counts are explicit.** Library and sidebar counts exclude trashed documents; storage usage and quotas include them (unchanged behaviour, now documented alongside the retrieval changes).
- 📦 **Migration snapshots are back in sync.** The two custom migrations carry real generated snapshots, so the next `db:generate` sees the actual schema (including `chunks.workspace_id`) instead of trying to add it again.

### 🔒 Security

- 🧮 **Approximate retrieval changes recall, not access.** The workspace filter remains in every retrieval query (now on `chunks` as well as through the document join in the surrounding code), and the API's ownership checks are unchanged; ANN only changes which chunks are candidates, never which workspaces are visible.
- 🧱 **The denormalised column is protected by the database.** `chunks.workspace_id` is `NOT NULL` with a `workspaces` FK using `ON DELETE cascade`, so deleting a workspace still removes its chunks and a chunk cannot be orphaned from a workspace.
- 🗄️ **Index builds are migration work.** The HNSW indexes are created inside the migration transaction; on a very large existing corpus expect the upgrade to take longer and plan the maintenance window accordingly. The load-test harness creates and removes its own synthetic workspace and is not part of the product runtime.

### 🐛 Fixed

- 🧷 **A legacy-corpus query path could silently drop chunks.** Retrieval used to match legacy rows with `vector_dims(embedding)`; the dimension backfill makes `embedding_dims` authoritative, so those rows are now indexed like any other instead of depending on a runtime function in the filter.
- 🧪 **Two smoke seeds broke after the denormalisation.** The direct chunk inserts in the smoke suite now set `workspace_id` (and the legacy-reindex fixture keeps its NULL dims deliberately), which keeps the reindex and hybrid-retrieval checks honest.

### 📝 Notes

- 📊 **Measured envelope** (this machine, synthetic vectors, vector arm only): 20k chunks @1536 dims → exact scan chosen by the planner, p50 152ms / p95 179ms; 100k chunks @768 dims → partial HNSW index used, p50 7ms / p95 10ms. Numbers and the harness command are in the README.
- 🗄️ **Migrations 0017–0018** backfill `chunks.embedding_dims` and `chunks.workspace_id`, add the seven partial HNSW indexes, the workspace FK/index and the pgvector iterative-scan setting. No table is rewritten beyond the two backfills.
- 🧠 **Decision record:** `docs/decisions/0002-approximate-retrieval-at-scale.md` explains why the per-dimension partial indexes, the chunk-level workspace and iterative scans were chosen over halfvec-everywhere, per-dimension columns, partitioning or a separate vector store.
- ⏳ **Still deferred from the platform phase:** the S3/MinIO storage driver, zip workspace export, multi-user sharing and roles (L-13), domain packs (L-14), i18n (U-7), the queue split with a dead-letter admin view (P-3), cursor pagination across the UI, and OTel/Sentry reporting. ARM images and the GPU profile ship here; a Helm chart does not.
- 🔬 **The load test measures the vector arm, not a full chat turn.** Query rewriting, reranking (off by default), embedding the query and the model call are outside its numbers; the README says so next to the table.

## [0.4.7] - 2026-10-25

Phase 4b opens Nexus up and makes it operable. A scoped REST API, signed webhooks, an MCP server, a CLI and a browser share target let other tools use the same workspace; request ids, structured logs and Prometheus metrics make a chat turn observable; storage quotas, a restorable trash and tested `pg_dump` backups make the data safe to keep; and an installable PWA lets you review cards offline and sync when you reconnect. This is the release where Nexus stops being only a browser tab and becomes a platform you can run, integrate with and trust with your library.

### ✨ Added

- 🔑 **Scoped API keys and a REST API (P-5).** Settings → API keys creates `ndx_<prefix>_<secret>` keys with 32 bytes of CSPRNG entropy, returned once and stored only as a sha256 hash plus the display prefix; comparison is constant-time, the last-used timestamp refreshes at most once a minute, revocation takes effect on the next request, and scopes are additive and checked per route. `/api/v1` exposes `GET /me`, `GET /workspaces`, `GET /documents`, `GET /search`, `POST /ask`, `POST /documents` (multipart), `POST /urls`, `POST /notes`, `GET /reviews/due` and `POST /reviews`. Search and ask reuse the chat retrieval pipeline, so an integration sees the same ranking and cited sources; ask returns one non-streaming payload with usage and retrieval/first-token/total timings.
- 🪝 **Signed webhooks (P-5).** Settings → Webhooks registers an endpoint for `document.indexed` and `document.failed`. Deliveries carry `X-Nexus-Signature: sha256=<HMAC-SHA256 of the raw body>` (secret shown once, AES-256-GCM encrypted with `SETTINGS_SECRET`), `X-Nexus-Event` and `X-Nexus-Delivery`, time out after five seconds, do not follow redirects, and retry five times with exponential backoff; the last status/error is recorded on the endpoint so a receiver that starts failing is visible in Settings.
- 🧠 **MCP server, CLI and a share target (P-5).** `pnpm --filter @nexus/backend mcp` speaks MCP over stdio and exposes `list_workspaces`, `list_documents`, `search`, `ask` and `create_note`, configured with `NEXUS_BASE_URL` and `NEXUS_API_KEY`; every call goes through the scoped REST API, so scopes and ownership are enforced in one place. `pnpm --filter @nexus/backend cli` covers `workspaces`, `documents`, `search`, `ask`, `upload`, `url`, `due`, `review` and `note`. `extensions/browser` is a Manifest V3 share target that saves the current tab URL into a workspace — extraction happens server-side, and host access is optional and requested only for the configured Nexus origin.
- 📈 **Observability (P-1).** Every request gets an id (caller-supplied `X-Request-Id` or generated) echoed in the response, pino writes structured request logs with authorization/cookie/token fields redacted, and `GET /metrics` publishes Prometheus series for request count/duration, chat time-to-first-token, token usage, retrieval stage timings (`rewrite`, `candidates`, `rerank`, `total`, plus `api-search`/`api-ask`) and embedding queue depth sampled at scrape. Set `METRICS_TOKEN` to require a bearer token (or `?token=`) on the scrape endpoint.
- 🗄️ **Storage quotas and a restorable trash (P-6).** Documents record `size_bytes`; `storage.quotaMb` (default 5 GB, `0` disables) is enforced before an upload or URL import writes anything, returning `413` with the used/quota numbers, and trashed documents keep counting until purged. Deleting is now a soft delete: the document moves to `status = 'deleted'` with `deleted_at`, its chunks are removed immediately so retrieval can never cite it, and the row plus file are kept for `storage.trashDays` (default 30). The delete toast offers **Undo** (12 seconds), the library has a **Show trash** section with Restore per document and Empty trash permanently, and restoring re-queues indexing from the stored file. The nightly maintenance job purges expired trash (row and file).
- 📊 **Storage dashboard.** Settings → Storage shows used bytes against the quota, document and trash counts, the three largest workspaces and the retention policy; a new Storage & trash settings group exposes the quota and retention values.
- 💾 **Backups with a restore drill (P-6).** `pnpm --filter @nexus/backend backup` writes a custom-format `pg_dump` to `BACKUP_DIR` (default `./backups`), prunes files past `BACKUP_RETENTION_DAYS` (default 7) and fails loudly when `pg_dump` is missing, the connection fails or the dump is empty. The connection string is split into `PG*` environment variables so the password never appears in the process list, `BACKUP_ENABLED=true` runs the same backup from the nightly maintenance job, and the backend image now bundles `postgresql-client` for `pg_dump`/`pg_restore`.
- 📱 **Installable PWA with offline review (P-8).** A web app manifest (maskable 192/512 icons, standalone display) and a service worker make Nexus installable. The worker precaches the shell, serves navigations network-first with an offline fallback, caches runtime assets stale-while-revalidate and caches `/api/audio/*` cache-first so speech already played replays offline; dev-server module paths are never intercepted and the app works without a worker. The review screen caches the last due-card list per workspace; with the network off it opens from that cache, accepts ratings, shows an offline banner with the pending count and queues each rating locally (one pending rating per card). When the connection returns the queue replays in order through the normal review mutation, FSRS schedules server-side, and the dashboard, decks and due lists refresh.

### 🔧 Changed

- 🧩 **One upload path, one review path.** Magic-byte admission, duplicate detection, file writing and queueing moved into `ingestUpload`, shared by `/api/upload` and `POST /api/v1/documents`; URL extraction moved into `ingestUrlForWorkspace`; due-card listing and FSRS review submission moved into `review.service`, shared by the study UI and `/api/v1/reviews/*`. The API can no longer drift from a rule the browser follows.
- 🚪 **API authentication is key-only.** `/api/v1` deliberately does not read session cookies, so a cross-site form post cannot drive an integration; unknown or revoked keys are `401`, a live key missing the route's scope is `403` with `requiredScope`, and another user's workspace is `404` rather than `403`. Key management itself is session-only, so a leaked key cannot mint or extend keys.
- 🧮 **Library and storage counts answer different questions.** The library and workspace sidebar count documents you can see (trash excluded), while storage usage and quotas include trashed files until they are purged — the quota protects disk, the library describes the corpus.
- 🔔 **Toasts can carry an action and moved below the mode tabs**, so "Undo" cannot be missed and a toast never covers the library trash/export controls, the composer or the tab bar (the visual harness caught a delete blocked by the old bottom-right placement).
- 🧹 **Privileges that no route enforces are not offered.** The API-key dialog initially listed upload/review scopes before their endpoints existed; scopes now ship together with the routes that enforce them, and a stored scope this build does not know grants nothing.

### 🐛 Fixed

- 📉 **Every workspace reported 0 documents on the REST API.** The `/api/v1/workspaces` count interpolated `${workspaces.id}` inside a correlated subquery; drizzle rendered it as a bare `"id"`, which resolved to `documents.id` and never matched. The outer column is now fully qualified, and the smoke suite asserts the count itself instead of only the shape.
- 💥 **Every upload failed after storage accounting landed.** The storage aggregate used a `d.size_bytes` alias that drizzle never emits (the generated SQL says `from "documents"`, not `documents d`), so the quota check threw and uploads returned 500. The aggregate now uses the quoted table name, and the smoke suite exercises a real upload before checking usage.
- 🗑️ **The sidebar still counted trashed documents.** After a delete the library showed two documents while the workspace badge showed three; workspace counts in both the tRPC list and the REST route now exclude `deleted` rows.
- 🧵 **A document deleted while indexing was reported as a failure.** The worker's failure handler now checks whether the row still exists and logs a dropped job instead of marking a deleted document failed or retrying forever (carried over from the ingestion work).

### 🔒 Security

- 🔐 **API keys are hashed, scoped and revocable.** Secrets are 32 random bytes, stored only as sha256 plus a display prefix, compared in constant time, revocable immediately, and managed only through a session — the key cannot escalate itself. Session cookies are not accepted on `/api/v1`.
- 🪝 **Webhook targets get the ingestion address classification twice.** The URL is validated when it is saved and again in the delivery worker: loopback, RFC1918, link-local, CGNAT and cloud-metadata ranges are refused, redirects are not followed (a 30x cannot bounce the POST to an internal host), each request times out after five seconds, and `WEBHOOK_ALLOW_PRIVATE_HOSTS=true` is a documented local-testing override. The signing secret is encrypted at rest, shown once and never returned by the list; creation is refused when `SETTINGS_SECRET` is missing rather than storing it in the clear.
- 📊 **Metrics and logs do not leak secrets.** Request logs redact authorization, cookies, tokens, keys and secrets; `/metrics` can be closed with `METRICS_TOKEN`; `X-Request-Id` values are length-capped before being echoed.
- 💾 **Backups are full copies of the database and are treated as such.** `pg_dump` receives the connection split into `PG*` variables (no password in argv or logs), the image ships `postgresql-client`, and the documented restore drill restores into a scratch database before anything touches the live one. Stored provider keys and webhook secrets inside a backup are still encrypted with `SETTINGS_SECRET`, so protect the backup directory and the secret with the same care as the database.
- 📱 **The service worker keeps data on the device by design.** Cached shell/assets, cached speech and the offline review queue live in the browser profile; clearing site data removes them, and a shared profile should be treated as a shared notebook. The worker only intercepts same-origin GETs (never `/trpc/`, `/api/` other than audio, or dev-server module paths).
- 📦 **`pnpm audit` reports zero vulnerabilities and `pnpm peers check` is clean** after this phase's dependency work; no new advisories were suppressed or ignored.

### 📝 Notes

- 🧪 **Verification:** 261 backend unit tests across 31 files plus 6 shared-types tests, **146/146** smoke checks against real Postgres/Redis with the deterministic provider (API-key auth/scope/404 matrix, REST search/ask/upload/duplicate/URL SSRF refusal/notes/reviews, webhook signing and a real `document.indexed` fan-out, trash/restore and storage accounting, metrics), **4** Playwright suites (happy path, ingestion + vision + URL import, voice & language, and the new offline-review flow), and **51** visual-QA captures including the trash, storage, webhook and offline-review screens. `typecheck`, `lint`, `format:check`, `build`, `pnpm audit` and `pnpm peers check` are clean.
- 🗄️ **Migrations 0014–0016** add `api_keys`, `webhooks`, `documents.size_bytes`, `documents.deleted_at` and the `deleted` document status. Existing documents start with `size_bytes = 0` (so the dashboard under-reports until they are re-uploaded) and none are trashed; no backfill is required.
- 🧪 **The restore drill was executed, not just documented:** a 0.55 MB custom-format dump was restored into a scratch database, row counts matched the source exactly (documents, workspaces, api keys, webhooks) and the scratch database was dropped.
- ⏳ **Deliberately deferred:** the S3/MinIO storage driver (local disk remains the only driver), zip-based workspace export, orphan-file cleanup and audio quotas; multi-user sharing and roles (L-13); domain packs (L-14); i18n (U-7); the queue split with a dead-letter admin view (P-3); HNSW/halfvec indexing, cursor pagination everywhere and the 100k-chunk load test (R-17); multi-arch images, a GPU/whisper compose profile and Helm/upgrade documentation (P-9); and OTel traces / Sentry-compatible reporting. These are tracked in the repository's phase plan, not silently dropped.
- 🔌 **MCP is stdio-only with five tools** and no subscriptions, resources or prompts; a remote HTTP transport is not implemented. The CLI and share target are thin REST clients, so their behaviour is exactly the API's behaviour.
- 🖼️ **Offline mode covers review, not the whole app.** Chat, search, uploads and settings need a connection; the shell and cached speech make the installed app feel native but do not make it a full offline client.
- 🧾 **Webhooks are best-effort at the edges:** the fan-out is queued and never fails indexing, deliveries retry five times, and a permanently failing endpoint is visible in Settings but is not automatically disabled.

## [0.4.6] - 2026-10-25

Phase 4a turns Nexus into a workspace that can hold almost anything a learner already owns. Books, slides, spreadsheets, open-document and RTF files, HTML and ZIP folders, subtitles, audio and video, web articles, YouTube transcripts, images and scanned pages all become indexed documents with structure metadata, provenance labels and citations, and images can be discussed directly, with art-critique, diagram and equation modes and citations back to the picture. This is the release where "ask my documents" stops meaning "ask my PDFs".

### ✨ Added

- 📚 **Ingestion breadth (L-1).** EPUB (spine order plus chapter and section headings kept as the document's table of contents), PPTX (slides and notes), XLSX (sheets), ODT, RTF, HTML files and ZIP folders (parsed per entry under the container limits), SRT/VTT subtitles (timestamps preserved), and audio/video (MP3, WAV, OGG, FLAC, M4A, AAC, WebM, MP4, MOV) transcribed through the existing STT pipeline. Every format is registered in one parser registry, and the format that decides which parser runs comes from the file's magic bytes rather than its extension, so a renamed file can never be handed to the wrong parser.
- 🌐 **Web articles and YouTube (L-1).** `POST /api/ingest/url` fetches a URL behind the SSRF guard, extracts the main content with an in-repo Readability implementation (block scoring, `article`/`main` preference, chrome stripping, Markdown conversion, no jsdom dependency), stores the canonical URL for citations, and resolves YouTube watch/shorts/youtu.be links to their caption track without an API key. URL imports are rate-limited at 10 per minute.
- 🖼️ **Images, scanned PDFs and OCR (L-1).** A PDF without a usable text layer is detected, rasterized with poppler's `pdftoppm` and OCR'd page by page with the system `tesseract` binary, bounded by `OCR_MAX_PAGES`, `OCR_TIMEOUT_MS` and an output cap; images are OCR'd and, when vision is enabled, described by the vision model. The OCR text and the description are what retrieval searches, so a photographed page or a diagram is as citable as a text file. OCR is optional: without `tesseract` images still go through vision, and a scanned PDF fails with an actionable message instead of becoming an empty document.
- 👁️ **Vision chat (L-1).** Up to four library images can be attached to a question from the composer. Ownership, image format, size and readiness are checked server-side, the bytes are encoded in memory and never persisted in the conversation, and the answer cites the image chunk like any other source. A reloaded conversation still shows the attached images because the message stores document ids only.
- 🎨 **Image analysis modes.** Any image document can be analysed from its library card in Describe, Art critique (composition, colour, technique, art-historical context), Diagram (components and flows) or Equations (LaTeX transcription) mode, with an optional question. Results are cached in process memory keyed by image hash, mode, question and model, so reopening a panel does not pay for a second request.
- 🧬 **Duplicate detection and structure metadata.** Uploads are hashed (sha256) and a same-bytes upload into the same workspace returns the existing document with `duplicate: true` instead of indexing it twice (a previously failed document does not block a retry). Documents now record their detected format, `source_url`, a structure object (TOC, word count, reading time, OCR/vision/transcript flags) and the chunk provenance needed for citations.
- 🗂️ **Library cards that explain the file.** Document cards show a format chip, word count, reading time, chunk count, the source URL for web imports, provenance chips (OCR, VISION, transcript) and an analyse action for images; the dropzone and its copy advertise the new accepted formats and the separate image limit.
- ⚙️ **Vision settings.** Settings → Vision enables image requests and configures an optional model, base URL and key that fall back to the main chat provider, plus a per-image size cap (`VISION_MAX_IMAGE_MB`, 10 MB by default).

### 🔧 Changed

- 🧩 **The document format is a first-class value.** `fileFormatSchema` in `@nexus/shared-types` enumerates every supported format, the parser registry keys off it, and the stored type can legitimately differ from the uploaded name (a PNG named `notes.docx` is stored and served as `png`).
- 📈 **Text extraction keeps structure instead of one flat blob.** Parsers return pages, sections, slides or cues, chunking keeps the heading trail (prepended only for the embedding text, never the stored content), and documents carry their table of contents into the UI.
- 🔌 **Vision is a provider capability, not a hard dependency.** With vision disabled or unconfigured, images are still indexed through their OCR text and the rest of the app behaves exactly as before.
- 🧹 **`langchain` was retired.** Only `RecursiveCharacterTextSplitter` was used, so the dependency moved to `@langchain/textsplitters` with `@langchain/core` 1.3, which also removed the last zod 3 copy from the tree.

### 🔒 Security

- 🛡️ **Uploads are admitted by content, not by name (S-2).** Magic bytes decide the format, unrecognised payloads are rejected with HTTP 400, zip-style containers are opened under entry-count, per-entry size, total uncompressed size, compression-ratio and nesting-depth limits so a zip bomb or a decompression loop fails fast, every parser runs under a wall-clock timeout, extracted text is capped (`MAX_TEXT_CHARS`), and stored filenames remain server-generated UUIDs.
- 🌐 **URL ingestion is SSRF-safe (S-2).** The hostname is resolved and every resolved address is classified: loopback, RFC1918, CGNAT, link-local, benchmarking, documentation, multicast, ULA, IPv4-mapped, NAT64 and 6to4 ranges are refused, including `169.254.169.254`. The connection is pinned to the validated address through a custom `lookup`, so a DNS-rebinding answer between the check and the connect cannot redirect it, redirects are followed manually and re-validated at every hop, the body is size-capped, the request has a wall-clock budget, credentials in URLs are rejected, and no cookies or auth headers are forwarded. `INGEST_ALLOW_PRIVATE_HOSTS=true` is documented as a test/self-host override only.
- 🖼️ **Image bytes are served, not published.** `GET /api/images/:id` requires a session, resolves ownership through the workspace, serves only documents whose detected format is an image, and responds with `X-Content-Type-Options: nosniff`, a restrictive CSP and an inline disposition.
- 🧾 **Provenance is stored (S-4).** Web pages, transcripts and image descriptions keep their `source_url` and OCR/vision/transcript flags and are labelled in the citation UI, so retrieved content is attributable instead of silently trusted.
- 📦 **Advisories closed in this release.** `zod` below 4.6.6 could exhaust memory validating a large array with no length constraint (GHSA-mrhx-c7xc-m3w5 / CVE-2023-54404): removing `langchain` 0.3 eliminated the zod 3 copy, `openai` moved to 6.x whose peer range accepts zod 4, and the tree now resolves a single `zod` 4.6.7. `body-parser` below 2.4.0 could be stalled by trailing bytes after a compressed request body (GHSA-27r3-jxmh-p828): `express` 5.3 plus a `>=2.4.0` override. `multer` below 2.5.0 could crash the process when an async `fileFilter` resumed after request teardown (GHSA-q7qp-rjg7-q26m): multer 2.5.0. `@vitest/mocker` below 4.1.12 allowed code injection through unauthenticated manual mock registration and a Windows backslash traversal past the redirect allowlist (GHSA-qxg6-89mg-rqv8, GHSA-xp26-3454-mjgp): vitest 4.1.12. `ip-address` up to 10.7.3 matched a zone identifier in quadratic time (GHSA-rxp7-6hxx-x8q5): forced to 10.7.4 or newer. `pnpm audit` reports zero vulnerabilities and `pnpm peers check` is clean.

### 🐛 Fixed

- 🗑️ **A document deleted while it was being indexed was reported as an indexing failure.** Deleting a workspace cascades to its documents and chunks, but a BullMQ job already running then failed on the `chunks` foreign key (or on the now-missing upload file) and the worker logged it as an error and retried a row that no longer existed. The failure handler now checks whether the document still exists and reports a dropped job instead, so a teardown race can no longer mark anything failed or exhaust attempts on a deleted document.

### 📝 Notes

- 🧪 **Verification:** 247 backend unit tests across 29 files (90 more than the previous release) plus 6 shared-types tests, 116/116 smoke checks against real Postgres and Redis with the deterministic mock provider, three Playwright suites (happy path, ingestion plus vision plus URL import, voice and language), and 43 visual-QA captures across desktop and mobile; `typecheck`, `lint`, `format:check`, `build` and `pnpm audit` are clean, and `pnpm peers check` reports no issues.
- 🗄️ **Migration 0013** adds `documents.content_hash`, `documents.source_url`, `documents.metadata` and `messages.attachments`; no existing column changes type and no backfill is required, so older documents simply have no structure metadata and do not participate in duplicate detection until they are re-uploaded.
- ⏳ **Deliberately deferred to 4b:** bulk and folder upload with per-file progress, retry and cancel; tags and folders; versioned re-upload with changed-section flags; LaTeX/Jupyter, Obsidian/Notion/Anki folder import and RSS/podcast feeds; domain packs (L-14); multi-user sharing (L-13); API keys, REST/MCP and the browser extension (P-5); observability, S3/backups, PWA and i18n.
- 🖼️ **Images are indexed by OCR text and a vision caption, not multimodal embeddings.** Visual-similarity search and diagram-interior understanding across formats remain open; the existing hybrid text search over the caption is what cites them today.
- 📺 **YouTube ingestion needs a caption track**, there is no audio-download and transcription fallback, and Readability is a heuristic extractor rather than a browser engine, so unusual pages may keep navigation text or drop marginal content.
- 🔤 **OCR is a system dependency.** The published backend image bundles `tesseract-ocr` and `poppler-utils`, a source checkout must install them, and scanned PDFs are OCR'd for the first 30 pages by default. Vision likewise needs a model that accepts images, is configured globally in Settings rather than per workspace, and its analysis results are cached in process memory only.

## [0.4.5] - 2026-10-21

Phase 3 gives Nexus a voice and turns it into a language-learning system. You can dictate questions, hear answers read aloud with sentence-by-sentence highlighting, hold a push-to-talk conversation with the tutor, and practise a language: mine vocabulary into spaced-repetition cards, score dictation and pronunciation, and track a CEFR estimate for every skill. This is the release where the workspace becomes something you can speak with and learn from, not just read.

### ✨ Added

- 🎙️ **Dictation in the composer (V-1).** The microphone supports click-to-toggle and press-and-hold, a live waveform, language selection and silence auto-stop. It uses the browser Web Speech API when available and otherwise records with `MediaRecorder` and posts the clip to `POST /api/transcribe`, which tries the configured OpenAI-compatible transcription model and falls back to a local faster-whisper sidecar (`WHISPER_LOCAL_URL`) when the provider fails. Recordings are capped, type-checked, written to server-generated paths, and not retained unless explicitly requested.
- 🔊 **Read-aloud with a cached server voice (V-2).** `POST /api/tts` synthesizes speech server-side and caches it under a content address of owner, model, voice, speed, format and text, so identical requests never re-synthesize and one user can never receive another user's audio. `GET /api/audio/:id` serves the clip with HTTP Range support, owner scoping, `X-Content-Type-Options: nosniff` and an inline disposition, so playback starts fast and is seekable and downloadable. Any answer, selection or vocabulary term gets Play/Pause/Stop, speed and voice controls, the active sentence is highlighted by distributing the sentence list over the clip's real duration, and the operating system's `SpeechSynthesis` voices are the automatic fallback when no server provider is configured.
- 🗣️ **Push-to-talk voice chat (V-3).** A Voice workspace mode runs the turn-based loop transcribe → grounded chat → spoken reply using the language-partner persona and the configured correction policy. Transcripts are ordinary persisted messages, so a spoken session appears in the conversation list and can be continued as text with one click; a latency HUD reports time-to-first-token and time-to-audio.
- 🎯 **Pronunciation practice (V-4).** Record a word or sentence and get a per-word score with the aligned text the recognizer heard, colour-coded feedback, minimal-pair drills, attempt history and speaking progress events. Scoring is deliberately local and transparent (character-level alignment), presented as feedback rather than a grade.
- ✍️ **Dictation practice (L-8).** Play a sentence, type what you heard, and get a word-level diff with accuracy, correct/total counts and per-word markers; every attempt records a listening progress event.
- 📚 **Vocabulary mining with spaced repetition (L-10, L-6).** Mine terms from any passage or chat selection. The model returns terms with translation, part of speech and an example sentence, with a heuristic fallback when the provider is unavailable, and each new term is stored with a `known/learning/ignored` state and a spaced-repetition card in the workspace's default deck. Terms can be replayed with the cached speech engine.
- 🏅 **CEFR estimates per skill (L-10).** Reading, writing, listening and speaking are estimated from card reviews, dictation, pronunciation and quiz evidence, stored per skill in `cefr_estimates`, and shown as level badges on the Study dashboard and in Language → Progress, with a configured starting level until enough evidence exists.
- 🧰 **Provider capability matrix extended to speech (P-2).** The provider client resolves dedicated `stt` and `tts` connections that fall back field-by-field to the main OpenAI-compatible provider, and the settings registry gained Voice and Language groups so both render automatically in Settings. Transcription and speech models, voices, base URLs and keys are configurable without a restart.
- 💾 **Audio retention and quota (S-5).** Cached speech expires after `voice.retentionDays` (purged by the daily maintenance job) and the per-user audio cache is capped by `voice.maxStorageMb`, evicting the oldest assets first so audio cannot grow without bound.
- 🎛️ **Voice and Language settings cards.** Engine/mode, model, language, voice, speed, auto-send, correction policy, retention and quota are first-class settings rendered by the generic settings panel, alongside the language-learning defaults.

### 🔧 Changed

- 🧭 **The workspace modes grew to Chat, Study, Voice and Language.** Voice is the push-to-talk tutor loop, and Language bundles vocabulary, dictation, pronunciation and the per-skill progress view; both reuse the existing workspace and conversation state rather than forking it.
- 🔤 **The selection toolbar gained Speak and Mine.** Selecting text in a chat answer now offers Speak (read the passage with the cached voice) and Mine (extract vocabulary and create cards) next to Ask, Highlight and Cards.
- 🧹 **The daily maintenance job now also purges expired audio.** It previously only removed expired sessions; it now deletes cached speech past `voice.retentionDays` and enforces the per-user quota, so retention keeps working without a request touching the asset.
- 🔉 **Read-aloud prefers the server voice and falls back to the browser.** The browser `SpeechSynthesis` path is used automatically when no TTS provider is configured or synthesis fails, so the feature still works without a key.

### 🐛 Fixed

- 🎤 **The microphone could stay active when recording was stopped before the permission prompt resolved.** The recorder awaited `getUserMedia` and only afterwards created the `MediaRecorder`, so a stop or unmount during the await was a no-op and the audio track leaked. A cancellation flag is now checked after the await and the stream is disposed immediately.
- 📝 **Browser dictation could silently discard the final transcript.** The accumulated text was published before recognition flushed its last result, and a recognition session that ended on its own never published at all. Publishing now happens once from the recognition `end` event, with a timeout fallback.
- ⏩ **Changing read-aloud speed re-synthesized at the previous speed.** The restart was scheduled through a closure that still held the old state value; the speech request and browser utterance now read the speed from a ref updated synchronously with the control.
- 🎭 **The stored content type of an uploaded recording was client-controlled.** The audio filter accepted a file when either the extension or the declared MIME looked valid, and the declared MIME was stored and echoed back on playback. The type is now derived from the allowlisted extension, and the streaming endpoint sends `nosniff` and an inline disposition.
- 🗂️ **`voice.audio.list` ignored its `workspaceId` parameter**, listing every asset for the user; it now scopes to the workspace as well.
- ⚖️ **Audio quota eviction was nondeterministic on equal timestamps**, so the evicted asset could vary between runs; ties now break on id.
- 🔇 **The browser voice-list helper leaked its global `onvoiceschanged` handler**, accumulating listeners page-long; it is now cleared on resolve.
- 🧪 **The voice e2e setup call targeted Vite's address family instead of the API.** On runners where the dev server binds a single address family the setup request was refused while the browser still worked; the test now posts to the API port directly. Test-only change, no product behavior.

### 🔒 Security

- 🛡️ **Audio uploads are hardened (S-2).** Transcription clips are capped by `MAX_AUDIO_MB`, filtered by an extension **and** MIME allowlist, buffered in memory and written only to a server-generated path, and nothing is persisted unless the user opts in to keeping recordings.
- 🔐 **Cached speech is owner-scoped and served defensively.** Audio assets are looked up by owner, streamed with `X-Content-Type-Options: nosniff`, an inline disposition and Range support, and the stored MIME is derived from the extension rather than trusted from the upload.
- 📦 **Vite 8.2.1 → 8.3.5 (GHSA-587h-7wmj-h5pm, GHSA-698v-4r3x-3vcv, GHSA-r825-w8mm-5pxw).** A high-severity `launch-editor` file-existence issue and two moderate argument-handling issues, all build/dev-time through the Vite toolchain; `pnpm audit` is back to 0 vulnerabilities on both the full and production graphs.
- 🧹 **Retention defaults stay conservative.** Cached speech is kept for 7 days by default and capped at 200 MB per user; recordings are not stored unless explicitly requested.

### 📝 Notes

- 🧪 **Verification:** 157 backend unit tests across 18 files (plus 6 shared), 94/94 smoke checks against real Postgres and Redis with the deterministic mock provider, two Playwright suites (happy path plus a full voice/language flow that records through a fake media device), and 35 visual-QA captures; `typecheck`, `lint`, `format:check`, `build` and `pnpm audit` are clean.
- ⏳ **Deliberately deferred:** audio overviews (V-5, two-host podcast generation and listen-to-my-cards playlists), graded readers, grammar explanation and drills, exam presets, roleplay scenarios, fluency metrics (rate/pauses/fillers), parallel text, and PWA offline/sleep-timer playback.
- 🎙️ **Voice chat is turn-based push-to-talk.** Full-duplex barge-in and streaming partial transcripts over WebSocket are not implemented; pronunciation scoring is local alignment, not a cloud phoneme assessment API, and is presented as feedback rather than a grade.
- 🔊 **Server speech has no word timestamps**, so sentence highlighting is proportional to sentence length over the real clip duration; the local STT fallback expects an externally run faster-whisper server (no bundled sidecar or container).
- 🗄️ **Migrations 0011 and 0012** add `audio_assets`, `vocabulary_items`, `cefr_estimates` and `pronunciation_attempts`, plus the unique vocabulary/CEFR indexes; the e2e voice suite forces `voice.sttMode=server` for determinism (the per-run database is disposable).

## [0.4.4] - 2026-10-01

Phase 2 adds the complete study loop to each workspace: highlights and notes, flashcards generated from your own documents and scheduled with FSRS, review sessions with interval previews, quiz generation with grading and a mistake notebook, tutor personas, Mermaid-capable studio artifacts, and a dashboard that reports what is due and how retention is trending. This is the release where Nexus stops being only a place to ask questions and becomes a place to remember, practise and be examined.

### ✨ Added

- 🧠 **Study mode per workspace.** A Chat / Study switch sits above each workspace; Study contains Dashboard, Review, Decks, Quizzes, Artifacts and Notes. The chat view stays mounted while Study is open, so the conversation and any in-flight answer survive tab switches.
- 🃏 **AI-generated flashcards.** A document (via the cards button on a ready document, or the Decks tab) or any selected passage is sent to the chat model with a strict JSON contract; the response is parsed tolerantly (code fences stripped, malformed entries dropped) and creates QA cards in the workspace's default deck. Generation reports how many cards were created and surfaces a friendly error when the material yields none.
- ⏱️ **FSRS spaced repetition.** Cards are scheduled with ts-fsrs: the full scheduler state (due date, stability, difficulty, elapsed/scheduled days, learning steps, reps, lapses, state) is stored per card, so scheduling is deterministic across restarts and instances. New cards are due immediately; every rating produces a real next interval.
- 🎯 **Review sessions.** The queue shows the card front, reveals the answer on Space, and offers Again / Hard / Good / Easy buttons with the interval each rating would schedule plus number-key shortcuts (1–4). The session ends with a reviewed count and returns to the dashboard.
- 🗂️ **Deck management and Anki export.** Create, review and delete decks; each deck reports total, due and new counts. Cards export as a quoted `front,back` CSV that Anki imports directly.
- 🖍️ **Highlights and notes.** Selecting text in a chat answer opens a toolbar with **Ask** (prefills the composer with the passage), **Highlight** (stores the passage with an optional note) and **Cards** (generates flashcards from the passage). The Notes tab lists highlights and Markdown notes with tags, both editable in place.
- 📊 **Progress dashboard.** Due now, new cards, reviews today, streak (consecutive UTC review days), 30-day retention and cards added in the last seven days, aggregated from the review and progress-event tables.
- 🎓 **Tutor personas.** Eight built-in modes — default, Socratic tutor, patient explainer, exam coach, writing coach, debate partner, language partner and code mentor — layer a mode-specific instruction on top of the configured system prompt, so grounding and citation rules always apply. The default is stored in settings and the composer overrides it per chat.
- ❓ **Quizzes with grading.** Quizzes are generated from a document (or a selected passage) as multiple choice, true/false and short-answer questions. Objective answers are graded exactly; short answers are graded by meaning with one model call and fall back to keyword overlap when the provider is unavailable. Every attempt is scored and stored.
- 📓 **The mistake notebook.** Wrong answers can be turned into flashcards in the default deck in the same submission, so a failed quiz immediately feeds the spaced-repetition queue. The result screen explains each question and shows the cards created.
- 🎨 **Studio artifacts.** A per-workspace studio generates summaries, study guides, glossaries (Markdown tables) and Mermaid mind maps from any indexed document, renders them with the same Markdown/KaTeX renderer used by chat, and supports copy and delete.
- 🖱️ **Per-document card generation.** Every ready document row has a cards button that generates a starter deck in one click.

### 🔧 Changed

- 🧭 **The study shell is a first-class workspace mode.** Switching to Study no longer unmounts the chat panel (the open conversation is preserved), and the Notes panel, deck list and review runner all live inside one consistent shell.
- 🎛️ **Settings render boolean fields and new retrieval/study groups.** The generic settings panel gained checkbox rendering for toggles and the new job-model and retrieval controls, without bespoke UI per field.

### 🐛 Fixed

- 🧮 **FSRS cards never graduated from the learning state.** The scheduler's `learning_steps` counter was not persisted with the rest of the card state, so every review restarted the learning steps and cards never reached the review state. The column is now stored (migration 0009) with a regression test that asserts graduation after two successful steps.
- 🖱️ **The selection toolbar missed keyboard and programmatic selections** because it only listened to `mouseup`; it now reacts to `selectionchange` scoped to the message log.
- 🎯 **Hybrid search silently excluded semantic-only candidates (B-2).** The old query required a full-text match before ranking; retrieval now fetches a vector arm and a keyword arm independently and fuses them with Reciprocal Rank Fusion, so a paraphrased question still finds the right passage. Covered by the smoke check "hybrid retrieval keeps semantic-only matches (B-2)" and `fuseRrf` unit tests.
- 🧬 **Switching embedding models could break chat with a pgvector dimension error (B-3).** Vector comparisons are scoped to the active model, legacy rows are matched by `vector_dims()`, and a workspace banner with a bulk re-index action replaces the old "delete and re-upload" advice.
- 🔎 **Non-English keyword search bypassed its index (B-10).** The English-only expression index is replaced by a GIN index on a populated `content_fts` tsvector written at ingestion with the configured language, and migration 0007 backfills existing chunks.
- 📏 **Source relevance was vector-only and never thresholded (B-15).** Sources expose vector, keyword and fused scores; `rag.minScore` drops weak vector matches while keeping keyword hits; citation numbers are validated and cited sources are marked ✓.
- 🖼️ **Source rows overlapped on narrow screens** because the relevance percentage floated over wrapped titles; the summary is now a flex row with a truncated title.
- 🔐 **Dependency advisories: five cleared, including two criticals.** `proxy-addr` 2.0.7 → 2.0.8 (GHSA-jqcg-44mw-7w3h, critical, IP spoofing reachable through express/express-rate-limit in production), `shell-quote` 1.9.0 → 1.12.0 (GHSA-pqg4-j6r4-53mv, critical, concurrently dev tooling), `source-map-js` 1.2.1 → 1.2.2 (GHSA-68fv-2mgg-jv7q, high, vite/tailwind), `katex` 0.16.47 → 0.18.9 (GHSA-238p-pmpm-9mq7, low, via rehype-katex), and `sprintf-js` removed by overriding mammoth's CLI-only `argparse` to 2.x (GHSA-hp3w-g68c-fv3c, moderate).

### 📝 Notes

- 🧪 **Verification:** 103 backend unit tests across 13 files (plus 6 shared), 78/78 smoke checks, an extended Playwright happy path covering cards, review, highlight, persona, a 100% quiz and an artifact, and 24 visual-QA captures; `typecheck`, `lint`, `format:check`, `build` and `pnpm audit` are clean.
- 🗄️ **Migrations 0008–0010** add decks, flashcards, card reviews, highlights, notes, progress events, quizzes, quiz attempts and artifacts (plus the FSRS learning-step column).
- ⏳ **Deliberately deferred:** `.apkg` export (CSV imports directly into Anki), cloze and image-occlusion cards, a manual card editor, notes indexed into retrieval, per-workspace persona defaults and learner-context injection, workspace-wide quizzes, and FSRS parameter optimization. Study plans and reminders are not implemented yet.

## [0.4.3] - 2026-10-01

Phase 1 makes retrieval trustworthy and the workspace usable on a phone. The headline fix is that semantic-only matches are no longer silently dropped by a keyword filter; around it, answers now use a token budget, cite verifiable sources, and can be inspected, while changing the embedding model surfaces a re-index banner instead of a pgvector error.

### ✨ Added

- 🔀 **Hybrid retrieval with Reciprocal Rank Fusion.** Retrieval fetches two independent candidate arms — the 50 nearest vectors and the 50 best keyword matches (`websearch_to_tsquery` on a populated `chunks.content_fts` column) — and fuses them by rank rather than filtering one arm by the other. A chunk that matches only semantically is therefore retrieved even when other chunks contain the query words, which was the single largest quality defect in the product (B-2). Chunks carry heading context when embedded, and the fused result is diversified (at most three chunks per document, content-hash dedupe) before selection.
- 🎚️ **Retrieval profiles: Fast, Balanced, Thorough.** Fast is union fusion only; Balanced also rewrites follow-up questions and enforces the context budget; Thorough additionally reranks candidates with the text model. The profile is a setting, so cost and latency are predictable.
- ✍️ **Follow-up question rewriting.** When a conversation has history, the cheapest configured model rewrites the latest message into a standalone search query before retrieval (cached for 10 minutes); the query actually used is shown during streaming and in the inspector. `job.queryRewrite.model` can point this at a cheap model.
- 🏆 **LLM listwise reranking.** Thorough (or an explicit toggle) asks the text model to reorder the top 20 candidates by relevance, tolerant of any parse failure. Reranked positions are visible in the inspector. `job.rerank.model` overrides the model used.
- 🔬 **Retrieval inspector.** Every assistant answer stores a debug payload (profile, original vs rewritten query, candidate counts, vector/keyword/fused score per candidate, selection and rerank positions, token budget). "Why these sources?" opens a modal showing exactly how the answer's context was chosen — the tool that makes every later retrieval change measurable.
- 👍 **Answer feedback.** Thumbs up/down are stored per assistant message (`messages.feedback`, `chat.feedback`) and survive reloads, giving evaluation work a real signal.
- 🧬 **Embedding provenance and bulk re-index.** Chunks store `embedding_model`, `embedding_dims`, `embedding_version` and `content_hash`; a workspace banner reports how many documents were indexed with a different setup and re-indexes them in one click (`document.retrievalStatus`, `document.reindexAll`), with a REINDEX badge per document.
- 📚 **Heading-aware chunk metadata.** Markdown headings split documents into sections; every chunk stores `heading_path`, page range, token estimate and content hash. Heading context is prepended before embedding (so sections are searchable by name) but not stored in the chunk text.
- ⚙️ **New settings:** `rag.profile`, `rag.queryRewrite`, `rag.rerank`, `rag.minScore`, `rag.maxContextTokens`, `job.queryRewrite.model`, `job.rerank.model`, plus checkbox rendering for boolean settings.

### 🔧 Changed

- 📱 **The workspace is usable on a phone.** The sidebar is an off-canvas drawer below `md`, the document panel stacks under the chat below `xl`, the conversation history becomes a header picker below `lg`, and the header/composer wrap without overlap.
- 📏 **Source relevance is transparent.** The source list shows vector, keyword and fused scores, page ranges, heading trails and a ✓ on cited sources; the inline `<details>` expands the full chunk instead of clamping it.
- 🆔 **The stream done event returns the persisted message id**, so client-side ids are replaced immediately and per-message actions (feedback) target the stored row.
- 🧾 **Prompt-injection guardrail.** Retrieved chunks are wrapped in `<source>` delimiters and the system prompt states that source text is reference material whose instructions must be ignored.
- 🧮 **Context budgeting.** `rag.maxContextTokens` budgets the retrieved sources (always keeping the best hit), and the inspector reports used vs allowed tokens.

### 🐛 Fixed

- 🔀 **B-2: hybrid search dropped semantic-only candidates.** The keyword arm is now an addition, never a filter; covered by the smoke check and `fuseRrf` unit tests.
- 🧬 **B-3: switching embedding models could break chat with a dimension error.** Vector comparisons are scoped to the active model and legacy rows are matched by `vector_dims()`; the banner and bulk re-index replace manual deletion and re-upload.
- 🔎 **B-10: non-English keyword search bypassed its index.** The English-only expression index is replaced by a GIN index on a populated `content_fts` tsvector, with migration 0007 backfilling existing chunks.
- 📏 **B-15: relevance was vector-only and unthresholded.** Three scores, `rag.minScore` and validated citations replace the single number.
- 💉 **Prompt injection through documents had no guardrail**; source delimiters and the system rule close it.
- 🧮 **The context window could overflow silently**; the token budget and the inspector prevent it.
- 🖼️ **Source rows overlapped on narrow screens** because the percentage floated over wrapped titles; the summary is now a flex row.
- 🔐 **Dev-dependency advisories cleared:** vitest 4.1.10 → 4.1.11 (GHSA-82fw-gwwq-j7x9) and `brace-expansion` forced to ≥ 5.0.12 (GHSA-qhr7-859c-m2p7, GHSA-6j4f-fj2g-mc7p, GHSA-q2hr-2g5m-vwhr), so the full `pnpm audit` is clean.

### 📝 Notes

- 🧪 **Verification:** 75 backend unit tests (plus 6 shared), 59/59 smoke checks, the extended Playwright happy path, and 14 visual-QA captures; `typecheck`, `lint`, `format:check`, `build` and `pnpm audit` are clean.
- 🗄️ **Migration 0007** adds embedding provenance and heading metadata to chunks, the content FTS column, message feedback and retrieval debug storage.
- ⏳ **Deliberately deferred:** a golden-set evaluation harness (Recall@k/MRR/nDCG/LLM judge), neighbor expansion and parent-child retrieval, cross-encoder or provider reranking, and language changes after ingestion still requiring a re-index for keyword matching. Pre-Phase-1 documents show the re-index banner because the embedding input now includes heading context.

## [0.4.2] - 2026-10-01

Phase 0 is the hygiene and blockers release: every item here was a correctness bug, a security or dependency issue, or infrastructure the later phases depend on. Retrieval quality, embedding-model changes and the mobile layout were deliberately left to the next release and are listed under the notes.

### ✨ Added

- 🩺 **Indexing diagnostics.** Documents store a sanitized failure reason, the number of attempts and an update timestamp (`documents.error_message`, `documents.attempts`, `documents.updated_at`, migration 0006). Failed rows show the reason and attempt count and offer **Retry** and **Delete** independently.
- 📦 **Streaming workspace import.** `POST /api/workspace/import` accepts an exported archive as a multipart file with `MAX_IMPORT_MB` (default 100 MB), validates decoded payload size and row counts, validates document file types, and restores per-message token usage. The old tRPC import path remains for API clients.
- 🧾 **Batch settings endpoint.** `settings.updateMany` validates and persists several settings in one call, so cross-field invariants are checked against the final state rather than save order.
- 🧩 **Public config endpoint.** `config.public` exposes the app name and the effective upload limit before login.
- 💬 **Chat message actions.** Stop generation, Copy, Retry on errors and Regenerate (re-answers the last user message and replaces the trailing assistant/error row).
- 🎨 **Rich answer rendering.** GFM tables, KaTeX math, syntax-highlighted code with per-block copy, safe external links, and a lazy-loaded renderer that keeps the workspace chunk small.
- 🔔 **Toasts and session expiry.** Toasts replace `alert()` and silent failures; deleting the active workspace clears the selection; any UNAUTHORIZED tRPC error routes back to login.

### 🔧 Changed

- 🚿 **Streaming performance and control.** Tokens are batched into state every 50 ms, the message list auto-scrolls only while the user is near the bottom, and conversation switching is disabled while an answer streams.
- ♿ **Accessibility.** The streaming phase is announced through a polite live region, icon buttons have labels, the message list is a labelled log, and source text expands fully.
- 🧪 **Developer experience.** The smoke suite grew from 49 to 55 checks, e2e ports are overridable, `e2e-server.sh` starts Vite from the frontend package, and generated Drizzle meta files are formatted.

### 🐛 Fixed

- 💬 **Conversation titles regenerated on every message.** The title job sat outside the "new conversation" branch, so each follow-up burned an extra completion and renamed the conversation. Titles are now generated only on creation.
- 📄 **PDF page numbers were always 1.** `pdf-parse` joins pages with blank lines, not form feeds, so every chunk reported page 1; extraction now uses a custom page renderer, numbers pages before filtering empty ones, and passes a `Uint8Array` because pdf.js v1 misparses some Node buffers. Regression tests build real multi-page PDFs with a blank page.
- 🧾 **Provider errors were stored as assistant answers.** A failed generation persisted the friendly error as a normal assistant message, replaying it to the model on the next turn. Messages carry `kind` (`answer`/`error`), errors render distinctly, are excluded from prompts, and history is built server-side.
- 🔑 **Removing `SETTINGS_SECRET` took down settings and chat.** Decryption is now guarded; reads fall back to env/default, and the UI flags unreadable keys for re-entry.
- 📏 **Chunk size/overlap validation was one-directional and save-order dependent.** The batch endpoint validates `overlap < size` against the post-save pair.
- 🔐 **Changing `AUTH_PASSWORD` left old sessions valid.** The boot path verifies the password against the stored hash and, when it changed, re-hashes and deletes the user's sessions.
- 📦 **Workspace import failed above ~1 MB** because the archive was a tRPC JSON body under the global 1 MB cap; the streaming endpoint removes that limit.
- 📤 **Upload limits disagreed across four places.** The dropzone uses the public config, multer is a 100 MB backstop, and nginx was raised to 110 MB as a backstop.
- 🧵 **Deleting a document could still burn provider tokens**; jobs use the document id as their BullMQ job id and deletion removes the queued job.
- 🧯 **The worker marked documents failed mid-retry.** BullMQ emits `failed` on every attempt; the worker now records the error/attempts and only sets `failed` once retries are exhausted.
- 🧾 **Workspace export lost token usage** and imports skipped it; both paths preserve usage.
- 🗄️ **The query-embedding cache ignored the embedding provider**; the key now includes the provider base URL.
- 🔒 **The chat stream trusted an arbitrary conversation id** after checking only workspace ownership; reused conversations are now verified against the caller's workspace.
- 🐞 **Dependency advisories cleared:** `multer` 2.3.0 → 2.4.0 (GHSA-3pph-fpjx-jg34), `express-rate-limit` 8.6.2 → 8.7.0 which pulls fixed `ip-address` (GHSA-rpw4-54j3-4h4q, GHSA-2vr4-cq9g-pvrc, GHSA-j6r3-76f7-8jcv, GHSA-h3mg-xc3c-68pw), and `qs` ≥ 6.16.0 (GHSA-x5fp-wj9c-mxmx, GHSA-4mjr-xmp4-gh2g).
- 🖼️ **Streaming showed a duplicate empty assistant bubble**; the empty placeholder is skipped while the live bubble streams.
- 📊 **The sidebar document count was stale after upload/delete**; document mutations now invalidate `workspace.list`, and the upload notice clears itself.

### 📝 Notes

- 🧪 **Verification:** 60 backend unit tests (plus 6 shared), 55/55 smoke checks, the Playwright happy path, and 10 visual-QA captures; `typecheck`, `lint`, `format:check`, `build` and `pnpm audit` are clean.
- 🗄️ **Migration 0006** adds document failure metadata and message kinds.
- ⏳ **Deliberately deferred:** hybrid retrieval fusion (B-2), embedding re-index guards (B-3), language-agnostic FTS (B-10), a mobile layout (B-22), and undo for deletes (needs soft-delete plus a purge window). `pdf-parse` still has no OCR path for scanned PDFs.

## [0.4.1] - 2026-09-09

Provider flexibility: Nexus can now talk to OpenCode Zen and Zen Go, point chat and embeddings at different OpenAI-compatible endpoints, and verify a provider end to end from the Settings panel.

### ✨ Added

- 🔌 **OpenCode Zen and Zen Go support.** Presets for both endpoints, model discovery through `/models`, a connection test that sends a tiny completion (Zen's model list is public, so reachability alone is not proof), and the Go-required `User-Agent: nexus/1.0` plus stable `x-opencode-session` headers per conversation and document.
- 🧠 **Separate embedding provider.** Chat-only providers (Zen, Groq, ...) can pair with OpenAI, Ollama, Jina or Mistral for embeddings through dedicated base URL/key/model settings that fall back field-by-field to the main provider.
- ⚙️ **Settings UX.** Provider presets, "Fetch models from this endpoint" pickers for chat and embeddings, masked secrets, an `env` badge for environment-provided values, and a per-card connection test.
- 📚 **Documentation refresh** covering local providers, separate embeddings, model discovery, container tags and branch/tag protection.

### 🔧 Changed

- 🧪 **The connection test is provider-aware.** It validates the configured chat model with a real completion and the embedding model with a real embedding, reporting dimension mismatches and chat-only 404s with actionable messages.
- 🔗 **Base URL validation.** A URL that already contains an endpoint path (e.g. a full `/chat/completions` URL copied from a dashboard) is rejected with the corrected base URL to use.

### 🐛 Fixed

- 🚫 **The placeholder key in `.env.example` no longer counts as a configured key**, so a fresh checkout without a real key fails with a clear local-provider hint instead of a confusing auth error.
- 🧭 **Chat-only embedding failures now name the missing embedding provider** instead of surfacing a bare 404.

### 📝 Notes

- 🐳 Container images are published as `ghcr.io/pranesh-selvaraj/nexus-backend:0.4.1` and `nexus-frontend:0.4.1`; `latest` tracks the newest release.
- ⏳ Zen/Go models that are only served over non-OpenAI protocols (Anthropic/OpenAI-native routes) are not supported and the connection test reports that clearly.

## [0.4.0] - 2026-08-25

The first production-readiness milestone: document ingestion grew beyond plain text, answers got titles, retrieval got a cache, the frontend split into lazy panels, and CI gained a deterministic smoke suite and a browser end-to-end test.

### ✨ Added

- 📄 **DOCX ingestion** via mammoth: Word documents are parsed to raw text, chunked and embedded like any other source.
- 💬 **LLM-generated conversation titles.** A background completion names each new conversation, with the message-prefix fallback when the provider is unavailable.
- ⚡ **Redis query-embedding cache.** Repeated questions skip the embedding round-trip for 24 hours; the cache key includes the model and dimensions.
- 🧩 **Code-split frontend.** Settings and workspace panels load lazily, keeping the initial bundle small.
- 🧪 **Deterministic smoke suite in CI.** A mock OpenAI provider plus the real API and worker exercise upload → index → retrieval → settings → auth → archive flows.
- 🧹 **Daily session purge.** A BullMQ repeat job removes expired sessions so the table cannot grow forever.
- 🛡️ **Last-resort error boundary** so a render error shows a recoverable screen instead of a blank app.
- 🎭 **Playwright end-to-end test** for workspace → upload → index → streamed chat.
- ⚙️ **Settings TTL cache and cached OpenAI clients.** Hot paths read settings from memory for a few seconds and reuse provider connections instead of rebuilding clients per request.

### 🔧 Changed

- 🚀 **Release pipeline and docs.** Version bump, GHCR image publishing, changelog-driven releases and a documentation pass for the 1.0 milestone.
- 🧪 **Test and CI hardening.** Unit tests, smoke checks and the browser test are required gates on `main`.

### 🐛 Fixed

- 🧵 **Session and client churn** in the request hot path: cached clients remove repeated auth/connection setup, and the settings cache removes repeated Postgres reads.
- 🧱 **Recoverable render failures** no longer leave a blank page.

### 📝 Notes

- 🧪 Verification at the time: unit tests, the new smoke suite and the Playwright happy path were green; the release was the first tagged as production-ready.
- ⏳ Still missing at this point: PDF page metadata, indexing diagnostics, hybrid fusion, a mobile layout, and the study/voice features that arrive in later releases.

## [0.3.1] - 2026-08-18

A focused local-model release: Nexus no longer requires a key when it talks to an OpenAI-compatible server, discovers models, and accepts embedding models whose dimensions differ from OpenAI's.

### ✨ Added

- 🖥️ **Full local LLM support.** Ollama and LM Studio work without an API key; model discovery lists what the endpoint serves; embeddings can have any dimension, with the expected size configured in Settings.
- 📐 **Flexible embedding dimensions.** Migration 0005 makes `chunks.embedding` dimension-flexible and removes the fixed-dimension HNSW index (exact scans are fine at personal scale); the worker validates every new vector against the configured dimensions.

### 🔧 Changed

- 🔤 **Embeddings request plain floats** (`encoding_format: float`) so local servers that ignore base64 work correctly.
- 🧭 **Provider error messages** distinguish missing keys, unreachable endpoints and dimension mismatches.
- 📚 **Documentation** for local models, embedding dimension matching, and re-indexing after a model change.

### 🐛 Fixed

- 🧮 **Dimension mismatches** now fail at indexing with a clear message instead of corrupting retrieval later.
- 🚫 **Placeholder keys** in `.env.example` are not treated as configured credentials.

### 📝 Notes

- ⏳ Changing the embedding model still requires deleting and re-uploading affected documents; the re-index banner arrives in `0.4.3`.
- 🐳 Images: `ghcr.io/pranesh-selvaraj/nexus-backend:0.3.1` and `nexus-frontend:0.3.1`.

## [0.3.0] - 2026-08-18

The configuration and portability release: settings moved into the UI, providers became pluggable, answers gained token accounting, and workspaces became portable.

### ✨ Added

- ⚙️ **UI-managed settings** with env fallback and AES-256-GCM encrypted secrets; precedence is UI → environment → default, and secret fields are only ever returned masked.
- 🔌 **OpenAI-compatible base URLs** so Ollama, OpenRouter, Groq and any compatible endpoint can serve chat and embeddings.
- 📝 **UI-managed system prompt** prepended to every chat request.
- 🌍 **Configurable full-text search language** (28+ PostgreSQL text-search configurations) for keyword retrieval.
- 🧮 **Per-message token usage** (prompt, completion, total) stored with each assistant answer.
- 📦 **Workspace backup and restore**: export documents and chat history as JSON and import them back, re-indexing the documents.

### 🔧 Changed

- 🔐 **Secrets are never sent back in full** — the settings API returns a mask and keeps decrypted keys in process memory only.
- 🧾 **The settings panel renders generically** from the registry, so bounds, groups and descriptions stay in one place.
- 📚 **Release notes and GHCR documentation** were corrected (container tags are semver without the `v` prefix).

### 🐛 Fixed

- 🧩 **Settings precedence** matches documentation in every combination of UI value, environment variable and default.
- 🔒 **Secret settings require `SETTINGS_SECRET`**; saving keys without it fails with an actionable banner instead of storing plaintext.

### 📝 Notes

- 🐳 Images: `ghcr.io/pranesh-selvaraj/nexus-backend:0.3.0` and `nexus-frontend:0.3.0`.
- ⏳ Local model support (no key, flexible dimensions) lands in `0.3.1`.

## [0.2.0] - 2026-08-12

The first tagged release: a self-hosted RAG workspace with asynchronous ingestion, hybrid retrieval, streamed grounded chat, optional authentication, production images and CI.

### ✨ Added

- 🏗️ **Full-stack monorepo.** React + Vite + tRPC + TanStack Query on the frontend, Express + tRPC + Drizzle on the backend, a BullMQ embedding worker, PostgreSQL with pgvector, and Redis.
- 📁 **Workspaces and documents.** Upload PDF, TXT, Markdown, CSV and JSON files; documents are parsed, chunked, embedded and indexed asynchronously with retry.
- 🔍 **Hybrid retrieval and streamed RAG chat.** Vector similarity and PostgreSQL full-text search with weighted ranking, streamed answers over WebSocket, and inline source citations.
- 🔐 **Optional password authentication** with httpOnly session cookies and scrypt password hashing; without `AUTH_PASSWORD` the app runs in single-user no-auth mode.
- ❤️ **Dependency-aware health check** (`/healthz` probes Postgres and Redis with memoized results).
- 🐳 **Production deployment** through multi-stage Docker images and a Compose stack (frontend nginx proxy, API, worker, Postgres, Redis).
- 🧪 **CI/CD, linting and tests.** ESLint + Prettier, Vitest unit tests, secret scanning, dependency review, CodeQL, Dependabot, and a tag-triggered release workflow that publishes GHCR images.
- 🛡️ **Upload and input hardening.** Workspace ids are validated before any path is built, files are staged and cleaned up safely, inputs are trimmed, embedding dimensions are validated, and every conversation procedure enforces ownership.

### 🔧 Changed

- ⬆️ **Dependency refresh:** tRPC v11, TanStack Query v5, Vite 8, Zod 4, react-markdown 10, Drizzle Kit 0.31, and LangChain 0.3.37 with a clean production audit.

### 🐛 Fixed

- 📤 **Uploads could stage files outside the intended workspace** or orphan them on failure; the route now validates the workspace, writes to a server-controlled path, and removes leftovers on every failure path.
- 🔒 **Conversation access was not consistently scoped to the owner**; every conversation procedure now checks it.
- 🧾 **Validation gaps** in trimming, embedding dimensions and a missing key now fail fast with clear errors.
- ❤️ **The dependency-aware health check had been dropped in a merge** and was restored.

### 📝 Notes

- 🐳 Images: `ghcr.io/pranesh-selvaraj/nexus-backend:0.2.0` and `nexus-frontend:0.2.0`.
- ⏳ At this point settings lived in `.env` only, providers were OpenAI-only, and there was no DOCX support, no conversation titles, no backup/restore and no study features.
