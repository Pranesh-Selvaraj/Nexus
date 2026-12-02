# 0016 — The settings-encryption key is managed, or generated once

- **Status:** Accepted
- **Date:** 2026-12-02
- **Phase:** post-`v0.4.21`
- **Issue:** #175, #178
- **Related:** supersedes the "requires `SETTINGS_SECRET`" behaviour described in README/SECURITY before this change

## Context

Provider keys and webhook signing secrets are encrypted at rest with AES-256-GCM
under a key derived from `SETTINGS_SECRET`. Requiring that variable to be set by
hand was a footgun in the one moment it mattered: a fresh self-hosted instance
answered `SETTINGS_SECRET is not set - add it to .env …` when the user was trying
to paste a provider key, which is exactly when they are least interested in
editing deployment files. A user hit this after configuring a provider endpoint
and could not save the key at all.

The alternative — writing plaintext keys when no secret exists — is not an
option: it would put credentials in the database unprotected and silently.

## Decision

Resolve the key in this order:

1. **`SETTINGS_SECRET`** from the environment. Unchanged, and still the right
   choice for any deployment that manages secrets deliberately, and the only
   workable choice when several instances share a database.
2. **`SETTINGS_SECRET_FILE`**, when set, pointing at a key file.
3. **`<UPLOAD_DIR>/.settings-secret`**, generated on first use (32 random bytes,
   hex, mode `0600`, directory `0700`), created with `wx` so two processes cannot
   both win the race — the loser reads the winner's key.

The resolver caches the key for the process. `settings.permissions` reports
`secretsKeyFromFile`, and the panel says which mode is in effect instead of
showing a banner that blocks saving.

When no key can be resolved (read-only filesystem and no environment value), the
error names both remedies (`SETTINGS_SECRET` or a writable
`SETTINGS_SECRET_FILE`) rather than instructing a `.env` edit.

## Why the uploads directory

The key has to live somewhere durable that is already part of the deployment's
data. `UPLOAD_DIR` is the mounted volume in the compose/Helm recipes, so the key
travels with the documents and the database dump it protects, and a redeploy does
not orphan stored secrets. It is not served: media routes resolve specific files
by id, and the directory is not listed.

## Consequences

- A fresh instance can store a provider key without editing `.env`. The generated
  file is gitignored and documented; deleting it is equivalent to rotating the
  key, which makes existing stored secrets unreadable and prompts for re-entry.
- An instance that had no `SETTINGS_SECRET` and had **already** stored secrets
  under a key it no longer has cannot decrypt them; the panel's
  `decryptionFailed` banner asks for re-entry. There is no recovery path for a key
  that was never recorded — that is a property of the encryption, not a bug.
- Backups must include the key file when the key was generated, or the restored
  database's secrets are unreadable. SECURITY.md says so.
- Multiple instances sharing one database must set `SETTINGS_SECRET`; a
  per-container generated key would make each instance unable to read the
  other's secrets.

## Alternatives considered

- **Refuse to save until `SETTINGS_SECRET` is set (status quo).** Rejected: it
  blocks the primary configuration task behind a deployment edit.
- **Store keys in plaintext when no secret exists.** Rejected outright.
- **Generate into `.env`.** Rejected: rewriting a user's environment file is
  intrusive and breaks read-only deployments and containers.
- **Ask the user to type a passphrase at first run.** Rejected: it adds a boot
  step and a second thing to remember, for the same threat model as a key file
  next to the data.

## Verification

- Unit: the resolver prefers the environment, generates once and reuses the file,
  writes `0600`, reads an existing file, and returns null when creation is
  impossible.
- Live: an API started with an empty `SETTINGS_SECRET` generated
  `<UPLOAD_DIR>/.settings-secret` (mode `-rw-------`), accepted
  `settings.update` for a provider key, and `settings.list` reported it
  configured with a masked value and no decryption failure.
- Smoke: the auth-mode instance (no `SETTINGS_SECRET`) now asserts that saving a
  key **succeeds** with a generated key and stores ciphertext, replacing the
  previous "rejected" assertion.
