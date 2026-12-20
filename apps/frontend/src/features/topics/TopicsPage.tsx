import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import type { WorkspaceArchive } from '@nexus/contracts';

import { useToast } from '../../components/Toast';
import { TopicActionsMenu } from '../shell/TopicActionsMenu';
import { requestMembers } from './members-intent';
import { trpc } from '../../platform/trpc';
import {
  TOPIC_KIND_LABELS,
  topicKindSchema,
  type TopicKind,
} from '@nexus/contracts';

interface Props {
  onOpenTopic: (topicId: string) => void;
  /** Opened through "New topic" on the dashboard. */
  autoCreate?: boolean;
}

/**
 * The topic gallery: every learning space with its size and due work, plus
 * creation and workspace import.
 */
export function TopicsPage({ onOpenTopic, autoCreate = false }: Props) {
  const utils = trpc.useUtils();
  const toast = useToast();
  const overview = trpc.dashboard.overview.useQuery(undefined);
  const packs = trpc.pack.list.useQuery(undefined);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(autoCreate);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  // What the topic is decides which features exist for it (issue #150).
  const [kind, setKind] = useState<TopicKind>('general');
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  // Which card's actions menu is open (button or right-click).
  const [menuFor, setMenuFor] = useState<string | null>(null);
  // Right-click opens the menu at the pointer, not beside the `…` button.
  const [menuAnchor, setMenuAnchor] = useState<{ x: number; y: number } | null>(
    null,
  );

  const installPack = trpc.pack.install.useMutation({
    onSuccess: async (workspace) => {
      await utils.workspace.list.invalidate();
      await utils.dashboard.overview.invalidate();
      await utils.pack.list.invalidate();
      toast.push({
        kind: 'success',
        message: 'Pack installed — your plan is ready',
      });
      onOpenTopic(workspace.id);
    },
    onError: (err) =>
      toast.push({
        kind: 'error',
        message: `Could not install pack: ${err.message}`,
      }),
  });

  const create = trpc.workspace.create.useMutation({
    onSuccess: async (workspace) => {
      await utils.workspace.list.invalidate();
      await utils.dashboard.overview.invalidate();
      setCreating(false);
      setName('');
      setDescription('');
      onOpenTopic(workspace.id);
    },
    onError: (err) =>
      toast.push({
        kind: 'error',
        message: `Could not create topic: ${err.message}`,
      }),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    create.mutate({
      kind,
      name: name.trim(),
      description: description.trim() || undefined,
    });
  }

  async function importArchive(file: File | undefined) {
    if (!file) return;
    setImporting(true);
    try {
      let parsed: WorkspaceArchive;
      try {
        parsed = JSON.parse(await file.text()) as WorkspaceArchive;
      } catch {
        throw new Error('not valid JSON');
      }
      if (parsed.version !== 1 || !parsed.workspace?.name) {
        throw new Error('not a valid Nexus workspace archive');
      }
      const form = new FormData();
      form.append('archive', file);
      const response = await fetch('/api/workspace/import', {
        method: 'POST',
        body: form,
      });
      const body = (await response.json().catch(() => null)) as {
        workspace?: { id: string };
        error?: string;
      } | null;
      if (!response.ok || !body?.workspace) {
        throw new Error(body?.error ?? `Import failed (${response.status})`);
      }
      await utils.workspace.list.invalidate();
      await utils.dashboard.overview.invalidate();
      toast.push({ kind: 'success', message: 'Topic imported' });
      onOpenTopic(body.workspace.id);
    } catch (err) {
      toast.push({
        kind: 'error',
        message: `Import failed: ${err instanceof Error ? err.message : 'invalid file'}`,
      });
    } finally {
      setImporting(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  const topics = (overview.data?.topics ?? []).filter((topic) =>
    topic.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl px-5 py-8 md:px-8">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Your topics</h1>
            <p className="mt-1 max-w-xl text-sm text-zinc-400">
              One topic per thing you are learning. Add sources, ask questions,
              generate practice and review what matters.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search topics"
              className="w-44 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-nexus-500 focus:outline-none"
            />
            <button
              onClick={() => fileInput.current?.click()}
              disabled={importing}
              className="rounded-xl border border-zinc-700 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
            >
              {importing ? 'Importing...' : 'Import backup'}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(event) => void importArchive(event.target.files?.[0])}
            />
            <button
              onClick={() => setCreating(true)}
              className="rounded-xl bg-nexus-600 px-4 py-2 text-sm font-semibold text-white hover:bg-nexus-500"
            >
              + New topic
            </button>
          </div>
        </header>

        {creating && (
          <form
            onSubmit={submit}
            className="mt-5 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4"
          >
            <h2 className="text-sm font-semibold text-zinc-200">New topic</h2>
            <fieldset className="mt-3">
              <legend className="text-[11px] text-zinc-500">
                What kind of topic is this?
              </legend>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {topicKindSchema.options.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setKind(option)}
                    aria-pressed={kind === option}
                    title={TOPIC_KIND_LABELS[option].hint}
                    className={`rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                      kind === option
                        ? 'border-nexus-500 bg-nexus-600/20 text-nexus-200'
                        : 'border-line text-zinc-400 hover:bg-surface-hover'
                    }`}
                  >
                    {TOPIC_KIND_LABELS[option].label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-zinc-600">
                {TOPIC_KIND_LABELS[kind].hint}
              </p>
            </fieldset>

            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <label className="text-[11px] text-zinc-500">
                Topic name
                <input
                  autoFocus
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Linear algebra, Art history, German B1"
                  maxLength={80}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-nexus-500 focus:outline-none"
                />
              </label>
              <label className="text-[11px] text-zinc-500">
                What do you want to learn? (optional)
                <input
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="A goal, a course, an exam..."
                  maxLength={200}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-nexus-500 focus:outline-none"
                />
              </label>
              <div className="flex items-end gap-2">
                <button
                  type="submit"
                  disabled={create.isPending || !name.trim()}
                  className="rounded-lg bg-nexus-600 px-4 py-2 text-sm font-semibold text-white hover:bg-nexus-500 disabled:opacity-40"
                >
                  {create.isPending ? 'Creating...' : 'Create'}
                </button>
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:bg-zinc-800"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}

        {overview.isLoading && (
          <p className="mt-8 text-sm text-zinc-500">Loading topics...</p>
        )}

        {!overview.isLoading && topics.length === 0 && (
          <div className="mt-8 rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/30 p-10 text-center">
            <h2 className="text-lg font-semibold text-zinc-200">
              {query
                ? 'No topic matches that search'
                : 'Your first topic awaits'}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-zinc-400">
              {query
                ? 'Try another word, or clear the search.'
                : 'Create a topic for whatever you want to learn, then add a PDF, a web page, a lecture recording or an image.'}
            </p>
          </div>
        )}

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {topics.map((topic) => (
            <article
              key={topic.id}
              onContextMenu={(event) => {
                event.preventDefault();
                setMenuAnchor({ x: event.clientX, y: event.clientY });
                setMenuFor(topic.id);
              }}
              className="group flex flex-col rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 transition-colors hover:border-nexus-700/60"
            >
              <button
                onClick={() => onOpenTopic(topic.id)}
                className="text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="min-w-0 truncate text-sm font-semibold text-zinc-100">
                    {topic.name}
                  </h2>
                  {topic.dueCount > 0 && (
                    <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      {topic.dueCount} due
                    </span>
                  )}
                </div>
                <p className="mt-1 line-clamp-2 min-h-[2.2em] text-[11px] leading-relaxed text-zinc-500">
                  {topic.description ?? 'No description yet'}
                </p>
              </button>
              <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
                <span>
                  {topic.documentCount} source
                  {topic.documentCount === 1 ? '' : 's'}
                  {topic.processingCount > 0 && (
                    <span className="text-amber-400">
                      {' '}
                      · {topic.processingCount} processing
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-1">
                  <TopicActionsMenu
                    topic={topic}
                    open={menuFor === topic.id}
                    anchor={menuFor === topic.id ? menuAnchor : null}
                    onOpenChange={(open) => {
                      setMenuFor(open ? topic.id : null);
                      if (!open) setMenuAnchor(null);
                    }}
                    onRenamed={() => undefined}
                    onDeleted={() => void utils.dashboard.overview.invalidate()}
                    onOpenMembers={() => {
                      requestMembers(topic.id);
                      onOpenTopic(topic.id);
                    }}
                  />
                  <button
                    onClick={() => onOpenTopic(topic.id)}
                    className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] text-zinc-300 transition-colors hover:bg-zinc-700 hover:text-white"
                  >
                    Open →
                  </button>
                </span>
              </div>
            </article>
          ))}
        </div>

        {(packs.data?.packs.length ?? 0) > 0 && (
          <section className="mt-8" aria-label="Domain packs">
            <div className="flex items-baseline justify-between">
              <div>
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                  Start from a pack
                </h2>
                <p className="mt-0.5 text-[11px] text-zinc-600">
                  A pack installs a ready topic with a plan, starter questions
                  and a flashcard deck you can edit.
                </p>
              </div>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
              {packs.data?.packs.map((pack) => {
                const installedId = packs.data?.installed[pack.id];
                return (
                  <article
                    key={pack.id}
                    className="flex flex-col rounded-2xl border border-zinc-800 bg-gradient-to-b from-zinc-900/70 to-zinc-900/30 p-3"
                  >
                    <div className="flex items-start gap-2">
                      <span className="text-xl" aria-hidden>
                        {pack.icon}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-xs font-semibold text-zinc-100">
                          {pack.name}
                        </h3>
                        <p className="text-[10px] uppercase tracking-wide text-zinc-600">
                          {pack.domain}
                        </p>
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-3 min-h-[3.2em] flex-1 text-[11px] leading-relaxed text-zinc-500">
                      {pack.description}
                    </p>
                    <p className="mt-1 text-[10px] text-zinc-600">
                      {pack.cardCount} cards · {pack.plan.steps.length}-step
                      plan
                    </p>
                    <button
                      onClick={() =>
                        installedId
                          ? onOpenTopic(installedId)
                          : installPack.mutate({ packId: pack.id })
                      }
                      disabled={installPack.isPending}
                      className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                        installedId
                          ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                          : 'border-nexus-600/50 bg-nexus-600/10 text-nexus-200 hover:bg-nexus-600/20'
                      }`}
                    >
                      {installedId
                        ? 'Open topic'
                        : installPack.isPending
                          ? 'Installing...'
                          : 'Install pack'}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
