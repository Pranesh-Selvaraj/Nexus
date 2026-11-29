/**
 * Parser registry: one parser per detected format.
 *
 * The registry is the only place that maps a format to code, which keeps the
 * ingestion worker format-agnostic and makes "is this file supported?" a
 * single lookup. Every parser has a focused unit test with a fixture built in
 * the test itself (no binary blobs in the repo).
 */
import { readFile } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';

import type { FileFormat } from '@nexus/contracts';

import { ingestionLimits } from './limits.js';
import { getSetting, getSettingBoolean } from '../settings/settings.service.js';
import { parseArchive } from './parsers/archive.js';
import { parseDocx } from './parsers/docx.js';
import { parseEpub } from './parsers/epub.js';
import { parseHtml } from './parsers/html.js';
import { parseImage } from './parsers/image.js';
import { parseMedia } from './parsers/media.js';
import { parseOdt } from './parsers/odt.js';
import { parsePdf } from './parsers/pdf.js';
import { parsePptx } from './parsers/pptx.js';
import { parseRtf } from './parsers/rtf-parser-wrapper.js';
import { parseSubtitles } from './parsers/subtitles.js';
import { parseText } from './parsers/text.js';
import { parseXlsx } from './parsers/xlsx.js';
import {
  assertHasText,
  type ParseContext,
  type ParsedDocument,
  type Parser,
  type ParserOptions,
} from './parsers/types.js';

const PARSERS: Partial<Record<FileFormat, Parser>> = {
  pdf: parsePdf,
  docx: parseDocx,
  pptx: parsePptx,
  xlsx: parseXlsx,
  odt: parseOdt,
  rtf: parseRtf,
  epub: parseEpub,
  zip: parseArchive,
  html: parseHtml,
  txt: parseText,
  md: parseText,
  csv: parseText,
  json: parseText,
  srt: parseSubtitles,
  vtt: parseSubtitles,
  png: parseImage,
  jpeg: parseImage,
  webp: parseImage,
  gif: parseImage,
  tiff: parseImage,
  bmp: parseImage,
  mp3: parseMedia,
  wav: parseMedia,
  ogg: parseMedia,
  flac: parseMedia,
  m4a: parseMedia,
  aac: parseMedia,
  webm: parseMedia,
  mp4: parseMedia,
  mov: parseMedia,
};

/** Formats the ingestion pipeline can actually parse. */
export const SUPPORTED_FORMATS: FileFormat[] = Object.keys(
  PARSERS,
) as FileFormat[];

const SUPPORTED = new Set<string>(SUPPORTED_FORMATS);

/** Format aliases seen in older rows / file names. */
const FORMAT_ALIASES: Record<string, FileFormat> = {
  markdown: 'md',
  htm: 'html',
  xhtml: 'html',
  jpg: 'jpeg',
  tif: 'tiff',
  m4v: 'mp4',
  qt: 'mov',
  text: 'txt',
  log: 'txt',
  tsv: 'csv',
  webvtt: 'vtt',
};

/** Normalise a stored/legacy file type to a registry format (or null). */
export function normalizeFormat(
  value: string | null | undefined,
): FileFormat | null {
  if (!value) return null;
  const lower = value.toLowerCase().replace(/^\./, '');
  const aliased = FORMAT_ALIASES[lower] ?? lower;
  return SUPPORTED.has(aliased) ? (aliased as FileFormat) : null;
}

export function isSupportedFormat(value: string | null | undefined): boolean {
  return normalizeFormat(value) !== null;
}

/** Parser for a format, or null when unsupported. */
export function parserForFormat(
  format: string | null | undefined,
): Parser | null {
  const normalised = normalizeFormat(format);
  return normalised ? (PARSERS[normalised] ?? null) : null;
}

/**
 * Formats whose parser calls a provider: audio uses the STT endpoint, and an
 * image uses the vision model when vision is enabled. Those keep running in the
 * API/worker process (issue #129 documents the residual risk); everything else
 * — including PDF, DOCX, ZIP and OCR — is isolated.
 */
const MEDIA_FORMATS = new Set<string>([
  'mp3',
  'wav',
  'ogg',
  'flac',
  'm4a',
  'aac',
  'webm',
  'mp4',
  'mov',
]);

const IMAGE_FORMATS = new Set<string>([
  'png',
  'jpeg',
  'webp',
  'gif',
  'tiff',
  'bmp',
]);

/** True when this parse needs provider credentials and must stay in-process. */
export function needsProviderAccess(ctx: {
  format: string;
  options?: ParserOptions;
}): boolean {
  if (MEDIA_FORMATS.has(ctx.format)) return true;
  return IMAGE_FORMATS.has(ctx.format) && ctx.options?.vision === true;
}

/** Formats handled as plain text (used to accept extension-only files). */
export const TEXT_FORMATS: FileFormat[] = [
  'txt',
  'md',
  'csv',
  'json',
  'srt',
  'vtt',
  'html',
];

/**
 * Run a parser in an isolated thread, with the deadline enforced and the
 * total-text cap applied (issue #129).
 *
 * The parser itself runs in `parse-worker.ts` with an empty environment: a
 * CPU-bound parse cannot be interrupted inside one thread, so the previous
 * `Promise.race` only stopped waiting while the work kept running. Terminating a
 * worker actually stops it, and `env: {}` keeps the API's secrets out of the
 * parser's address space.
 */
