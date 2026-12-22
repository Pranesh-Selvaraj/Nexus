import { useState } from 'react';

import type { ResearchProposal } from '@nexus/contracts';

import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';

interface Props {
  workspaceId: string;
  /** Readers can inspect proposals but cannot propose, approve or dismiss. */
  readOnly?: boolean;
}

/**
 * Source scout (phase 15b). Give Nexus a goal, level and timeframe; it searches
 * the web and proposes a reading list and outline with access/licensing notes.
 * Nothing is ingested until the learner ticks specific links and presses Add —
 * the approval gate is the server, not just this button.
 */
export function ResearchPanel({ workspaceId, readOnly = false }: Props) {
  const utils = trpc.useUtils();
  const toast = useToast();
  const proposals = trpc.research.list.useQuery({ workspaceId });
  const [goal, setGoal] = useState('');
  const [level, setLevel] = useState('');
  const [timeframe, setTimeframe] = useState('');
  // Per-proposal, per-URL ticks. Unchecked by default: approving a source is
  // a deliberate choice, not something a default click can do.
  const [selected, setSelected] = useState<Record<string, string[]>>({});

  const invalidateSources = () => {
    void utils.research.list.invalidate({ workspaceId });
    void utils.document.listByWorkspace.invalidate({ workspaceId });
    void utils.workspace.list.invalidate();
  };

  const propose = trpc.research.propose.useMutation({
    onSuccess: () => {
      setGoal('');
      invalidateSources();
      toast.push({
        kind: 'success',
        message: 'Research proposal ready — review the sources before adding.',
      });
    },
    onError: (err) => toast.push({ kind: 'error', message: err.message }),
  });

  const approve = trpc.research.approve.useMutation({
    onSuccess: (proposal) => {
      setSelected((prev) => ({ ...prev, [proposal.id]: [] }));
      invalidateSources();
      const added = proposal.candidates.filter(
        (candidate) => candidate.status === 'added',
      ).length;
      const failed = proposal.candidates.filter(
        (candidate) => candidate.status === 'failed',
      ).length;
      if (added > 0) {
        toast.push({
          kind: 'success',
          message: `Added ${added} researched source${added === 1 ? '' : 's'} to Researched.`,
        });
      }
      if (failed > 0) {
        toast.push({
          kind: 'error',
          message: `${failed} source${failed === 1 ? '' : 's'} could not be fetched — see the note on the proposal.`,
        });
      }
    },
    onError: (err) => toast.push({ kind: 'error', message: err.message }),
  });

  const dismiss = trpc.research.dismiss.useMutation({
    onSuccess: () => {
      invalidateSources();
      toast.push({ kind: 'info', message: 'Research proposal dismissed' });
    },
    onError: (err) => toast.push({ kind: 'error', message: err.message }),
  });

  const list = proposals.data ?? [];

  function toggle(proposalId: string, url: string): void {
    setSelected((prev) => {
      const current = prev[proposalId] ?? [];
      return {
        ...prev,
        [proposalId]: current.includes(url)
          ? current.filter((item) => item !== url)
          : [...current, url],
      };
    });
  }

  return (
    <details
      className="border-b border-zinc-800 px-4 py-2"
      data-testid="research-panel"
    >
      <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 hover:text-zinc-300">
        Research sources
        {list.length > 0 && (
          <span className="rounded-full bg-nexus-600/20 px-1.5 text-[9px] tabular-nums text-nexus-300">
            {list.length}
          </span>
        )}
      </summary>

      <div className="mt-2 space-y-3">
        {!readOnly && (
          <form
            className="space-y-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              const trimmed = goal.trim();
              if (trimmed.length < 3 || propose.isPending) return;
              propose.mutate({
                workspaceId,
                goal: trimmed,
                ...(level.trim() ? { level: level.trim() } : {}),
                ...(timeframe.trim() ? { timeframe: timeframe.trim() } : {}),
              });
            }}
          >
            <input
              aria-label="Research goal"
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="What do you want to learn?"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950/60 px-2 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-nexus-500"
            />
            <div className="flex gap-1.5">
              <input
                aria-label="Research level"
                value={level}
                onChange={(event) => setLevel(event.target.value)}
                placeholder="Level (optional)"
                className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950/60 px-2 py-1.5 text-[11px] text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-nexus-500"
              />
              <input
                aria-label="Research timeframe"
                value={timeframe}
                onChange={(event) => setTimeframe(event.target.value)}
                placeholder="Timeframe (optional)"
                className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950/60 px-2 py-1.5 text-[11px] text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-nexus-500"
              />
            </div>
            <button
              type="submit"
              disabled={goal.trim().length < 3 || propose.isPending}
              className="w-full rounded-lg bg-nexus-600 px-2 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
            >
              {propose.isPending ? 'Searching the web…' : 'Propose sources'}
            </button>
            <p className="text-[10px] leading-relaxed text-zinc-600">
              Nexus proposes links; nothing is added until you approve specific
              ones. Approved pages are labelled Researched.
            </p>
          </form>
        )}
        {readOnly && (
          <p className="text-[11px] leading-relaxed text-zinc-500">
            Only editors can propose or approve researched sources.
          </p>
        )}

        {proposals.isLoading && (
          <p className="text-[11px] text-zinc-600">Loading proposals…</p>
        )}
        {!proposals.isLoading && list.length === 0 && (
          <p className="text-[11px] text-zinc-600">
            No research proposals yet.
          </p>
        )}

        {list.map((proposal) => (
          <ProposalCard
            key={proposal.id}
            proposal={proposal}
            readOnly={readOnly}
            selected={selected[proposal.id] ?? []}
            onToggle={(url) => toggle(proposal.id, url)}
            approving={approve.isPending}
            dismissing={dismiss.isPending}
            onApprove={() =>
              approve.mutate({
                proposalId: proposal.id,
                urls: selected[proposal.id] ?? [],
              })
            }
            onDismiss={() => dismiss.mutate({ proposalId: proposal.id })}
          />
        ))}
      </div>
    </details>
  );
}

