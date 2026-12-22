import { useState } from 'react';

import type { RoleProbe } from '@nexus/contracts';

import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';
import { CHAT_PRESETS } from '../settings/presets';

/**
 * First-run provider setup.
 *
 * The connection panel answers "is this connected?"; this answers "what do I do
 * about it?" for an instance that has never been configured. Three steps, one
 * decision each: choose a provider, paste its key (local servers need none) and
 * pick a model, then save and see the probe's own steps. The draft can be probed
 * before saving, so a wrong URL fails while the field is still on screen.
 */

type Step = 1 | 2 | 3;

interface Choice {
  id: string;
  label: string;
  baseUrl: string;
  embeddingBaseUrl?: string;
  embeddingModel?: string;
  needsKey: boolean;
  note?: string;
}

const LOCAL: Choice = {
  id: 'local',
  label: 'Local server (Ollama, LM Studio)',
  baseUrl: 'http://localhost:11434/v1',
  needsKey: false,
  note: 'No key needed. Chat and embeddings can share this endpoint.',
};

const CUSTOM: Choice = {
  id: 'custom',
  label: 'Another OpenAI-compatible endpoint',
  baseUrl: '',
  needsKey: true,
};

function choices(): Choice[] {
  const presets = CHAT_PRESETS.filter((preset) => preset.id !== 'openai').map(
    (preset) => ({
      id: preset.id,
      label: preset.label,
      baseUrl: preset.baseUrl,
      embeddingBaseUrl: preset.embeddingBaseUrl,
      embeddingModel: preset.embeddingModel,
      // A remote endpoint needs a key; the loopback presets do not.
      needsKey: !/^http:\/\/(localhost|127\.0\.0\.1)/.test(preset.baseUrl),
      note: preset.note,
    }),
  );
  return [
    {
      id: 'openai',
      label: 'OpenAI',
      baseUrl: '',
      embeddingModel: 'text-embedding-3-small',
      needsKey: true,
      note: 'Uses api.openai.com. The same key covers chat and embeddings.',
    },
    ...presets,
    LOCAL,
    CUSTOM,
  ];
}

