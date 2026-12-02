import { useState } from 'react';

import type { PlaygroundMessage } from '@nexus/contracts';
import { parsePromptVariables } from '@nexus/contracts';

import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';

/**
 * The playground.
 *
 * Sends exactly the turns written here to the configured chat model — no
 * retrieval, no conversation, nothing stored — so a prompt can be judged before
 * it becomes a saved prompt. "Save as prompt" hands the system prompt to the
 * library, where it becomes a `/` command.
 */
export function PlaygroundPage() {
  const toast = useToast();
  const utils = trpc.useUtils();
  const [systemPrompt, setSystemPrompt] = useState('');
  const [mode, setMode] = useState<'single' | 'compare'>('single');
  const [models, setModels] = useState('');
  const [comparison, setComparison] = useState<
    Array<{
      model: string;
      content: string | null;
      usage: { totalTokens: number } | null;
      error: string | null;
    }>
  >([]);
  const [temperature, setTemperature] = useState('');
  const [turns, setTurns] = useState<PlaygroundMessage[]>([
    { role: 'user', content: '' },
  ]);
  const [result, setResult] = useState<{
    content: string;
    model: string;
    usage: { totalTokens: number } | null;
  } | null>(null);
  const [promptName, setPromptName] = useState('');

  const run = trpc.playground.run.useMutation({
    onSuccess: (data) => setResult(data),
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const compare = trpc.playground.compare.useMutation({
    onSuccess: (data) => setComparison(data.results),
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const savePrompt = trpc.prompts.create.useMutation({
    onSuccess: () => {
      void utils.prompts.list.invalidate();
      setPromptName('');
      toast.push({ kind: 'success', message: 'Saved to the prompt library' });
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });

  const filled = turns.filter((turn) => turn.content.trim() !== '');
  const canRun = filled.length > 0 && !run.isPending;
  const variables = parsePromptVariables(systemPrompt);

  function updateTurn(index: number, content: string): void {
    setTurns((previous) =>
      previous.map((turn, position) =>
        position === index ? { ...turn, content } : turn,
      ),
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
        <header>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Playground
          </h1>
          <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-zinc-500">
            Raw completions against your configured model — no retrieval, no
            conversation, nothing stored. Tune an instruction here, then save it
            to the prompt library where it becomes a <code>/</code> command.
          </p>
        </header>

        <div
          role="radiogroup"
          aria-label="Playground mode"
          className="mt-4 inline-flex items-center gap-0.5 rounded-lg border border-line p-0.5"
        >
          {(
            [
              ['single', 'Single model'],
              ['compare', 'Compare models'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              onClick={() => setMode(value)}
              className={`rounded-md px-3 py-1 text-[11px] transition-colors ${
                mode === value
                  ? 'bg-surface-hover text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <section aria-label="Prompt" className="space-y-3">
            <label className="block">
              <span className="text-[11px] font-medium text-zinc-400">
                System prompt
              </span>
              <textarea
                value={systemPrompt}
                onChange={(event) => setSystemPrompt(event.target.value)}
                rows={5}
                aria-label="System prompt"
                placeholder="You are a patient tutor. Explain in plain words, then ask one question."
                className="mt-1 w-full resize-y rounded-lg border border-line bg-surface-hover px-3 py-2 text-[12px] leading-relaxed text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
              />
            </label>
            {variables.length > 0 && (
              <p className="text-[10px] text-zinc-500">
                Variables the prompt library will ask for:{' '}
                {variables.join(', ')}
              </p>
            )}

            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1">
                <span className="text-[11px] font-medium text-zinc-400">
                  Temperature
                </span>
                <input
                  value={temperature}
                  onChange={(event) => setTemperature(event.target.value)}
                  inputMode="decimal"
                  aria-label="Temperature"
                  placeholder="configured default"
                  className="mt-1 w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
                />
              </label>
              {mode === 'compare' && (
                <label className="w-full">
                  <span className="text-[11px] font-medium text-zinc-400">
                    Models to compare (comma separated, 2–4)
                  </span>
                  <input
                    value={models}
                    onChange={(event) => setModels(event.target.value)}
                    aria-label="Models to compare"
                    placeholder="gpt-4o-mini, kimi-k3"
                    className="mt-1 w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
                  />
                </label>
              )}
              <button
                type="button"
                onClick={() => {
                  const parsed = Number(temperature);
                  const parsedModels = models
                    .split(',')
                    .map((model) => model.trim())
                    .filter((model) => model !== '');
                  if (mode === 'compare') {
                    if (parsedModels.length < 2) {
                      toast.push({
                        kind: 'error',
                        message: 'Name at least two models to compare',
                      });
                      return;
                    }
                    compare.mutate({
                      models: parsedModels,
                      messages: filled,
                      ...(systemPrompt.trim() === ''
                        ? {}
                        : { systemPrompt: systemPrompt.trim() }),
                      ...(temperature.trim() !== '' && Number.isFinite(parsed)
                        ? { temperature: parsed }
                        : {}),
                    });
                    return;
                  }
                  run.mutate({
                    messages: filled,
                    ...(systemPrompt.trim() === ''
                      ? {}
                      : { systemPrompt: systemPrompt.trim() }),
                    ...(temperature.trim() !== '' && Number.isFinite(parsed)
                      ? { temperature: parsed }
                      : {}),
                  });
                }}
                disabled={!canRun || (mode === 'compare' && compare.isPending)}
                className="rounded-lg bg-nexus-600 px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
              >
                {run.isPending || compare.isPending
                  ? 'Running…'
                  : mode === 'compare'
                    ? 'Compare'
                    : 'Run'}
              </button>
            </div>

            <div>
              <p className="text-[11px] font-medium text-zinc-400">Turns</p>
              <ul className="mt-1 space-y-2">
                {turns.map((turn, index) => (
                  <li key={index} className="rounded-lg border border-line p-2">
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={turn.role}
                        onChange={(event) =>
                          setTurns((previous) =>
                            previous.map((item, position) =>
                              position === index
                                ? {
                                    ...item,
                                    role: event.target.value as
                                      'user' | 'assistant',
                                  }
                                : item,
                            ),
                          )
                        }
                        aria-label={`Turn ${index + 1} role`}
                        className="rounded border border-line bg-surface-hover px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-zinc-300"
                      >
                        <option value="user">user</option>
                        <option value="assistant">assistant</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setTurns((previous) =>
                            previous.filter(
                              (_, position) => position !== index,
                            ),
                          )
                        }
                        aria-label={`Remove turn ${index + 1}`}
                        disabled={turns.length === 1}
                        className="text-[10px] text-zinc-500 hover:text-red-300 disabled:opacity-30"
                      >
                        Remove
                      </button>
                    </div>
                    <textarea
                      value={turn.content}
                      onChange={(event) =>
                        updateTurn(index, event.target.value)
                      }
                      rows={3}
                      aria-label={`Turn ${index + 1}`}
                      placeholder={index === 0 ? 'Ask something…' : ''}
                      className="mt-1 w-full resize-y rounded border border-line bg-surface-hover px-2 py-1.5 text-[12px] leading-relaxed text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
                    />
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() =>
                  setTurns((previous) => [
                    ...previous,
                    { role: 'assistant', content: '' },
                  ])
                }
                className="mt-1.5 rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
              >
                + Add turn
              </button>
            </div>
          </section>

          <section aria-label="Result" className="space-y-3">
            {mode === 'compare' && (
              <div className="space-y-3">
                {comparison.map((entry) => (
                  <div
                    key={entry.model}
                    className="rounded-xl border border-line bg-surface p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-mono text-[11px] text-zinc-300">
                        {entry.model}
                      </p>
                      <span className="shrink-0 text-[10px] text-zinc-500">
                        {entry.usage ? `${entry.usage.totalTokens} tokens` : ''}
                      </span>
                    </div>
                    <div className="mt-1.5 whitespace-pre-wrap text-[12px] leading-relaxed text-zinc-200">
                      {entry.error ? (
                        <span className="text-amber-300">{entry.error}</span>
                      ) : (
                        entry.content
                      )}
                    </div>
                  </div>
                ))}
                {comparison.length === 0 && (
                  <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-[11px] text-zinc-500">
                    Name two to four models, then Compare. Answers appear side
                    by side; nothing is ranked for you.
                  </p>
                )}
              </div>
            )}
            {mode === 'single' && (
              <div className="rounded-xl border border-line bg-surface p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-zinc-400">
                    Completion
                  </p>
                  {result && (
                    <span className="text-[10px] text-zinc-500">
                      {result.model}
                      {result.usage
                        ? ` · ${result.usage.totalTokens} tokens`
                        : ''}
                    </span>
                  )}
                </div>
                <div
                  aria-live="polite"
                  className="mt-2 min-h-32 whitespace-pre-wrap text-[12px] leading-relaxed text-zinc-200"
                >
                  {result?.content ?? (
                    <span className="text-zinc-600">
                      Nothing yet — write a turn and press Run.
                    </span>
                  )}
                </div>
              </div>
            )}

            {systemPrompt.trim() !== '' && (
              <div className="rounded-xl border border-line p-3">
                <p className="text-[11px] font-medium text-zinc-400">
                  Save this instruction
                </p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <input
                    value={promptName}
                    onChange={(event) => setPromptName(event.target.value)}
                    aria-label="Prompt name"
                    placeholder="Name it (becomes /name)"
                    className="min-w-0 flex-1 rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      savePrompt.mutate({
                        name: promptName.trim(),
                        body: systemPrompt.trim(),
                      })
                    }
                    disabled={promptName.trim() === '' || savePrompt.isPending}
                    className="shrink-0 rounded-lg border border-line px-2.5 py-1.5 text-[11px] text-zinc-300 hover:bg-surface-hover disabled:opacity-40"
                  >
                    {savePrompt.isPending ? 'Saving…' : 'Save as prompt'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
