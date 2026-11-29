# Contributing to Nexus

Thanks for your interest in contributing! This document describes the workflow, conventions, and quality gates every contribution must pass.

Before proposing a change, read **[docs/MISSION.md](docs/MISSION.md)**. It states why Nexus exists, what "ultimate learning portal" means in measurable terms, and the principles a feature must serve. A change that adds capability without improving the learner's understanding, retention or trust is not finished.

## Dependencies

Every direct dependency has a decision on record in `dependency-policy.json`:
what it does for this product, whether we **own** it (we could write it smaller)
or **buy** it (the audited upstream is the safer choice — crypto, parsers,
protocols), and what alternative was rejected. `node scripts/check-dependencies.mjs`
runs in CI and fails on an entry with no dependency, a dependency with no entry,
or an entry missing its reason.

The rule of thumb: own the small, stable glue; buy anything that implements a
security primitive or parses untrusted input; replace a dependency only when the
replacement is smaller **and** you can test it to the edge. Removing things we do
not use is part of the same rule, not a separate hobby — see ADR 0012.

## Table of contents

- [Mission](#mission)
- [Code of conduct](#code-of-conduct)
- [Development environment](#development-environment)
- [Branching strategy](#branching-strategy)
- [Pull request workflow](#pull-request-workflow)
- [PR checklist](#pr-checklist)
- [Commit conventions](#commit-conventions)
- [Code style](#code-style)
- [Testing](#testing)
- [Security](#security)
- [Reviewing](#reviewing)

## Mission

Nexus is a learning portal first: grounded answers, deliberate practice, measurable retention and learner-owned data. The full mission, ambition, principles, learning model and non-goals live in **[docs/MISSION.md](docs/MISSION.md)**. Keep that document in view when scoping a change; if a feature does not move the learner from "I have the material" to "I can use and remember it", question whether it belongs.

## Code of conduct

Be respectful and constructive. This is a small, focused project — keep discussions technical and kind. Harassment or abusive behavior will result in removal from the project.

## Development environment

Prerequisites: Node.js 20+ (22 recommended), pnpm 11.x, Docker (Compose).

```bash
# 1. Install dependencies
pnpm install

# 2. Start Postgres (pgvector) and Redis
pnpm db:up

# 3. Create your environment file
cp .env.example .env        # then set OPENAI_API_KEY

# 4. Migrate the database
pnpm --filter @nexus/backend db:migrate

# 5. Run everything in watch mode
pnpm dev
```

Verify your setup works by opening http://localhost:5173 and creating a workspace.

> 🐳 Using a different database? Update `DATABASE_URL` in `.env` accordingly. Never commit `.env`.

## Branch naming

Short-lived branches cut from the latest `main`, one per change set:

| Prefix      | Use                                                     |
| ----------- | ------------------------------------------------------- |
| `feat/`     | a new capability (`feat/workspace-export`)              |
| `fix/`      | a defect (`fix/upload-timeout`)                         |
| `refactor/` | structure without behaviour change (`refactor/modules`) |
| `docs/`     | documentation or brand assets                           |
| `chore/`    | dependencies, tooling, metadata                         |
| `ci/`       | workflows and pipelines                                 |
| `release/`  | the version-bump commit before a tag                    |

Commit types follow the same vocabulary, plus `test:` for test-only changes and `perf:` for measured improvements. `refactor:`, `perf:`, `ci:` and `build:` are valid Conventional Commit types and should be used instead of stretching `feat:`/`chore:`.

## Branching strategy

- The default branch is `main`. It is **protected**.
- **Only the repository owner may push directly to `main`.**
- All other changes must land via a pull request from a feature branch.

```text
main  ──────────────  (protected; owner-only direct pushes)
         ▲
         │  pull request (required: CI green + owner review)
         │
feature/your-change ── (branch off main, short-lived)
```

Name branches descriptively, e.g.:

- `feat/workspace-export`
- `fix/upload-timeout`
- `chore/upgrade-langchain`
- `docs/api-usage`

## Pull request workflow

1. **Every change starts from a GitHub issue.** Find or open one (bugs, enhancements, roadmap items all live in the issue tracker) and say you're working on it.
2. **Fork** the repository (external contributors) or create a feature branch (collaborators) named after the issue, e.g. `feat/42-docx-ingestion`.
3. Make your changes with focused, well-named commits (see [Commit conventions](#commit-conventions)).
4. **Update the documentation in the same change.** Any PR that alters behavior, adds a setting, changes an endpoint, or touches deployment must update the affected docs (README, SECURITY.md, `.env.example`, this file) in the same PR — documentation ships with the code, never after.
5. Push the branch and open a pull request **against `main`** using the [PR template](.github/PULL_REQUEST_TEMPLATE.md):
   - Clear title and description: _what_ changed, _why_, _how you tested it_.
   - **Link the issue** (e.g. `Closes #42`) — CI's `docs-check` fails the PR without a linked issue.
6. Ensure CI passes: `typecheck`, `build`, `lint`, `test`, `Smoke test`, `E2E (Playwright)`, `Secret scan`, and `Dependency review` are **required**.
7. The repository owner (code owner) reviews and merges the PR. Your branch is auto-deleted on merge.

## PR checklist

Before marking a PR ready for review, confirm:

- [ ] Links the issue(s) it resolves (`Closes #…`)
- [ ] **Documentation is updated in this PR** for anything user-visible: README (features, env vars, settings, scale envelope), SECURITY.md, `.env.example`, CONTRIBUTING.md — tick this only if the change truly needs no docs
- [ ] `pnpm typecheck` passes locally
- [ ] `pnpm build` passes locally
- [ ] No secrets or local `.env` values are committed (CI runs gitleaks)
- [ ] New dependencies are necessary and added to the correct workspace `package.json` (the root `pnpm-lock.yaml` is updated via `pnpm install`)
- [ ] Database schema changes include a Drizzle migration (`pnpm --filter @nexus/backend db:generate`) — never hand-edit the `drizzle/` snapshots
- [ ] Unit tests added/updated for backend changes (`pnpm --filter @nexus/backend test`); e2e happy path extended if the chat/upload flow changed
- [ ] Commit messages follow the project conventions
- [ ] PR description explains the change, the linked issue, and testing done

## Commit conventions

Use [Conventional Commits](https://www.conventionalcommits.org/) — this keeps history greppable and enables future automated releases.

```text
<type>(<scope>): <short summary>

<optional body>
```

Types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, `build`, `ci`, `style`.

Examples:

```text
feat(backend): add hybrid search fallback for empty vector results
fix(frontend): reset upload dropzone after failed upload
docs: document environment variables for FRONTEND_ORIGIN
ci: add gitleaks secret scanning to pull requests
chore(deps): bump bullmq to 5.34.0
```

Rules:

- One logical change per commit; keep commits small and reviewable.
- Use the imperative mood ("add", "fix", not "added", "fixes").
- Squash or rebase before merging if history gets noisy.

## Code style

- **TypeScript** everywhere; strict mode is on. Prefer explicit types at API boundaries and let inference work inside functions.
- Follow existing patterns in the codebase (e.g. `src/routers/*`, `src/services/*`, `src/features/*`).
- Keep DTOs shared in `packages/shared-types` when both apps use them.
- Run `pnpm typecheck` and `pnpm lint` before pushing.

### Brand assets

The logo, lockups, app tile and social card are SVG masters in [`assets/brand/`](assets/brand); the PNGs the browser installs are generated from them:

```bash
pnpm brand:assets   # renders the PWA/apple icons, favicon.ico and the social card
```

- Edit the **masters**, never the PNGs, and run the script in the same commit.
- The wordmark ships as outlines (Inter Tight ExtraBold) so no webfont is loaded; do not retype it.
- If the identity changes, bump the `?v=` query on the icon links in `apps/frontend/index.html`, the version in `apps/frontend/public/manifest.webmanifest` and the service-worker `VERSION` — browsers cache favicons aggressively.
- The rules for using the logo are in [`docs/brand/BRAND.md`](docs/brand/BRAND.md).

## Testing

Automated checks run in CI on every PR: Vitest unit tests, the integration smoke suite, and a Playwright e2e happy path. Run them locally before pushing:

```bash
pnpm test                    # unit tests (all workspaces)
pnpm lint && pnpm format:check

# Integration smoke (needs pnpm db:up): real API + worker + Postgres + Redis.
# Without a key it verifies the 'failed' path; with the mock stub it verifies
# the full 'ready' pipeline. The stub is keyless, so point the API at it and
# keep the key empty:
pnpm --filter @nexus/backend mock:openai            # terminal 1 - stub on :3310
DATABASE_URL=postgres://nexus:nexus@localhost:5432/nexus \
  REDIS_URL=redis://localhost:6379 \
  OPENAI_BASE_URL=http://localhost:3310/v1 OPENAI_API_KEY= \
  SMOKE_EXPECT_READY=1 pnpm --filter @nexus/backend smoke   # terminal 2

# The suite shares Postgres and Redis with other runs: point it at a clean
# database and a separate Redis DB (redis://localhost:6379/3) when a previous
# run left stale queue entries behind.

# Browser e2e (needs pnpm db:up): boots stub + API + worker + Vite itself
pnpm --filter @nexus/frontend test:e2e
```

Describe exactly what you tested in the PR description.

## Security

- **Never** commit secrets, API keys, or `.env` files. Gitleaks runs in CI and will fail the pipeline.
- Uploaded documents live under `apps/backend/uploads/` — this directory is git-ignored; do not commit its contents.
- If you find a vulnerability, do **not** open a public issue. Follow the reporting process in [SECURITY.md](SECURITY.md).
- Security-sensitive changes (auth, uploads, shelling out, dependency upgrades) will get extra scrutiny in review.

## Reviewing

- The repository owner is the sole code owner (`CODEOWNERS`) and must approve every PR.
- Reviewers should verify: CI is green, the diff matches the description, no secrets are exposed, and the change is minimal and focused.
- If a PR has conflicts or stale reviews, rebase and push again — CI will re-run automatically.
