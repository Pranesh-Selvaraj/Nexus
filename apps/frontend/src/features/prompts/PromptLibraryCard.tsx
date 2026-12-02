import { useState } from 'react';

import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';
import {
  parsePromptVariables,
  PROMPT_BODY_MAX,
  PROMPT_NAME_MAX,
  promptSlug,
} from '@nexus/contracts';

/**
 * The prompt library (Settings → Tutor & prompts).
 *
 * A saved prompt is a repeated instruction with a name: it becomes a `/` entry
 * in the composer. Variables are `{{name}}` placeholders; they are parsed from
 * the body rather than stored, so editing the text can never leave stale
 * variable metadata behind. The card shows what the composer will ask for.
 */
export function PromptLibraryCard() {
  const toast = useToast();
  const utils = trpc.useUtils();
  const prompts = trpc.prompts.list.useQuery(undefined);
  const create = trpc.prompts.create.useMutation({
    onSuccess: () => void utils.prompts.list.invalidate(),
  });
  const update = trpc.prompts.update.useMutation({
    onSuccess: () => void utils.prompts.list.invalidate(),
  });
  const remove = trpc.prompts.remove.useMutation({
    onSuccess: () => void utils.prompts.list.invalidate(),
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [body, setBody] = useState('');

  const variables = parsePromptVariables(body);
  const canSave = name.trim() !== '' && body.trim() !== '';

  function reset() {
    setEditingId(null);
    setName('');
    setDescription('');
    setBody('');
  }

  async function save(): Promise<void> {
    if (!canSave) return;
    try {
      if (editingId) {
        await update.mutateAsync({
          id: editingId,
          name: name.trim(),
          description: description.trim() || undefined,
          body,
        });
        toast.push({ kind: 'success', message: 'Prompt updated' });
      } else {
        await create.mutateAsync({
          name: name.trim(),
          description: description.trim() || undefined,
          body,
        });
        toast.push({ kind: 'success', message: 'Prompt saved' });
      }
      reset();
    } catch (error) {
      toast.push({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Could not save',
      });
    }
  }

  return (
    <div>
      <div className="divide-y divide-line">
        {(prompts.data ?? []).map((prompt) => (
          <div key={prompt.id} className="flex items-start gap-3 px-5 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-zinc-200">
                <span className="rounded bg-surface-hover px-1 font-mono text-[10px] text-nexus-300">
                  /{promptSlug(prompt.name)}
                </span>
                <span>{prompt.name}</span>
                {prompt.variables.map((variable) => (
                  <span
                    key={variable}
                    className="rounded border border-line px-1 text-[10px] text-zinc-500"
                  >
                    {`{{${variable}}}`}
                  </span>
                ))}
              </p>
              {prompt.description && (
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {prompt.description}
                </p>
              )}
              <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-[11px] leading-relaxed text-zinc-400">
                {prompt.body}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setEditingId(prompt.id);
                  setName(prompt.name);
                  setDescription(prompt.description ?? '');
                  setBody(prompt.body);
                }}
                className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-300 hover:bg-surface-hover"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => remove.mutate({ id: prompt.id })}
                aria-label={`Delete prompt ${prompt.name}`}
                className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover hover:text-red-300"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
        {(prompts.data ?? []).length === 0 && (
          <p className="px-5 py-4 text-[11px] leading-relaxed text-zinc-500">
            {'No saved prompts yet. A prompt you repeat — "explain this for '}
            {'{{level}}, then quiz me" — becomes a '}
            <code>/</code> {'entry in the composer.'}
          </p>
        )}
      </div>

      <div className="border-t border-line px-5 py-4">
        <p className="text-[11px] font-medium text-zinc-300">
          {editingId ? 'Edit prompt' : 'New prompt'}
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={PROMPT_NAME_MAX}
            aria-label="Prompt name"
            placeholder="Name (becomes the /command)"
            className="rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
          />
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            aria-label="Prompt description"
            placeholder="Description (optional)"
            className="rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
          />
        </div>
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={PROMPT_BODY_MAX}
          rows={3}
          aria-label="Prompt body"
          placeholder="Explain {{topic}} in plain words, then quiz me on the three hardest terms."
          className="mt-2 w-full resize-none rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] text-zinc-500">
            {variables.length > 0
              ? `The composer will ask for: ${variables.join(', ')}`
              : 'No variables — inserting it fills the composer directly.'}
          </p>
          <span className="flex items-center gap-1.5">
            {editingId && (
              <button
                type="button"
                onClick={reset}
                className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={() => void save()}
              disabled={!canSave || create.isPending || update.isPending}
              className="rounded-lg bg-nexus-600 px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
            >
              {editingId ? 'Save changes' : 'Save prompt'}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
