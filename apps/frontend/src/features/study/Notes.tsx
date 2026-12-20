import { useState } from 'react';
import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';
import { CommentThread } from './CommentThread';

export function Notes({ workspaceId }: { workspaceId: string }) {
  const utils = trpc.useUtils();
  const toast = useToast();
  const notes = trpc.notes.notes.list.useQuery({ workspaceId });
  const highlights = trpc.notes.highlights.list.useQuery({ workspaceId });
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  // Which note/highlight has its comment thread expanded (issue #102).
  const [openThread, setOpenThread] = useState<string | null>(null);

  const invalidate = () => {
    void utils.notes.notes.list.invalidate({ workspaceId });
    void utils.notes.highlights.list.invalidate({ workspaceId });
  };

  const createNote = trpc.notes.notes.create.useMutation({
    onSuccess: () => {
      setTitle('');
      setContent('');
      invalidate();
    },
    onError: (err) =>
      toast.push({
        kind: 'error',
        message: `Save note failed: ${err.message}`,
      }),
  });
  const deleteNote = trpc.notes.notes.delete.useMutation({
    onSuccess: invalidate,
  });
  const deleteHighlight = trpc.notes.highlights.delete.useMutation({
    onSuccess: invalidate,
  });
  // A note (or a highlight) is study material too: the same generator the
  // Decks tab uses turns it into cards in the default deck.
  const makeCards = trpc.study.cards.generate.useMutation({
    onSuccess: (data) => {
      toast.push({
        kind: 'success',
        message: `Created ${data.created.length} flashcard${data.created.length === 1 ? '' : 's'} in your deck.`,
      });
      void utils.study.decks.list.invalidate({ workspaceId });
      void utils.study.progress.invalidate({ workspaceId });
    },
    onError: (err) =>
      toast.push({
        kind: 'error',
        message: `Card generation failed: ${err.message}`,
      }),
  });

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-lg font-semibold">Notes</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (title.trim()) {
              createNote.mutate({
                workspaceId,
                title: title.trim(),
                contentMd: content,
              });
            }
          }}
          className="mt-3 space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4"
        >
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Note title"
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-nexus-500"
          />
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Write in Markdown…"
            rows={3}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-nexus-500"
          />
          <button
            type="submit"
            disabled={!title.trim() || createNote.isPending}
            className="rounded-lg bg-nexus-600 px-4 py-2 text-sm font-semibold text-white hover:bg-nexus-500 disabled:opacity-40"
          >
            {createNote.isPending ? 'Saving…' : 'Save note'}
          </button>
        </form>

        <ul className="mt-4 space-y-2">
          {notes.data?.map((note) => (
            <li
              key={note.id}
              className="group rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{note.title}</p>
                  {note.contentMd && (
                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-zinc-500">
                      {note.contentMd}
                    </p>
                  )}
                  {note.tags.length > 0 && (
                    <p className="mt-1 text-[10px] text-zinc-600">
                      {note.tags.join(' · ')}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {note.contentMd.trim().length + note.title.length >= 20 && (
                    <button
                      type="button"
                      onClick={() =>
                        makeCards.mutate({
                          workspaceId,
                          text: `${note.title}\n\n${note.contentMd}`.slice(
                            0,
                            8000,
                          ),
                          count: 5,
                        })
                      }
                      disabled={makeCards.isPending}
                      aria-label={`Make cards from ${note.title}`}
                      title="Generate flashcards from this note"
                      className="rounded-lg border border-zinc-800 px-2 py-1 text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-nexus-200 disabled:opacity-40"
                    >
                      Cards
                    </button>
                  )}
                  <button
                    onClick={() =>
                      setOpenThread(openThread === note.id ? null : note.id)
                    }
                    aria-expanded={openThread === note.id}
                    aria-label={`Comments on ${note.title}`}
                    className={`rounded-lg border px-2 py-1 text-[11px] ${
                      note.commentCount > 0 || openThread === note.id
                        ? 'border-nexus-800 text-nexus-200'
                        : 'border-zinc-800 text-zinc-500'
                    } hover:bg-zinc-800`}
                  >
                    💬 {note.commentCount}
                  </button>
                  <button
                    onClick={() => deleteNote.mutate({ noteId: note.id })}
                    aria-label="Delete note"
                    className="rounded p-1 text-zinc-600 opacity-0 hover:bg-zinc-800 hover:text-red-400 group-hover:opacity-100"
                  >
                    ✕
                  </button>
                </div>
              </div>
              {openThread === note.id && (
                <CommentThread
                  workspaceId={workspaceId}
                  targetKind="note"
                  targetId={note.id}
                />
              )}
            </li>
          ))}
          {notes.data?.length === 0 && (
            <li className="text-xs text-zinc-600">
              No notes yet. Select a passage in chat and choose “Highlight”.
            </li>
          )}
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Highlights</h2>
        <ul className="mt-3 space-y-2">
          {highlights.data?.map((highlight) => (
            <li
              key={highlight.id}
              className="group rounded-xl border border-amber-900/30 bg-amber-950/10 px-4 py-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="border-l-2 border-amber-500/60 pl-3 text-sm text-zinc-300">
                    “{highlight.quotedText.slice(0, 300)}”
                  </p>
                  {highlight.note && (
                    <p className="mt-1.5 text-xs text-zinc-500">
                      {highlight.note}
                    </p>
                  )}
                  {highlight.documentId && (
                    <button
                      type="button"
                      onClick={() =>
                        window.dispatchEvent(
                          new CustomEvent('nexus:view-source', {
                            detail: {
                              documentId: highlight.documentId,
                              page: highlight.page ?? null,
                            },
                          }),
                        )
                      }
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-nexus-300 hover:underline"
                      title="Open this passage in its source"
                    >
                      {highlight.documentTitle ?? 'Source'}
                      {highlight.page != null
                        ? ` · p. ${highlight.page}`
                        : ''}{' '}
                      →
                    </button>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {highlight.quotedText.trim().length >= 20 && (
                    <button
                      type="button"
                      onClick={() =>
                        makeCards.mutate({
                          workspaceId,
                          text: `${highlight.quotedText}${highlight.note ? `\n\n${highlight.note}` : ''}`.slice(
                            0,
                            8000,
                          ),
                          count: 3,
                        })
                      }
                      disabled={makeCards.isPending}
                      aria-label="Make cards from this highlight"
                      title="Generate flashcards from this highlight"
                      className="rounded-lg border border-zinc-800 px-2 py-1 text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-nexus-200 disabled:opacity-40"
                    >
                      Cards
                    </button>
                  )}
                  <button
                    onClick={() =>
                      setOpenThread(
                        openThread === highlight.id ? null : highlight.id,
                      )
                    }
                    aria-expanded={openThread === highlight.id}
                    aria-label="Comments on this highlight"
                    className={`rounded-lg border px-2 py-1 text-[11px] ${
                      highlight.commentCount > 0 || openThread === highlight.id
                        ? 'border-nexus-800 text-nexus-200'
                        : 'border-zinc-800 text-zinc-500'
                    } hover:bg-zinc-800`}
                  >
                    💬 {highlight.commentCount}
                  </button>
                  <button
                    onClick={() =>
                      deleteHighlight.mutate({ highlightId: highlight.id })
                    }
                    aria-label="Delete highlight"
                    className="rounded p-1 text-zinc-600 opacity-0 hover:bg-zinc-800 hover:text-red-400 group-hover:opacity-100"
                  >
                    ✕
                  </button>
                </div>
              </div>
              {openThread === highlight.id && (
                <CommentThread
                  workspaceId={workspaceId}
                  targetKind="highlight"
                  targetId={highlight.id}
                />
              )}
            </li>
          ))}
          {highlights.data?.length === 0 && (
            <li className="text-xs text-zinc-600">
              No highlights yet. Select text in a chat answer to save one.
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
