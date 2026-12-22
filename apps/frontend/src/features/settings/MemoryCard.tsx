import { useState } from 'react';

import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';
import { SettingsCard } from './SettingsSection';

const MAX_MEMORIES = 50;
const MAX_LENGTH = 500;

/**
 * Tutor memory: short facts the learner wants Nexus to remember across every
 * chat. Server-side and personal to the account; the prompt block is built per
 * request from the newest rows (max 20, 2000 characters), so forgetting one
 * takes effect on the next question.
 */
export function MemoryCard() {
  const toast = useToast();
  const utils = trpc.useUtils();
  const list = trpc.memory.list.useQuery();
  const [draft, setDraft] = useState('');
  const [forgetting, setForgetting] = useState<{
    id: string;
    content: string;
  } | null>(null);

  const refresh = () => void utils.memory.list.invalidate();
  const create = trpc.memory.create.useMutation({
    onSuccess: () => {
      setDraft('');
      refresh();
      toast.push({ kind: 'success', message: 'Memory saved' });
    },
    onError: (err) => toast.push({ kind: 'error', message: err.message }),
  });
  const remove = trpc.memory.delete.useMutation({
    onSuccess: () => {
      setForgetting(null);
      refresh();
      toast.push({ kind: 'info', message: 'Memory forgotten' });
    },
    onError: (err) => toast.push({ kind: 'error', message: err.message }),
  });

  const memories = list.data ?? [];
  const trimmed = draft.trim();
  const canAdd =
    trimmed.length >= 3 &&
    trimmed.length <= MAX_LENGTH &&
    memories.length < MAX_MEMORIES &&
    !create.isPending;

  return (
    <SettingsCard
      title="Tutor memory"
      description="Short facts Nexus should remember about you in every chat — your goals, your level, or how you like explanations. Personal to your account and never shared with a topic's members."
    >
      <div className="border-b border-line px-5 py-4">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (canAdd) create.mutate({ content: trimmed });
          }}
        >
          <label htmlFor="memory-input" className="sr-only">
            What should Nexus remember?
          </label>
          <textarea
            id="memory-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={2}
            maxLength={MAX_LENGTH}
            placeholder="e.g. I'm preparing for the Goethe B1 exam in June; use worked examples first."
            className="w-full resize-y rounded-lg border border-line bg-surface-hover px-3 py-2 text-[13px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-[10px] text-zinc-500">
              {memories.length} of {MAX_MEMORIES} · used in new chats
            </p>
            <div className="flex items-center gap-2">
              {draft.length > 0 && (
                <span className="text-[10px] tabular-nums text-zinc-600">
                  {draft.length}/{MAX_LENGTH}
                </span>
              )}
              <button
                type="submit"
                disabled={!canAdd}
                className="rounded-lg bg-nexus-600 px-3 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
              >
                {create.isPending ? 'Saving…' : 'Add memory'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {list.isLoading ? (
        <p className="px-5 py-4 text-[11px] text-zinc-500">Loading…</p>
      ) : memories.length === 0 ? (
        <p className="px-5 py-5 text-[11px] leading-relaxed text-zinc-500">
          No memories yet. Add one above and Nexus keeps it in mind across every
          topic — for example your exam date or the way you like explanations.
        </p>
      ) : (
        <ul className="max-h-80 divide-y divide-line overflow-y-auto">
          {memories.map((memory) => (
            <li key={memory.id} className="flex items-start gap-3 px-5 py-3">
              <p className="min-w-0 flex-1 text-[12px] leading-relaxed text-zinc-300">
                {memory.content}
              </p>
              <button
                type="button"
                onClick={() =>
                  setForgetting({ id: memory.id, content: memory.content })
                }
                aria-label={`Forget memory: ${memory.content}`}
                className="shrink-0 rounded px-1.5 py-0.5 text-[10px] text-zinc-500 transition-colors hover:bg-surface-hover hover:text-red-400"
              >
                Forget
              </button>
            </li>
          ))}
        </ul>
      )}

      {forgetting && (
        <ConfirmDialog
          label="Forget memory"
          heading="Forget memory"
          body={`Forget “${forgetting.content.slice(0, 120)}”? It will no longer be included in new chats.`}
          confirmLabel="Forget"
          pending={remove.isPending}
          onCancel={() => setForgetting(null)}
          onConfirm={() => remove.mutate({ id: forgetting.id })}
        />
      )}
    </SettingsCard>
  );
}
