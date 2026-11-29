import { parentPort, workerData } from 'node:worker_threads';

import { readFile } from 'node:fs/promises';

import type { FileFormat } from '@nexus/contracts';

import { parserForFormat } from './registry.js';
import type { ParseContext, ParsedDocument } from './parsers/types.js';

/**
 * Parser execution context (issue #129).
 *
 * Parsers run in this worker thread, not in the API process, for two reasons:
 *
 *  1. **The deadline can be enforced.** A memory- or CPU-bound parse cannot be
 *     interrupted from JavaScript, so `Promise.race` only stopped *waiting* — the
 *     work kept running. A thread can be terminated.
 *  2. **The blast radius shrinks.** The thread is started with `env: {}`, so a
 *     bug in a third-party parser cannot read the provider keys, `AUTH_PASSWORD`
 *     or the S3 credentials that the API process holds.
 *
 * The worker only parses: validation, text capping, page bookkeeping and all
 * database writes stay in the parent.
 */
interface ParseWorkerData {
  format: FileFormat;
  fileName: string;
  filePath: string;
  /** Explicit parser options: the thread has no database, so no fallbacks. */
  options?: {
    ocr?: boolean;
    vision?: boolean;
    ocrLanguages?: string;
  };
}

const data = workerData as ParseWorkerData;

async function run(): Promise<void> {
  const parser = parserForFormat(data.format);
  if (!parser) {
    throw new Error(`Unsupported file format: ${data.format}`);
  }

  // The buffer is read here (the thread can read files); the ids the parsers
  // take are not needed by the formats this thread is allowed to handle.
  const buffer = await readFile(data.filePath);
  const ctx = {
    buffer,
    format: data.format,
    fileName: data.fileName,
    filePath: data.filePath,
    userId: '',
    workspaceId: '',
    documentId: '',
    options: data.options,
  } as ParseContext;

  const parsed: ParsedDocument = await parser(ctx);
  parentPort?.postMessage({ ok: true, parsed });
}

void run().catch((error: unknown) => {
  parentPort?.postMessage({
    ok: false,
    message: error instanceof Error ? error.message : 'Parsing failed',
  });
});
