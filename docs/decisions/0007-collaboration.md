# 0007 — Collaboration: comments, an append-only audit log and email invitations

- **Status:** Accepted
- **Date:** 2026-11-21
- **Phase:** 11a (collaboration, `v0.4.15`)
- **Issues:** #102, #103

## Context

Phase 10 introduced workspace memberships with three roles (`owner`, `editor`, `reader`), enforced server-side on every workspace-scoped operation. That made a topic shareable, but it left three gaps that make a shared topic awkward in practice:

1. **No discussion.** A reader who does not understand a highlighted passage can only ask the chat, which answers from the corpus; there is no way to reply to the person who wrote the note.
2. **No history.** An owner can add, demote and remove members, but nothing records who did what. "Who removed my access?" cannot be answered after the fact, and a compromised owner account leaves no trace.
3. **Members must already exist.** Adding by email only works for an account created beforehand, and a closed instance (`ALLOW_REGISTRATION=false`) has no way to onboard the second person at all.

## Decisions

### 1. Comments are workspace-scoped and anchor to `(target_kind, target_id)`

One `comments` table with `workspace_id`, `target_kind` (`note` | `highlight`), `target_id`, author, body, timestamps. The anchor is validated against the workspace before insert, so a reader cannot attach a comment to a note id from another topic.

**Why:** the anchor set is expected to grow (chat messages, quiz questions). Two nullable foreign keys would make every new anchor a migration and make the "which column is set" invariant unenforceable. The workspace id on the row lets the guard and the counts query stay single-table, and the target table's own cascade removes the comments with the note.

**Consequences:** referential integrity for the anchor is enforced in the service (a target can be deleted while comments exist only through the cascade, which removes them), not by a foreign key. A partial index per kind (`(workspace_id, target_kind, target_id, created_at)`) keeps the thread query indexed.

### 2. Readers may comment; only the author edits; the owner can moderate

Commenting requires `reader` (the lowest role). Editing requires being the author. Deleting requires being the author **or** the workspace owner.

**Why:** a comment is participation, not a change to the topic's material — the same reasoning that lets a reader ask questions. Blocking it would make a shared topic read-only, which defeats the point. The owner keeps a moderation path so a hostile member cannot park abuse in a topic the owner controls.

**Consequences:** readers can write rows. Rate limiting and body caps (4 000 characters) apply, and the notes/highlights list carries a per-row `commentCount` computed in one grouped query, so a long thread costs nothing to display.

### 3. The audit log is append-only in the database, not by convention

`workspace_audit_events` records memberships and invitations with the actor and target **labels captured at write time** (`actor_label`, `target_label`), plus action-specific `details` (role before/after, invited address). A trigger raises on every `UPDATE`, and on `DELETE` unless the topic itself no longer exists (the cascade from deleting the topic removes its history).

**Why:** "we promise not to update it" is not a security property. The trigger makes rewriting history impossible for any code path, including a future one written in a hurry. Labels are denormalised so the row survives the account being deleted — the log must not change when the person it names goes away, and an account deletion must not be blocked by its own history.

**Consequences:** agent-side rows for non-recipients (the invited address before acceptance) carry a label only, no user id. Reads are owner-only (`403` for editors and readers) because the log enumerates people and roles. Deleting a topic deletes its history, which is the documented retention boundary; there is no separate audit export yet.

### 4. Invitations are single-use bearer tokens with an expiry, not accounts

An owner invites an address: `workspace_invitations` holds the visible fields plus a sha256 token hash, `expires_at` (default 7 days, 1–30 allowed), and `accepted_at` / `revoked_at`. The link is `/invite/nxi_…`. Accepting creates the account if the address has none, adds the membership with the invited role, marks the invite accepted and opens a session.

**Why:** it works for someone who has not signed up, and it is narrower than open registration — the owner decided exactly who joins and as what. A single-use token with an expiry limits the blast radius of a forwarded link. At most one _pending_ invite exists per `(workspace, email)` (partial unique index), so re-inviting cannot leave two live links.

**Consequences:**

- Accepting **bypasses `ALLOW_REGISTRATION`**: an explicit invitation from an owner is the permission. This is a deliberate exception, documented in `SECURITY.md`.
- An address that already has an account must supply that account's password, which proves ownership of the mailbox before the membership is granted.
- Mail is optional. Without `SMTP_URL` nothing is sent and the one-time link is returned to the owner (shown once, copyable) — a single-node install needs no mail provider. With SMTP configured the link is never returned by the API.
- The token is stored hashed, the accept endpoint is rate limited (10 attempts / 15 min) like login, and every create/revoke/accept writes an audit row.

## Alternatives considered

- **Comments as a column on notes/highlights.** Rejected: no authorship, no timestamps, no threading, and it changes the note's own edit permissions.
- **Read-only comment role.** Rejected: discussion is the feature; moderation plus rate limits cover the abuse case.
- **Audit rows with foreign keys and `ON DELETE SET NULL`.** Rejected after trying it: a cascade from the account deletion is an `UPDATE`, which the append-only trigger rightly refuses, so the two guarantees conflict. Capturing labels resolves it without weakening either.
- **Audit log readable by every member.** Rejected: the log names people and their roles, which is administration data.
- **Invitations as pending accounts.** Rejected: it would create users that cannot sign in and complicate every ownership query for a transient state.
- **Accept only for people with accounts.** Rejected: that is exactly the Phase 10 gap this closes.

## Verification

- Unit: invitation lifecycle precedence and token shape (`invitation.service.test.ts`).
- Smoke (real Postgres, no mail server): a member comments, cannot delete another member's comment, cannot edit it, comment counts appear in the notes list, the author can delete their own; owners read the audit trail and see `member.added`, `member.role_changed`, `member.removed` and `invitation.created/accepted/revoked`, while a non-owner gets `FORBIDDEN`; an invite is created with a one-time link, previews without a session, creates the account and membership, cannot be replayed (`409`), and a revoked invite returns `410`.
- Visual: comment thread in the notes panel, invitation section and activity list in the Members dialog, and the invite landing page (`/invite/…`) at desktop and mobile.
