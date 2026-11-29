#!/usr/bin/env node
/**
 * Fail when a direct dependency has no decision on record (issue #127).
 *
 * `dependency-policy.json` holds one entry per direct dependency in every
 * workspace package: why it is here, what we rejected, and whether we bought it
 * deliberately because writing it ourselves would be the riskier choice.
 *
 * The check is symmetric on purpose:
 *   - a dependency listed in a package.json with no policy entry fails (the
 *     unreviewed addition),
 *   - a policy entry whose dependency is gone fails (the stale decision).
 *
 *   node scripts/check-dependencies.mjs            # CI
 *   node scripts/check-dependencies.mjs --self-test
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const PACKAGES = [
  'package.json',
  'apps/backend/package.json',
  'apps/frontend/package.json',
  'packages/contracts/package.json',
];

/** Direct dependency names per package file (workspace links excluded). */
export function directDependencies(pkg, workspaceNames) {
  const names = new Set();
  for (const field of ['dependencies', 'devDependencies']) {
    for (const [name, version] of Object.entries(pkg[field] ?? {})) {
      if (
        workspaceNames.has(name) ||
        String(version).startsWith('workspace:')
      ) {
        continue;
      }
      names.add(name);
    }
  }
  return names;
}

/** Compare what the packages declare against what the policy records. */
export function auditPolicy({ packages, policy, workspaceNames }) {
  const declared = new Map();
  for (const { file, pkg } of packages) {
    for (const name of directDependencies(pkg, workspaceNames)) {
      const files = declared.get(name) ?? [];
      files.push(file);
      declared.set(name, files);
    }
  }

  const missing = [...declared.keys()].filter((name) => !(name in policy));
  const stale = Object.keys(policy).filter((name) => !declared.has(name));
  const undocumented = Object.entries(policy)
    .filter(([, entry]) => !entry?.why || !entry?.classification)
    .map(([name]) => name);

  return { declared, missing, stale, undocumented };
}

function readJson(file) {
  return JSON.parse(readFileSync(path.join(root, file), 'utf8'));
}

function selfTest() {
  const workspaceNames = new Set(['@nexus/contracts']);
  const packages = [
    {
      file: 'package.json',
      pkg: {
        dependencies: { express: '^5.0.0', '@nexus/contracts': 'workspace:*' },
        devDependencies: { vitest: '^4.0.0' },
      },
    },
  ];
  const policy = {
    express: { why: 'http server', classification: 'buy' },
    vitest: { why: 'tests', classification: 'buy' },
    removed: { why: 'gone', classification: 'own' },
  };
  const result = auditPolicy({ packages, policy, workspaceNames });

  const failures = [];
  if (result.missing.length !== 0) failures.push('expected no missing entries');
  if (!result.stale.includes('removed'))
    failures.push('stale entry not detected');
  if (result.declared.has('@nexus/contracts')) {
    failures.push('workspace link treated as a dependency');
  }

  const gap = auditPolicy({
    packages,
    policy: { express: { why: 'http server', classification: 'buy' } },
    workspaceNames,
  });
  if (!gap.missing.includes('vitest'))
    failures.push('missing entry not detected');

  if (failures.length > 0) {
    console.error('self-test failed:');
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  console.log('self-test passed');
}

function main() {
  if (process.argv.includes('--self-test')) {
    selfTest();
    return;
  }

  const packages = PACKAGES.map((file) => ({ file, pkg: readJson(file) }));
  const workspaceNames = new Set(
    packages
      .map(({ pkg }) => pkg.name)
      .filter((name) => typeof name === 'string'),
  );
  const { policy } = readJson('dependency-policy.json');

  const { declared, missing, stale, undocumented } = auditPolicy({
    packages,
    policy,
    workspaceNames,
  });

  let failed = false;
  if (missing.length > 0) {
    failed = true;
    console.error(
      `\n${missing.length} direct dependency/dependencies have no entry in dependency-policy.json:`,
    );
    for (const name of missing) {
      console.error(
        `  - ${name}  (declared in ${declared.get(name).join(', ')})`,
      );
    }
    console.error(
      '\nAdd an entry with `why`, `classification` (own | buy) and `alternative`,',
    );
    console.error(
      'or remove the dependency. See issue #127 for the make-vs-buy rule.\n',
    );
  }
  if (stale.length > 0) {
    failed = true;
    console.error(
      `\n${stale.length} policy entry/entries no longer match a dependency:`,
    );
    for (const name of stale) console.error(`  - ${name}`);
    console.error('Remove the entry — a stale decision is worse than none.\n');
  }
  if (undocumented.length > 0) {
    failed = true;
    console.error(
      `\n${undocumented.length} entries are missing why/classification:`,
    );
    for (const name of undocumented) console.error(`  - ${name}`);
    console.error('');
  }

  if (failed) process.exit(1);
  console.log(
    `dependency policy: ${declared.size} direct dependencies, all recorded`,
  );
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].split('/').pop())
) {
  main();
}