export function ProviderSetup({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const utils = trpc.useUtils();
  const [step, setStep] = useState<Step>(1);
  const [choiceId, setChoiceId] = useState<string | null>(null);
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [embeddingBaseUrl, setEmbeddingBaseUrl] = useState('');
  const [embeddingModel, setEmbeddingModel] = useState('');
  const [probes, setProbes] = useState<RoleProbe[]>([]);

  const listModels = trpc.settings.listModels.useMutation();
  const updateMany = trpc.settings.updateMany.useMutation();
  const testRole = trpc.settings.testRole.useMutation();

  const options = choices();
  const choice = options.find((option) => option.id === choiceId) ?? null;

  function pick(option: Choice) {
    setChoiceId(option.id);
    setBaseUrl(option.baseUrl);
    setEmbeddingBaseUrl(option.embeddingBaseUrl ?? '');
    setEmbeddingModel(option.embeddingModel ?? '');
    setApiKey('');
    setModel('');
    setProbes([]);
    setStep(2);
  }

  async function fetchModels(): Promise<void> {
    const result = await listModels.mutateAsync({
      ...(baseUrl.trim() !== '' ? { baseUrl: baseUrl.trim() } : {}),
      ...(apiKey.trim() !== '' ? { apiKey: apiKey.trim() } : {}),
    });
    if (result.error) {
      toast.push({ kind: 'error', message: result.error });
      return;
    }
    if (result.models.length === 0) {
      toast.push({ kind: 'error', message: 'That endpoint listed no models.' });
      return;
    }
    setModel((current) =>
      current === '' ? (result.models[0] ?? '') : current,
    );
    toast.push({
      kind: 'success',
      message: `${result.models.length} models available — pick one below.`,
    });
  }

  async function saveAndTest(): Promise<void> {
    const values: Record<string, string> = {
      'openai.baseUrl': baseUrl.trim(),
      'openai.model': model.trim(),
    };
    if (apiKey.trim() !== '') values['openai.apiKey'] = apiKey.trim();
    if (embeddingBaseUrl.trim() !== '') {
      values['openai.embeddingBaseUrl'] = embeddingBaseUrl.trim();
    }
    if (embeddingModel.trim() !== '') {
      values['openai.embeddingModel'] = embeddingModel.trim();
    }
    try {
      await updateMany.mutateAsync({ values });
    } catch (error) {
      toast.push({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Could not save',
      });
      return;
    }
    void utils.settings.list.invalidate();
    void utils.settings.connections.invalidate();

    const results: RoleProbe[] = [];
    for (const role of ['chat', 'embeddings'] as const) {
      try {
        results.push(await testRole.mutateAsync({ role }));
      } catch {
        // A failed probe is reported by the step list below; the save stands.
      }
    }
    setProbes(results);
    setStep(3);
  }

  const chatProbe = probes.find((probe) => probe.role === 'chat');
  const embeddingProbe = probes.find((probe) => probe.role === 'embeddings');
  const ready = Boolean(chatProbe?.ok && embeddingProbe?.ok);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-4 py-10">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/60"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Set up a provider"
        className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-popover shadow-float"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-3">
          <div>
            <h2 className="text-[14px] font-semibold text-zinc-100">
              Set up a provider
            </h2>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Step {step} of 3 ·{' '}
              {step === 1
                ? 'choose where answers come from'
                : step === 2
                  ? 'connect and pick a model'
                  : 'verify the connection'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup"
            className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
          >
            Close
          </button>
        </header>

        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">
          {step === 1 && (
            <ul className="space-y-2">
              {options.map((option) => (
                <li key={option.id}>
                  <button
                    type="button"
                    onClick={() => pick(option)}
                    className="w-full rounded-xl border border-line px-3 py-2.5 text-start transition-colors hover:border-nexus-600/60 hover:bg-surface-hover"
                  >
                    <span className="text-[13px] font-medium text-zinc-200">
                      {option.label}
                    </span>
                    {option.note && (
                      <span className="mt-0.5 block text-[11px] leading-relaxed text-zinc-500">
                        {option.note}
                      </span>
                    )}
                    {option.embeddingBaseUrl && (
                      <span className="mt-0.5 block text-[10px] text-zinc-600">
                        Embeddings use {option.embeddingBaseUrl}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {step === 2 && choice && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void saveAndTest();
              }}
              className="space-y-3"
            >
              <div>
                <label
                  htmlFor="setup-base-url"
                  className="text-[11px] text-zinc-400"
                >
                  API base URL
                </label>
                <input
                  id="setup-base-url"
                  value={baseUrl}
                  onChange={(event) => setBaseUrl(event.target.value)}
                  placeholder="https://api.openai.com/v1"
                  className="mt-0.5 w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
                />
                <p className="mt-1 text-[10px] text-zinc-500">
                  The API root, not a full endpoint — Nexus appends the paths.
                </p>
              </div>

              {choice.needsKey && (
                <div>
                  <label
                    htmlFor="setup-api-key"
                    className="text-[11px] text-zinc-400"
                  >
                    API key
                  </label>
                  <input
                    id="setup-api-key"
                    type="password"
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value)}
                    placeholder="sk-…"
                    className="mt-0.5 w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
                  />
                  <p className="mt-1 text-[10px] text-zinc-500">
                    Stored encrypted; never shown again. Needs{' '}
                    <code>SETTINGS_SECRET</code> in <code>.env</code>.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="setup-model"
                    className="text-[11px] text-zinc-400"
                  >
                    Chat model
                  </label>
                  <input
                    id="setup-model"
                    value={model}
                    onChange={(event) => setModel(event.target.value)}
                    placeholder="gpt-4o-mini"
                    className="mt-0.5 w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void fetchModels()}
                  disabled={listModels.isPending}
                  className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] text-zinc-300 hover:bg-surface-hover disabled:opacity-40"
                >
                  {listModels.isPending ? 'Fetching…' : 'Fetch models'}
                </button>
              </div>

              <details className="rounded-lg border border-line px-3 py-2">
                <summary className="cursor-pointer text-[11px] text-zinc-400">
                  Embeddings (needed to index sources)
                </summary>
                <div className="mt-2 space-y-2">
                  <input
                    value={embeddingBaseUrl}
                    onChange={(event) =>
                      setEmbeddingBaseUrl(event.target.value)
                    }
                    aria-label="Embedding base URL"
                    placeholder="Embedding base URL (empty reuses chat)"
                    className="w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
                  />
                  <input
                    value={embeddingModel}
                    onChange={(event) => setEmbeddingModel(event.target.value)}
                    aria-label="Embedding model"
                    placeholder="text-embedding-3-small"
                    className="w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
                  />
                </div>
              </details>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={updateMany.isPending || testRole.isPending}
                  className="rounded-lg bg-nexus-600 px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
                >
                  {updateMany.isPending || testRole.isPending
                    ? 'Testing…'
                    : 'Save and test'}
                </button>
              </div>
            </form>
          )}

          {step === 3 && (
            <div className="space-y-3">
              {probes.map((probe) => (
                <div
                  key={probe.role}
                  className="rounded-xl border border-line px-3 py-2"
                >
                  <p className="text-[12px] font-medium text-zinc-200">
                    {probe.role === 'chat' ? 'Chat' : 'Embeddings'}{' '}
                    <span
                      className={
                        probe.ok ? 'text-emerald-300' : 'text-amber-300'
                      }
                    >
                      {probe.ok ? 'verified' : 'needs attention'}
                    </span>
                  </p>
                  <ul className="mt-1 space-y-1">
                    {probe.steps.map((stepResult) => (
                      <li
                        key={stepResult.id}
                        className="flex items-start gap-1.5 text-[11px] leading-relaxed"
                      >
                        <span
                          aria-hidden
                          className={
                            stepResult.ok
                              ? 'text-emerald-400'
                              : 'text-amber-400'
                          }
                        >
                          {stepResult.ok ? '✓' : '!'}
                        </span>
                        <span className="text-zinc-400">
                          {stepResult.label}
                          {stepResult.detail && (
                            <span className="block text-[10px] text-zinc-500">
                              {stepResult.detail}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {probes.length === 0 && (
                <p className="text-[11px] text-zinc-500">
                  Saved. Open the connections panel to probe it again.
                </p>
              )}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
                >
                  Change
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!ready) {
                      toast.push({
                        kind: 'info',
                        message:
                          'You can close this and fix the failing step in Settings.',
                      });
                    }
                    onClose();
                  }}
                  className="rounded-lg bg-nexus-600 px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-nexus-500"
                >
                  {ready ? 'Done' : 'Close'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
