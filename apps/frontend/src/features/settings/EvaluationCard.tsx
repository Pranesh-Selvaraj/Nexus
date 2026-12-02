import { useState } from 'react';

import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';

/**
 * Retrieval evaluation (Settings → Search & retrieval).
 *
 * A golden question names the documents a correct answer must cite. Running the
 * set retrieves for each question through the same pipeline chat uses and reports
 * Recall@k, MRR and nDCG — so a chunking or ranking change can be compared
 * against the last run instead of judged by feel. Runs are kept, newest first.
 */
export function EvaluationCard() {
  const toast = useToast();
  const utils = trpc.useUtils();
  // A golden set belongs to a topic, so the card asks which one it is scoring.
  const topics = trpc.workspace.list.useQuery(undefined);
  const [workspaceId, setWorkspaceId] = useState('');
  const activeWorkspaceId = workspaceId || (topics.data?.[0]?.id ?? '');
  const questions = trpc.evaluation.list.useQuery(
    { workspaceId: activeWorkspaceId },
    { enabled: activeWorkspaceId !== '' },
  );
  const runs = trpc.evaluation.runs.useQuery(
    { workspaceId: activeWorkspaceId },
    { enabled: activeWorkspaceId !== '' },
  );
  const documents = trpc.document.listByWorkspace.useQuery(
    { workspaceId: activeWorkspaceId },
    { enabled: activeWorkspaceId !== '' },
  );
  const create = trpc.evaluation.create.useMutation({
    onSuccess: () => void utils.evaluation.list.invalidate(),
  });
  const remove = trpc.evaluation.remove.useMutation({
    onSuccess: () => void utils.evaluation.list.invalidate(),
  });
  const run = trpc.evaluation.run.useMutation({
    onSuccess: () => {
      void utils.evaluation.runs.invalidate();
      toast.push({ kind: 'success', message: 'Evaluation finished' });
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });

  const [question, setQuestion] = useState('');
  const [expected, setExpected] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const readyDocuments = (documents.data ?? []).filter(
    (document) => document.status === 'ready',
  );
  const latest = runs.data?.[0];
  const previous = runs.data?.[1];
  const canSave = question.trim().length >= 3 && expected.length > 0;

  function save(): void {
    if (!canSave) return;
    create.mutate(
      {
        workspaceId: activeWorkspaceId,
        question: question.trim(),
        expectedDocumentIds: expected,
        ...(notes.trim() === '' ? {} : { notes: notes.trim() }),
      },
      {
        onSuccess: () => {
          setQuestion('');
          setExpected([]);
          setNotes('');
        },
      },
    );
  }

  function delta(current: number, before: number | undefined): string | null {
    if (before === undefined) return null;
    const diff = current - before;
    if (Math.abs(diff) < 0.005) return 'no change';
    return `${diff > 0 ? '+' : ''}${(diff * 100).toFixed(0)} pts`;
  }

  return (
    <div>
      <div className="border-b border-line px-5 py-3">
        <label className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
          <span>Topic</span>
          <select
            value={activeWorkspaceId}
            onChange={(event) => setWorkspaceId(event.target.value)}
            aria-label="Topic to evaluate"
            className="max-w-[18rem] rounded-lg border border-line bg-surface-hover px-2 py-1 text-[12px] text-zinc-200 outline-none focus:border-nexus-500"
          >
            {(topics.data ?? []).map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-zinc-500">
            {questions.data?.length ?? 0} golden question
            {(questions.data?.length ?? 0) === 1 ? '' : 's'}
            {latest
              ? ` · last run ${new Date(latest.createdAt).toLocaleString()} at k=${latest.k}`
              : ''}
          </p>
          <button
            type="button"
            onClick={() => run.mutate({ workspaceId: activeWorkspaceId })}
            disabled={run.isPending || (questions.data?.length ?? 0) === 0}
            className="rounded-lg bg-nexus-600 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
          >
            {run.isPending ? 'Running…' : 'Run evaluation'}
          </button>
        </div>

        {latest && (
          <dl className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                ['Recall@k', latest.summary.recall, previous?.summary.recall],
                ['MRR', latest.summary.mrr, previous?.summary.mrr],
                ['nDCG@k', latest.summary.ndcg, previous?.summary.ndcg],
              ] as const
            ).map(([label, value, before]) => (
              <div
                key={label}
                className="rounded-lg border border-line px-2.5 py-2"
              >
                <dt className="text-[10px] uppercase tracking-wider text-zinc-500">
                  {label}
                </dt>
                <dd className="text-[15px] font-semibold tabular-nums text-zinc-100">
                  {(value * 100).toFixed(0)}%
                </dd>
                <dd className="text-[10px] text-zinc-500">
                  {delta(value, before) ?? 'first run'}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <ul className="divide-y divide-line">
        {(questions.data ?? []).map((item) => {
          const detail = latest?.details.find(
            (entry) => entry.questionId === item.id,
          );
          return (
            <li key={item.id} className="flex items-start gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-[12px] text-zinc-200">{item.question}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  expects{' '}
                  {item.expectedDocumentIds
                    .map(
                      (id) =>
                        documents.data?.find((document) => document.id === id)
                          ?.title ?? 'a removed document',
                    )
                    .join(', ')}
                </p>
                {detail && (
                  <p className="mt-0.5 text-[10px] text-zinc-500">
                    {detail.hits.length > 0
                      ? `found at rank ${detail.hits[0]?.rank}`
                      : 'not retrieved'}
                    {detail.misses.length > 0
                      ? ` · missed ${detail.misses.length}`
                      : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  remove.mutate({ id: item.id, workspaceId: activeWorkspaceId })
                }
                aria-label={`Delete golden question: ${item.question}`}
                className="shrink-0 rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover hover:text-red-300"
              >
                Delete
              </button>
            </li>
          );
        })}
        {(questions.data ?? []).length === 0 && (
          <li className="px-5 py-4 text-[11px] leading-relaxed text-zinc-500">
            No golden questions yet. Add one below with the source that should
            answer it; without expectations every retrieval change is a guess.
          </li>
        )}
      </ul>

      <div className="border-t border-line px-5 py-4">
        <p className="text-[11px] font-medium text-zinc-300">New question</p>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          aria-label="Golden question"
          placeholder="A question this topic's sources should answer"
          className="mt-2 w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
        />
        <fieldset className="mt-2">
          <legend className="text-[10px] uppercase tracking-wider text-zinc-500">
            Documents a correct answer must cite
          </legend>
          <div className="mt-1 max-h-32 space-y-1 overflow-y-auto">
            {readyDocuments.map((document) => (
              <label
                key={document.id}
                className="flex items-center gap-2 text-[11px] text-zinc-300"
              >
                <input
                  type="checkbox"
                  checked={expected.includes(document.id)}
                  onChange={(event) =>
                    setExpected((previous) =>
                      event.target.checked
                        ? [...previous, document.id]
                        : previous.filter((id) => id !== document.id),
                    )
                  }
                  className="accent-nexus-500"
                />
                <span className="truncate">{document.title}</span>
              </label>
            ))}
            {readyDocuments.length === 0 && (
              <p className="text-[11px] text-zinc-500">
                No ready sources yet — index a document first.
              </p>
            )}
          </div>
        </fieldset>
        <div className="mt-2 flex items-center justify-between gap-2">
          <input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            aria-label="Note"
            placeholder="Note (optional)"
            className="min-w-0 flex-1 rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
          />
          <button
            type="button"
            onClick={save}
            disabled={!canSave || create.isPending}
            className="rounded-lg bg-nexus-600 px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
          >
            {create.isPending ? 'Saving…' : 'Add question'}
          </button>
        </div>
      </div>
    </div>
  );
}
