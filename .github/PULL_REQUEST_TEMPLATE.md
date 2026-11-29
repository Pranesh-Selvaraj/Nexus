<!--
  Required by the project convention (CONTRIBUTING.md):
  1. Link the issue this PR resolves - CI's docs-check fails without it.
  2. Documentation ships with the code - update it in THIS PR, never after.
-->

## Linked issue

Closes #<!-- issue number -->

## What changed

<!-- What, why, and how you tested it. -->

## Documentation

- [ ] Updated in this PR: <!-- list the files (README.md, SECURITY.md, .env.example, CONTRIBUTING.md) and what changed -->
- [ ] Not needed — <!-- briefly explain why (e.g. internal refactor with no user-visible change) -->

## Dependencies (issue #127)

- [ ] No dependency added, removed or upgraded
- [ ] Added/removed a dependency and updated `dependency-policy.json` in this PR: <!-- name, why, and the alternative that was rejected -->
      `why` should say what it does for _this_ product, `classification` should be `own` (we could write it smaller) or `buy`
      (the audited upstream is the safer choice — crypto, parsers, protocols), and `alternative` should name what you rejected.

> CI's **Dependency policy** job fails when a `package.json` lists a dependency with no
> entry here, or when an entry no longer matches anything. That is deliberate: an
> unreviewed addition and a forgotten decision are both drift.

## Testing

- [ ] `pnpm typecheck` / `pnpm build` / `pnpm lint` pass
- [ ] Unit tests: `pnpm test`
- [ ] Integration smoke / e2e affected: `pnpm --filter @nexus/backend smoke` or `pnpm --filter @nexus/frontend test:e2e`
- [ ] Manual steps: <!-- what you exercised -->
