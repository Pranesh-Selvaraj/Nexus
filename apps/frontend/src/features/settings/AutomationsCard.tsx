import { useState } from 'react';

import type { AutomationTrigger } from '@nexus/contracts';

import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';

/**
 * Automations (issue #139): a named "when this happens, do that" rule for one
 * topic. Kept to two actions that are safe to state in a form — append a line to
 * a note, or POST a signed JSON body — because the value here is a routine, not a
 * workflow engine.
 *
 * Every firing is recorded, including the failures with their reason: a rule
 * that silently does nothing is worse than no rule.
 */
export function AutomationsCard() {
  const toast = useToast();
  const utils = trpc.useUtils();
  const topics = trpc.workspace.list.useQuery(undefined);
  const rules = trpc.automations.list.useQuery(undefined);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [workspaceId, setWorkspaceId] = useState('');
  const [trigger, setTrigger] = useState<AutomationTrigger>('document.indexed');
  const [actionType, setActionType] = useState<
    'note.append' | 'webhook.deliver'
  >('note.append');
  const [noteTitle, setNoteTitle] = useState('Indexing log');
  const [text, setText] = useState('{{title}} indexed ({{chunkCount}} chunks)');
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  const invalidate = () => void utils.automations.list.invalidate();

  const create = trpc.automations.create.useMutation({
    onSuccess: () => {
      setOpen(false);
      setName('');
      invalidate();
      toast.push({ kind: 'success', message: 'Automation created' });
    },
    onError: (error) =>
      toast.push({
        kind: 'error',
        message: `Could not create: ${error.message}`,
      }),
  });
  const toggle = trpc.automations.setEnabled.useMutation({
    onSuccess: invalidate,
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const remove = trpc.automations.remove.useMutation({
    onSuccess: invalidate,
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const runs = trpc.automations.runs.useQuery(
    { automationId: expanded ?? '' },
    { enabled: expanded !== null },
  );

  function submit() {
    const target = workspaceId || topics.data?.[0]?.id;
    if (!target || !name.trim()) {
      toast.push({ kind: 'error', message: 'Pick a topic and a name' });
      return;
    }
    create.mutate({
      workspaceId: target,
      name: name.trim(),
      trigger,
      action:
        actionType === 'note.append'
          ? { type: 'note.append', noteTitle, text }
          : {
              type: 'webhook.deliver',
              url,
              ...(secret ? { secret } : {}),
            },
    });
  }

  return (
    <div className="space-y-4 p-5">
      <p className="text-xs leading-relaxed text-zinc-500">
        When something happens in a topic, Nexus can append a line to a note or
        POST a signed JSON body. Every firing is recorded below, successes and
        failures alike.
      </p>

      {open ? (
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <div className="flex flex-wrap gap-2">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Rule name"
              aria-label="Rule name"
              className="min-w-40 flex-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-nexus-500"
            />
            <select
              value={workspaceId || topics.data?.[0]?.id || ''}
              onChange={(event) => setWorkspaceId(event.target.value)}
              aria-label="Topic"
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-zinc-200 outline-none focus:border-nexus-500"
            >
              {(topics.data ?? []).map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={trigger}
              onChange={(event) =>
                setTrigger(event.target.value as AutomationTrigger)
              }
              aria-label="Trigger"
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-zinc-200 outline-none focus:border-nexus-500"
            >
              <option value="document.indexed">
                When a document is indexed
              </option>
              <option value="document.failed">When indexing fails</option>
              <option value="note.created">When a note is created</option>
            </select>
            <select
              value={actionType}
              onChange={(event) =>
                setActionType(event.target.value as typeof actionType)
              }
              aria-label="Action"
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-zinc-200 outline-none focus:border-nexus-500"
            >
              <option value="note.append">Append a line to a note</option>
              <option value="webhook.deliver">POST to a URL</option>
            </select>
          </div>

          {actionType === 'note.append' ? (
            <div className="space-y-1.5">
              <input
                value={noteTitle}
                onChange={(event) => setNoteTitle(event.target.value)}
                placeholder="Note title"
                aria-label="Note title"
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-nexus-500"
              />
              <input
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Line to append — supports {{title}}, {{chunkCount}}"
                aria-label="Line to append"
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-nexus-500"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://example.com/hooks/nexus"
                aria-label="Delivery URL"
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-nexus-500"
              />
              <input
                value={secret}
                onChange={(event) => setSecret(event.target.value)}
                placeholder="Signing secret (optional)"
                aria-label="Signing secret"
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-nexus-500"
              />
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={submit}
              disabled={create.isPending}
              className="rounded-lg bg-nexus-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
            >
              {create.isPending ? 'Saving…' : 'Create automation'}
            </button>
            <button
              onClick={() => setOpen(false)}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-zinc-400 hover:bg-white/[0.06]"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-zinc-300 transition-colors hover:bg-white/[0.06]"
        >
          New automation
        </button>
      )}

      {(rules.data?.length ?? 0) === 0 ? (
        <p className="text-[11px] text-zinc-600">
          No automations yet. A rule is a small routine: add a line to an
          indexing log, or notify a script when a source is ready.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {(rules.data ?? []).map((rule) => (
            <li
              key={rule.id}
              className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[12px] text-zinc-200">
                    {rule.name}
                  </p>
                  <p className="truncate text-[10px] text-zinc-500">
                    {rule.trigger} → {rule.action.type}
                    {rule.lastRunAt
                      ? ` · last run ${new Date(rule.lastRunAt).toLocaleString()}`
                      : ' · never run'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    onClick={() =>
                      toggle.mutate({
                        automationId: rule.id,
                        enabled: !rule.enabled,
                      })
                    }
                    aria-pressed={rule.enabled}
                    className={`rounded px-2 py-1 text-[10px] font-medium ${
                      rule.enabled
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-white/[0.06] text-zinc-400'
                    }`}
                  >
                    {rule.enabled ? 'Enabled' : 'Paused'}
                  </button>
                  <button
                    onClick={() =>
                      setExpanded(expanded === rule.id ? null : rule.id)
                    }
                    className="rounded border border-white/10 px-2 py-1 text-[10px] text-zinc-400 hover:bg-white/[0.06]"
                  >
                    Runs
                  </button>
                  <button
                    onClick={() => remove.mutate({ automationId: rule.id })}
                    className="rounded border border-red-900/60 px-2 py-1 text-[10px] text-red-400 hover:bg-red-950/40"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {expanded === rule.id && (
                <div className="mt-2 border-t border-white/[0.06] pt-2">
                  {runs.isLoading && (
                    <p className="text-[10px] text-zinc-600">Loading runs…</p>
                  )}
                  {(runs.data?.length ?? 0) === 0 && !runs.isLoading && (
                    <p className="text-[10px] text-zinc-600">No runs yet.</p>
                  )}
                  <ul className="space-y-1">
                    {(runs.data ?? []).map((run) => (
                      <li
                        key={run.id}
                        className="flex items-start justify-between gap-2 text-[10px]"
                      >
                        <span
                          className={
                            run.status === 'ok'
                              ? 'text-emerald-300/90'
                              : 'text-red-300'
                          }
                        >
                          {run.status === 'ok' ? 'ok' : 'failed'}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-zinc-500">
                          {run.detail ?? '—'}
                        </span>
                        <span className="shrink-0 tabular-nums text-zinc-600">
                          {new Date(run.createdAt).toLocaleTimeString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
