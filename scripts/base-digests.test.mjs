// Unit tests for the digest pinning helpers (issue #149).
// Plain `node --test`, because scripts/ is outside the vitest workspaces.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pinnedDigests, repin } from './base-digests.mjs';

const DIGEST_A = `sha256:${'a'.repeat(64)}`;
const DIGEST_B = `sha256:${'b'.repeat(64)}`;

test('reads pinned digests and ignores stage references', () => {
  const source = [
    `FROM node:22-slim@${DIGEST_A} AS base`,
    'FROM base AS build',
    `FROM nginx:1.27-alpine@${DIGEST_B} AS runtime`,
  ].join('\n');
  const pins = pinnedDigests(source);
  assert.equal(pins.get('node:22-slim'), DIGEST_A);
  assert.equal(pins.get('nginx:1.27-alpine'), DIGEST_B);
  assert.equal(pins.has('base'), false);
});

test('replaces every occurrence of one image without touching the others', () => {
  const source = [
    `FROM node:22-slim@${DIGEST_A} AS base`,
    `FROM node:22-slim@${DIGEST_A} AS build`,
    `FROM nginx:1.27-alpine@${DIGEST_B} AS runtime`,
  ].join('\n');
  const updated = repin(source, 'node:22-slim', DIGEST_B);
  assert.equal(updated.match(new RegExp(DIGEST_B, 'g')).length, 3);
  assert.equal(updated.includes(`node:22-slim@${DIGEST_A}`), false);
});

test('treats a tag-only FROM as unpinned', () => {
  const pins = pinnedDigests('FROM node:22-slim AS base');
  assert.equal(pins.size, 0);
});
