import { useEffect, useMemo, useRef, useState } from 'react';

import type { NoteWithWorkspace } from '@nexus/contracts';

import { Markdown } from '../../components/LazyMarkdown';
import { useToast } from '../../components/Toast';
import { IconPlus, IconSearch } from '../../components/Icons';
import { trpc } from '../../platform/trpc';

const AUTOSAVE_MS = 700;

/**
 * Notes, across every topic (issue #136).
 *
 * Notes already lived inside a topic's Practice view, which meant a note was
 * only findable by remembering where it was written. This is the same data with
 * a global view: search over title and body, grouped by topic, edited in place
 * with a debounced autosave. Editing stays explicit enough to be safe — the
 * draft is kept locally and the save indicator says exactly what happened.
 */
export function NotesPage() {
  const utils = trpc.useUtils();
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [preview, setPreview] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>(
    'idle',
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const saveTimer = useRef<number | null>(null);

  // Typing should not fire a request per keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const notes = trpc.notes.notes.all.useQuery({
    query: debouncedQuery || undefined,
    limit: 200,
  });
  const workspaces = trpc.workspace.list.useQuery(undefined);

  const createNote = trpc.notes.notes.create.useMutation({
    onSuccess: (created) => {
      void utils.notes.notes.all.invalidate();
      setSelectedId(created.id);
      setDraftTitle(created.title);
      setDraftBody(created.contentMd);
      setStatus('saved');
      toast.push({ kind: 'success', message: 'Note created' });
    },
    onError: (error) =>
      toast.push({
        kind: 'error',
        message: `Could not create: ${error.message}`,
      }),
  });
  const updateNote = trpc.notes.notes.update.useMutation({
    onSuccess: () => {
      setStatus('saved');
      void utils.notes.notes.all.invalidate();
    },
    onError: (error) => {
      setStatus('error');
      toast.push({
        kind: 'error',
        message: `Could not save: ${error.message}`,
      });
    },
  });
  const deleteNote = trpc.notes.notes.delete.useMutation({
    onSuccess: () => {
      void utils.notes.notes.all.invalidate();
      setSelectedId(null);
      toast.push({ kind: 'success', message: 'Note deleted' });
    },
  });

  const selected = useMemo(
    () => notes.data?.find((note) => note.id === selectedId) ?? null,
    [notes.data, selectedId],
  );

  // Load the selected note into the editor whenever the selection changes.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  if (selected && selected.id !== loadedId) {
    setLoadedId(selected.id);
    setDraftTitle(selected.title);
    setDraftBody(selected.contentMd);
    setStatus('idle');
    setConfirmDelete(false);
    setPreview(false);
  }

  /** One place that decides when a note needs writing. */
  function scheduleSave(nextTitle: string, nextBody: string) {
    if (!selected) return;
    if (nextTitle === selected.title && nextBody === selected.contentMd) return;
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    setStatus('saving');
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = null;
      updateNote.mutate({
        noteId: selected.id,
        title: nextTitle.trim() || 'Untitled note',
        contentMd: nextBody,
      });
    }, AUTOSAVE_MS);
  }

  useEffect(
    () => () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    },
    [],
  );

  function createNoteHere() {
    const workspaceId = workspaces.data?.[0]?.id;
    if (!workspaceId) {
      toast.push({
        kind: 'error',
        message: 'Create a topic first — a note lives in a topic.',
      });
      return;
    }
    createNote.mutate({
      workspaceId,
      title: 'Untitled note',
      contentMd: '',
      tags: [],
    });
  }

  const grouped = useMemo(() => {
    const groups = new Map<
      string,
      { name: string; notes: NoteWithWorkspace[] }
    >();
    for (const note of notes.data ?? []) {
      const group = groups.get(note.workspaceId) ?? {
        name: note.workspaceName,
        notes: [],
      };
      group.notes.push(note);
      groups.set(note.workspaceId, group);
    }
    return [...groups.entries()].map(([id, group]) => ({ id, ...group }));
  }, [notes.data]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="border-b border-line px-5 py-4 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <div className="me-2">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
              Notes
            </h1>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {(notes.data?.length ?? 0) === 1
                ? '1 note'
                : `${notes.data?.length ?? 0} notes`}
              {debouncedQuery
                ? ` matching “${debouncedQuery}”`
                : ' across your topics'}
            </p>
          </div>
          <div className="relative min-w-0 flex-1 sm:max-w-md">
            <IconSearch className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search every note"
              aria-label="Search notes"
              className="w-full rounded-full border border-line bg-surface py-2 pe-3.5 ps-9 text-[13px] text-zinc-200 outline-none transition-colors placeholder:text-zinc-500 focus:border-nexus-500"
            />
          </div>
          <button
            onClick={createNoteHere}
            disabled={createNote.isPending}
            className="ms-auto flex items-center gap-1.5 rounded-full bg-nexus-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
          >
            <IconPlus className="h-3.5 w-3.5" />
            New note
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* List: full width on a phone until a note is opened. */}
        <div
          className={`${selectedId ? 'hidden md:block' : 'block'} w-full shrink-0 overflow-y-auto border-e border-line bg-rail p-2.5 md:w-64 lg:w-72`}
        >
          {notes.isLoading && (
            <p className="px-2 py-1 text-[11px] text-zinc-600">
              Loading notes…
            </p>
          )}
          {!notes.isLoading && (notes.data?.length ?? 0) === 0 && (
            <p className="px-2 py-3 text-[11px] leading-relaxed text-zinc-600">
              {debouncedQuery
                ? 'No note matches that search.'
                : 'No notes yet. Write one here, or from a card or passage in Practice → Notes.'}
            </p>
          )}
          {grouped.map((group) => (
            <div key={group.id} className="mb-3">
              <p className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-zinc-600">
                {group.name}
              </p>
              {group.notes.map((note) => (
                <button
                  key={note.id}
                  onClick={() => setSelectedId(note.id)}
                  className={`block w-full rounded-xl px-3 py-2 text-start transition-colors ${
                    note.id === selectedId
                      ? 'bg-surface shadow-sm ring-1 ring-line'
                      : 'hover:bg-surface-hover'
                  }`}
                >
                  <span className="block truncate text-[13px] text-zinc-200">
                    {note.title}
                  </span>
                  <span className="block truncate text-[10px] text-zinc-500">
                    {note.contentMd.replace(/[#*`>]/g, '').slice(0, 80) ||
                      'Empty note'}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>

        {/* Editor */}
        <div
          className={`${selected ? 'block' : 'hidden md:block'} min-w-0 flex-1 overflow-y-auto`}
        >
          {!selected && (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
              <p className="text-sm text-zinc-300">
                Pick a note, or write a new one
              </p>
              <p className="max-w-sm text-xs leading-relaxed text-zinc-500">
                Notes are shared with the topic they belong to, so they also
                show up under Practice → Notes.
              </p>
            </div>
          )}
          {selected && (
            <div className="mx-auto max-w-3xl px-5 py-5 lg:px-8 lg:py-7">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded-full border border-line px-2.5 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover md:hidden"
                >
                  ← All notes
                </button>
                <input
                  value={draftTitle}
                  onChange={(event) => {
                    setDraftTitle(event.target.value);
                    scheduleSave(event.target.value, draftBody);
                  }}
                  aria-label="Note title"
                  className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1 py-1 text-lg font-semibold tracking-tight text-zinc-100 outline-none transition-colors hover:border-line focus:border-nexus-500"
                />
                <button
                  onClick={() => setPreview((on) => !on)}
                  aria-pressed={preview}
                  className="rounded-full border border-line px-3 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover"
                >
                  {preview ? 'Edit' : 'Preview'}
                </button>
                <button
                  onClick={() => {
                    if (confirmDelete) {
                      deleteNote.mutate({ noteId: selected.id });
                      return;
                    }
                    setConfirmDelete(true);
                  }}
                  className={`rounded-full border px-3 py-1 text-[11px] transition-colors ${
                    confirmDelete
                      ? 'border-red-800 bg-red-950/40 text-red-300'
                      : 'border-line text-zinc-400 hover:bg-surface-hover'
                  }`}
                >
                  {confirmDelete ? 'Delete?' : 'Delete'}
                </button>
              </div>

              <div className="mt-1 flex items-center gap-2 px-1 text-[10px] text-zinc-500">
                <span className="truncate">{selected.workspaceName}</span>
                <span aria-hidden>·</span>
                <span>
                  {status === 'saving'
                    ? 'Saving…'
                    : status === 'saved'
                      ? 'Saved'
                      : status === 'error'
                        ? 'Not saved'
                        : `Updated ${new Date(selected.updatedAt).toLocaleString()}`}
                </span>
              </div>

              <div className="mt-3">
                {preview ? (
                  <div className="markdown-body rounded-2xl border border-line bg-surface p-5">
                    <Markdown content={draftBody || '_Empty note_'} />
                  </div>
                ) : (
                  <textarea
                    value={draftBody}
                    onChange={(event) => {
                      setDraftBody(event.target.value);
                      scheduleSave(draftTitle, event.target.value);
                    }}
                    aria-label="Note body"
                    dir="auto"
                    placeholder="Write in Markdown — headings, lists, quotes, code."
                    rows={18}
                    className="w-full rounded-2xl border border-line bg-surface px-5 py-4 text-[14px] leading-relaxed text-zinc-200 outline-none transition-colors placeholder:text-zinc-500 focus:border-nexus-500"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