export async function parseDocument(
  ctx: ParseContext,
): Promise<ParsedDocument> {
  if (!parserForFormat(ctx.format)) {
    throw new Error(`Unsupported file format: ${ctx.format}`);
  }
  const limits = ingestionLimits();

  // Provider-backed parsers cannot run without credentials: an empty env is the
  // whole point of the isolation, so those keep the in-process path.
  const parsed = needsProviderAccess(ctx)
    ? await runParserInProcess(ctx, limits.parserTimeoutMs)
    : await runParserInWorker(ctx, limits.parserTimeoutMs);

  assertHasText(parsed.pages, ctx.fileName);
  return capText(parsed, limits.maxTextChars);
}

/**
 * Provider-backed parse, in the caller's process. The deadline here stops the
 * *waiting*, not the work — for audio that is acceptable (ffmpeg is a separate
 * process and the STT call has its own timeout), and it is recorded as the
 * remaining gap in issue #129.
 */
async function runParserInProcess(
  ctx: ParseContext,
  timeoutMs: number,
): Promise<ParsedDocument> {
  const parser = parserForFormat(ctx.format);
  if (!parser) throw new Error(`Unsupported file format: ${ctx.format}`);
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () =>
        reject(
          new Error(
            `Parsing timed out after ${Math.round(timeoutMs / 1000)}s - try a smaller file or split it up`,
          ),
        ),
      timeoutMs,
    );
  });
  try {
    return await Promise.race([parser(ctx), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** One parse, in a worker thread that is terminated on the deadline. */
function runParserInWorker(
  ctx: ParseContext,
  timeoutMs: number,
): Promise<ParsedDocument> {
  return new Promise<ParsedDocument>((resolve, reject) => {
    const worker = new Worker(new URL('./parse-worker.ts', import.meta.url), {
      workerData: {
        format: ctx.format,
        fileName: ctx.fileName,
        filePath: ctx.filePath,
        options: ctx.options,
      },
      // No credentials, no DSN, no pointer to the API's secrets.
      env: {},
      // tsx registers the TypeScript loader for the thread as well.
      execArgv: ['--import', 'tsx'],
      resourceLimits: { maxOldGenerationSizeMb: 1024 },
    });

    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      fn();
    };

    const timer = setTimeout(() => {
      finish(() =>
        reject(
          new Error(
            `Parsing timed out after ${Math.round(timeoutMs / 1000)}s - try a smaller file or split it up`,
          ),
        ),
      );
    }, timeoutMs);

    worker.on(
      'message',
      (message: { ok: boolean; parsed?: ParsedDocument; message?: string }) => {
        if (message.ok && message.parsed) {
          finish(() => resolve(message.parsed as ParsedDocument));
        } else {
          finish(() => reject(new Error(message.message ?? 'Parsing failed')));
        }
      },
    );
    worker.on('error', (error) => finish(() => reject(error)));
    worker.on('exit', (code) => {
      if (settled) return;
      finish(() =>
        reject(
          code === 0
            ? new Error('The parser exited without returning a result')
            : new Error(`The parser crashed (exit code ${code})`),
        ),
      );
    });
  });
}

/** Truncate absurdly large extracted text (protects embeddings and the DB). */
export function capText(
  parsed: ParsedDocument,
  maxChars: number,
): ParsedDocument {
  let remaining = maxChars;
  const pages = [];
  for (const page of parsed.pages) {
    if (remaining <= 0) break;
    const text =
      page.text.length > remaining ? page.text.slice(0, remaining) : page.text;
    remaining -= text.length;
    pages.push({ page: page.page, text });
  }
  return { ...parsed, pages: pages.length > 0 ? pages : parsed.pages };
}

export interface ParseFileInput {
  filePath: string;
  format: string;
  fileName: string;
  userId: string;
  workspaceId: string;
  documentId: string;
}

/** Read a stored upload and parse it with the registered parser. */
export async function parseStoredFile(
  input: ParseFileInput & { options?: ParserOptions },
): Promise<ParsedDocument> {
  const format = normalizeFormat(input.format);
  if (!format) {
    throw new Error(
      `Unsupported file format "${input.format}" - supported: ${SUPPORTED_FORMATS.join(', ')}`,
    );
  }
  const buffer = await readFile(input.filePath);
  // Resolve the parser flags here: the isolated thread has no database (and no
  // credentials), so a parser must never fall back to reading settings itself.
  // Tests pin them explicitly rather than needing a database.
  const options =
    input.options ??
    (await (async () => {
      const [ocr, vision, ocrLanguages] = await Promise.all([
        getSettingBoolean('vision.ocrEnabled'),
        getSettingBoolean('vision.enabled'),
        getSetting('vision.ocrLanguages'),
      ]);
      return { ocr, vision, ocrLanguages };
    })());
  return parseDocument({
    buffer,
    filePath: input.filePath,
    fileName: input.fileName,
    format,
    userId: input.userId,
    workspaceId: input.workspaceId,
    documentId: input.documentId,
    options,
  });
}
