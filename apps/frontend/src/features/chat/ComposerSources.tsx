import { useRef, useState } from 'react';

import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';
import { PaperclipIcon } from './icons';

/**
 * Add a source without leaving the question.
 *
 * Sources used to be reachable only from the topic's rail, which meant leaving
 * the composer mid-thought to attach the paper you were about to ask about. This
 * is the same two server paths the rail uses - the multipart upload and the
 * SSRF-guarded URL ingest - so nothing about ingestion changes; only where you
 * can start it.
 *
 * The source is added to the topic, not silently scoped to the question: it may
 * still be indexing, and a scoped question against a document with no passages
 * yet would answer "I don't know" for the wrong reason.
 */
export function ComposerSources({
  workspaceId,
  disabled,
  onAttached,
}: {
  workspaceId: string;
  disabled?: boolean;
  /** Called after a source is queued so the panel can refresh its library. */
  onAttached: () => void;
}) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function done(message: string) {
    toast.push({ kind: 'success', message });
    onAttached();
    void utils.document.listByWorkspace.invalidate({ workspaceId });
    void utils.workspace.list.invalidate();
  }

  async function upload(file: File): Promise<void> {
    setBusy(true);
    try {
      const form = new FormData();
      // The workspace must precede the file: multer parses parts in order.
      form.append('workspaceId', workspaceId);
      form.append('file', file);
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: form,
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        duplicate?: boolean;
      } | null;
      if (!response.ok) {
        throw new Error(body?.error ?? `Upload failed (${response.status})`);
      }
      done(
        body?.duplicate
          ? `“${file.name}” is already in this topic.`
          : `Added “${file.name}” — it is usable once indexing finishes.`,
      );
      setOpen(false);
    } catch (error) {
      toast.push({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Upload failed',
      });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function addUrl(): Promise<void> {
    const trimmed = url.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      const response = await fetch('/api/ingest/url', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ workspaceId, url: trimmed }),
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        title?: string;
        wordCount?: number;
        duplicate?: boolean;
        kind?: 'article' | 'video';
      } | null;
      if (!response.ok) {
        throw new Error(body?.error ?? `Import failed (${response.status})`);
      }
      setUrl('');
      done(
        body?.duplicate
          ? `“${body.title ?? 'That page'}” is already in this topic.`
          : `Added “${body?.title ?? 'the page'}” (${body?.wordCount ?? 0} words) — usable once indexing finishes.`,
      );
      setOpen(false);
    } catch (error) {
      toast.push({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Import failed',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={disabled || busy}
        aria-label="Add a source"
        aria-expanded={open}
        title="Add a file or web page to this topic"
        className={`rounded-full border p-2 transition-colors disabled:opacity-40 ${
          open
            ? 'border-nexus-500 bg-nexus-600/15 text-nexus-200'
            : 'border-line text-zinc-400 hover:bg-surface-hover hover:text-zinc-200'
        }`}
      >
        <PaperclipIcon className="h-4 w-4" />
      </button>

      {open && (
        <div className="absolute bottom-full end-0 z-20 mb-2 w-80 rounded-xl border border-line bg-popover p-3 shadow-xl">
          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
            Add to this topic
          </p>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="mt-2 w-full rounded-lg border border-line px-2.5 py-1.5 text-start text-[12px] text-zinc-200 transition-colors hover:bg-surface-hover disabled:opacity-40"
          >
            Choose a file…
            <span className="mt-0.5 block text-[10px] text-zinc-500">
              PDF, EPUB, DOCX, text, subtitles, images, audio and video
            </span>
          </button>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void addUrl();
            }}
            className="mt-2"
          >
            <label
              htmlFor="composer-source-url"
              className="text-[10px] uppercase tracking-wider text-zinc-500"
            >
              or paste a web page
            </label>
            <div className="mt-1 flex items-center gap-1.5">
              <input
                id="composer-source-url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://…"
                aria-label="Web page URL"
                className="min-w-0 flex-1 rounded-lg border border-line bg-surface-hover px-2 py-1 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
              />
              <button
                type="submit"
                disabled={busy || url.trim() === ''}
                className="shrink-0 rounded-lg bg-nexus-600 px-2 py-1 text-[11px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
              >
                Add
              </button>
            </div>
          </form>
          <input
            ref={fileRef}
            type="file"
            aria-label="Add a source file"
            data-testid="composer-source-file"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
            }}
          />
          <p className="mt-2 text-[10px] leading-relaxed text-zinc-500">
            The source is added to the topic and becomes usable when indexing
            finishes; it is not scoped to this question automatically.
          </p>
        </div>
      )}
    </div>
  );
}
