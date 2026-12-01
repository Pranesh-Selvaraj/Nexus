#!/usr/bin/env node
/**
 * Keep the pinned base images current (issue #149).
 *
 * Both Dockerfiles pin their base by digest so a scan result reproduces and a
 * bump is a one-line diff. That only works if something bumps them: this script
 * reads the digest each tag currently resolves to in the registry and either
 * reports drift (`--check`, used by CI) or rewrites the Dockerfiles (`--write`,
 * used by the weekly workflow that opens a PR).
 *
 *   node scripts/base-digests.mjs --check
 *   node scripts/base-digests.mjs --write
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Files to keep in sync, and the images they pin. */
const TARGETS = [
  { file: 'apps/backend/Dockerfile', images: ['node:22-slim'] },
  {
    file: 'apps/frontend/Dockerfile',
    images: ['node:22-slim', 'nginx:1.27-alpine'],
  },
];

/** Resolve the manifest digest of an image tag via the registry. */
export function resolveDigest(image, run = defaultRun) {
  const raw = run('docker', [
    'buildx',
    'imagetools',
    'inspect',
    image,
    '--format',
    '{{json .Manifest.Digest}}',
  ]);
  const digest = JSON.parse(raw.trim());
  if (typeof digest !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(digest)) {
    throw new Error(`Unexpected digest for ${image}: ${raw}`);
  }
  return digest;
}

function defaultRun(command, args) {
  return execFileSync(command, args, { encoding: 'utf8' });
}

const PIN = /^FROM (\S+?)(?:@(sha256:[a-f0-9]{64}))?( AS \S+)?$/gm;

/** Digests pinned in one Dockerfile, keyed by image name. */
export function pinnedDigests(source) {
  const pins = new Map();
  for (const match of source.matchAll(PIN)) {
    const [, image, digest] = match;
    // A later stage built `FROM base` refers to an earlier stage, not an image.
    if (!digest) continue;
    pins.set(image, digest);
  }
  return pins;
}

/** Rewrite the digest of `image` in a Dockerfile. */
export function repin(source, image, digest) {
  return source.replace(
    new RegExp(`FROM ${escape(image)}@sha256:[a-f0-9]{64}`, 'g'),
    `FROM ${image}@${digest}`,
  );
}

function escape(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function main() {
  const write = process.argv.includes('--write');
  const resolved = new Map();
  const drift = [];

  for (const target of TARGETS) {
    const file = path.join(root, target.file);
    let source = readFileSync(file, 'utf8');
    for (const image of target.images) {
      const current = resolveDigest(image);
      if (!resolved.has(image)) resolved.set(image, current);
      const pinned = pinnedDigests(source).get(image);
      if (pinned === current) continue;
      drift.push({
        file: target.file,
        image,
        pinned: pinned ?? '(unpinned)',
        current,
      });
      if (write) source = repin(source, image, current);
    }
    if (write) writeFileSync(file, source);
  }

  if (drift.length === 0) {
    console.log('base digests: up to date');
    return;
  }
  for (const entry of drift) {
    console.log(
      `${write ? 'bumped' : 'drift'}  ${entry.image}  ${entry.pinned.slice(0, 19)}… -> ${entry.current.slice(0, 19)}…  (${entry.file})`,
    );
  }
  if (!write) {
    console.error(
      '\nA pinned base image is behind the registry. Bump it so the image scan',
    );
    console.error(
      'still describes what we ship: node scripts/base-digests.mjs --write',
    );
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