function ProposalCard({
  proposal,
  readOnly,
  selected,
  onToggle,
  onApprove,
  onDismiss,
  approving,
  dismissing,
}: {
  proposal: ResearchProposal;
  readOnly: boolean;
  selected: string[];
  onToggle: (url: string) => void;
  onApprove: () => void;
  onDismiss: () => void;
  approving: boolean;
  dismissing: boolean;
}) {
  const statusTone =
    proposal.status === 'approved'
      ? 'bg-emerald-500/15 text-emerald-300'
      : proposal.status === 'dismissed'
        ? 'bg-zinc-800 text-zinc-400'
        : 'bg-nexus-600/20 text-nexus-300';

  return (
    <article
      aria-label={`Research proposal: ${proposal.goal}`}
      className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-zinc-200">{proposal.goal}</p>
          <p className="mt-0.5 flex flex-wrap gap-x-2 text-[10px] text-zinc-500">
            {proposal.level && <span>Level: {proposal.level}</span>}
            {proposal.timeframe && <span>Timeframe: {proposal.timeframe}</span>}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${statusTone}`}
        >
          {proposal.status}
        </span>
      </div>

      {proposal.outline.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
            Outline ({proposal.outline.length} steps)
          </summary>
          <ol className="mt-1 space-y-1">
            {proposal.outline.map((item, index) => (
              <li key={item.title} className="text-[11px] text-zinc-400">
                <span className="font-medium text-zinc-300">
                  {index + 1}. {item.title}
                </span>{' '}
                <span className="text-zinc-600">· {item.minutes} min</span>
                <p className="text-[10px] leading-relaxed text-zinc-500">
                  {item.summary}
                </p>
              </li>
            ))}
          </ol>
        </details>
      )}

      <ul className="mt-2 space-y-2">
        {proposal.candidates.map((candidate) => {
          const addable =
            candidate.status === 'proposed' || candidate.status === 'failed';
          return (
            <li
              key={candidate.url}
              data-lane="researched"
              className="rounded-md border border-zinc-800/80 bg-zinc-950/40 p-2"
            >
              <div className="flex items-start gap-1.5">
                {addable && !readOnly && (
                  <input
                    type="checkbox"
                    aria-label={`Choose ${candidate.title}`}
                    checked={selected.includes(candidate.url)}
                    onChange={() => onToggle(candidate.url)}
                    className="mt-0.5 shrink-0 accent-violet-500"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <a
                    href={candidate.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="block truncate text-[11px] font-medium text-nexus-300 hover:underline"
                    title={candidate.url}
                  >
                    {candidate.title}
                  </a>
                  <p className="truncate text-[10px] text-zinc-600">
                    {candidate.domain}
                  </p>
                  {candidate.snippet && (
                    <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-zinc-500">
                      {candidate.snippet}
                    </p>
                  )}
                  <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">
                    {candidate.accessNote} · {candidate.licenceNote}
                  </p>
                  {candidate.status === 'added' && (
                    <p className="mt-1 text-[10px] font-medium text-emerald-400">
                      Added to Researched
                    </p>
                  )}
                  {candidate.status === 'failed' && (
                    <p className="mt-1 text-[10px] text-red-400">
                      Failed: {candidate.error ?? 'could not fetch'}
                    </p>
                  )}
                  {candidate.status === 'dismissed' && (
                    <p className="mt-1 text-[10px] text-zinc-600">Dismissed</p>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {proposal.notes.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
            Access, licensing &amp; lanes
          </summary>
          <ul className="mt-1 space-y-1">
            {proposal.notes.map((note) => (
              <li
                key={note}
                className="text-[10px] leading-relaxed text-zinc-500"
              >
                {note}
              </li>
            ))}
          </ul>
        </details>
      )}

      {!readOnly && proposal.status !== 'dismissed' && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {proposal.candidates.some(
            (candidate) =>
              candidate.status === 'proposed' || candidate.status === 'failed',
          ) && (
            <button
              type="button"
              onClick={onApprove}
              disabled={selected.length === 0 || approving}
              className="rounded-lg bg-nexus-600 px-2 py-1 text-[10px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
            >
              {approving
                ? 'Adding…'
                : `Add selected${selected.length > 0 ? ` (${selected.length})` : ''}`}
            </button>
          )}
          {proposal.status === 'proposed' && (
            <button
              type="button"
              onClick={onDismiss}
              disabled={dismissing}
              className="rounded-lg border border-zinc-700 px-2 py-1 text-[10px] text-zinc-400 transition-colors hover:bg-zinc-800 disabled:opacity-40"
            >
              Dismiss
            </button>
          )}
        </div>
      )}
    </article>
  );
}
