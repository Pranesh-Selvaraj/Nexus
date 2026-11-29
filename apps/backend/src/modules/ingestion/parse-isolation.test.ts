import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { parseDocument, parseStoredFile } from './registry.js';

/**
 * Parser isolation (issue #129).
 *
 * Parsing runs in a worker thread with an empty environment, so the deadline can
 * be enforced by terminating the thread instead of merely abandoning the
 * promise. These tests pin the two externally observable properties: an ordinary
 * parse still succeeds through the thread, and an expired deadline rejects
 * promptly with the message the API surfaces.
 */
const created: string[] = [];

async function tempFile(name: string, contents: string): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'nexus-parse-'));
  created.push(dir);
  const filePath = path.join(dir, name);
  await writeFile(filePath, contents);
  return filePath;
}

afterEach(() => {
  delete process.env.PARSER_TIMEOUT_MS;
});

describe('parser isolation', () => {
  it('parses through the worker thread', async () => {
    const filePath = await tempFile('notes.txt', 'Isolated parse works.');
    const parsed = await parseStoredFile({
      filePath,
      format: 'txt',
      fileName: 'notes.txt',
      userId: '11111111-1111-4111-8111-111111111111',
      workspaceId: '22222222-2222-4222-8222-222222222222',
      documentId: '33333333-3333-4333-8333-333333333333',
      options: { ocr: false, vision: false },
    });
    expect(parsed.pages[0]?.text).toBe('Isolated parse works.');
  });

  it('rejects when the deadline expires, instead of waiting forever', async () => {
    const filePath = await tempFile('big.txt', 'x'.repeat(4096));
    // 1 ms cannot be met by a thread that has to start first, so this exercises
    // the terminate path deterministically rather than racing a real parse.
    process.env.PARSER_TIMEOUT_MS = '1';
    const started = Date.now();
    await expect(
      parseDocument({
        buffer: Buffer.from('x'.repeat(4096)),
        filePath,
        fileName: 'big.txt',
        format: 'txt',
        userId: '',
        workspaceId: '',
        documentId: '',
        options: { ocr: false, vision: false },
      }),
    ).rejects.toThrow(/Parsing timed out/);
    // The point of termination: the call returns instead of hanging.
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('keeps provider-backed formats in-process', async () => {
    // Audio needs the STT provider, which an empty environment cannot reach;
    // the split is explicit rather than accidental.
    const { needsProviderAccess } = await import('./registry.js');
    expect(needsProviderAccess({ format: 'mp3' })).toBe(true);
    expect(needsProviderAccess({ format: 'pdf' })).toBe(false);
    expect(
      needsProviderAccess({ format: 'png', options: { vision: true } }),
    ).toBe(true);
    expect(
      needsProviderAccess({ format: 'png', options: { vision: false } }),
    ).toBe(false);
  });
});
