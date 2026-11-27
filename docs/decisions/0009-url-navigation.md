# 0009 — URL navigation: one route table, `history.pushState`, and a conversation link

- **Status:** Accepted
- **Date:** 2026-11-27
- **Phase:** 11b (navigation, `v0.4.16`)
- **Issues:** #106

## Context

The learning portal navigated with React state (`page`, `topicId`, `topicIntent` in `App`). Only two things had a real address: the public share page (`/share/<token>`, added in Phase 7a) and the invitation page (`/invite/<token>`, Phase 11a), both matched with an ad-hoc regex before the auth gate.

The consequences were user-visible:

- A refresh always landed on Home, so a learner reviewing cards lost their place every time the browser reloaded, the PWA was re-opened, or a link was pasted.
- Nothing inside the app could be linked: no "open this topic in Language mode", no "here is that explanation", no bookmark.
- Back/Forward did nothing useful because there was no history to walk.

## Decisions

### 1. One pure route table, parsed and rendered in both directions

`apps/frontend/src/app/routes.ts` exports a `Route` discriminated union, `parsePath(pathname)` and `pathFor(route)`:

| Path                              | Route                                            |
| --------------------------------- | ------------------------------------------------ |
| `/`                               | `home`                                           |
| `/topics`                         | `topics`                                         |
| `/topics/:id`                     | `topic` (Learn)                                  |
| `/topics/:id/practice`            | `topic` (Practice, dashboard)                    |
| `/topics/:id/practice/:studyTab`  | `topic` (Practice, `review`/`decks`/`quizzes`/…) |
| `/topics/:id/voice`, `…/language` | `topic`                                          |
| `/conversations/:id`              | `conversation`                                   |
| `/settings`                       | `settings`                                       |
| `/share/:token`, `/invite/:token` | public routes, rendered outside the auth gate    |

**Why:** a URL is a small, testable data structure. Keeping the parse/build pair pure means the mapping is unit-tested without a browser, and it removes the three hand-rolled regexes the shell used to carry. Unknown paths become `notFound` with a real screen instead of a blank page, and an unknown _mode_ segment (`/topics/:id/nonsense`) falls back to Learn rather than 404 — a stale bookmark should not dead-end.

**Consequences:** the route table is the only place a path is spelled out; adding a screen means adding a case to `parsePath`, `pathFor` and `portalPageFor`. No router dependency was added: the app has a single shell with six destinations, and a ~60-line pure module is smaller than the library plus its migration.

### 2. `useRoute` owns `window.history`; navigation is a state update

`apps/frontend/src/app/use-route.ts` holds the current `Route`, listens for `popstate` (Back/Forward), and exposes `navigate(route, { replace })`, which writes the URL and updates state. `replace` is used for redirects the learner must not return into (an accepted invitation, whose token is spent).

**Why:** browsers are the source of truth for history, and React must not disagree with the address bar. One module talking to `history` means the rest of the app is testable and the mobile drawer, the sidebar highlight and the URL cannot drift apart.

**Consequences:** every navigation is a state update and a `pushState`; screens that keep local state (a running chat stream, an open review session) must not be remounted by a URL change. The shell therefore renders **one keyed `TopicPage`** and derives its props from the route, rather than rendering a different element per route.

### 3. A conversation is addressed by its id alone

`/conversations/:id` carries no topic: `chat.byId` resolves the conversation to its workspace server-side and re-checks access, returning `404` for a conversation the caller cannot see. The client passes that workspace id to `TopicPage` and the id to `ChatPanel` as the initial conversation.

**Why:** a conversation link should be short and stable. Putting the workspace in the path would let a stale or tampered pair disagree with the database; resolving it server-side keeps one ownership check in the place that already owns it.

**Consequences:** the route is only rendered once `chat.byId` resolves; while it loads the shell shows the boot splash, and a missing or foreign conversation shows a "This conversation is not available" screen with a way home (never a blank page). The sidebar's History list now writes this URL when a conversation is opened, so the address bar reflects the explanation being read.

### 4. Mode is a controlled prop, not page state

`TopicPage` no longer owns its tab: `App` passes `tab` (and an optional `studyTab` deep link) and receives `onTabChange`, which rewrites the URL. The Learn view keeps the chat mounted while other modes are shown, so an in-flight answer survives a mode switch.

**Why:** the address bar and the visible mode must agree on first paint and after Back. Keeping the tab in both places would need a sync effect and would still fight the browser on `popstate`.

**Consequences:** the page is keyed by workspace id only. Switching modes, or moving between a conversation link and a mode URL, reuses the mounted component — that is what keeps the stream alive, and it is the property the Playwright happy path pins (a conversation opened from the History list, then Practice, then Learn, still shows its answer).

## Alternatives considered

- **`react-router-dom`.** Rejected for now: one shell, six destinations, no nested layouts, no data loaders; the dependency would add a second source of truth for paths next to the existing regexes instead of removing them.
- **Hash routing (`#/topics/…`).** Rejected: the app is served by nginx with a SPA fallback already, and hash URLs are ugly in shared links and invisible to the server.
- **Keeping state and syncing it to the URL on change.** Rejected: two sources of truth, and Back would need an effect that fights the state update.
- **`/topics/:id/conversations/:id`.** Rejected: the pair can disagree; resolving the topic from the conversation is one query, already access-checked.

## Verification

- Unit: `routes.test.ts` round-trips every route the shell can produce (10 cases), covers trailing slashes, unknown modes, sub-views outside Practice, public tokens, and the `notFound` fallback, plus `portalPageFor` for the sidebar highlight.
- Playwright (`e2e/deep-links.spec.ts`): a topic deep link survives a reload, `/practice/notes` opens the notes sub-view, mode clicks rewrite the URL, Back/Forward walk the history, Home and Settings reload in place, an unknown path shows "Page not found" with a way home, and an unknown conversation shows its own screen.
- Smoke: `chat.byId` resolves a seeded conversation to its topic and returns `NOT_FOUND` for an unknown id.
- The full Playwright suite (8 specs) passes, including the chat-stream happy path that navigates Practice → Learn after opening a conversation from the History list.

## Deliberately not included

- **A dedicated library mode.** The issue lists it as optional; the sources rail already exposes every document per topic, and a cross-topic library with its own filters deserves its own design pass (and a decision about whether it is a route, a panel, or both).
- **A copy-link affordance** on topics/conversations. The URLs work; surfacing "copy link" in the header is UI polish that belongs with the next navigation pass.
- **i18n/RTL (#105)**, which stays with the rest of Phase 11b's follow-up work.
