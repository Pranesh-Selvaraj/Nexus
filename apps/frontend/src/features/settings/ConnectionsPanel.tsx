import { useMemo, useState } from 'react';

import type { ProviderRole, RoleProbe } from '@nexus/contracts';

import type { SectionId } from './sections';

import { trpc } from '../../platform/trpc';
import { ProviderSetup } from '../onboarding/ProviderSetup';
import {
  connectionState,
  endpointLabel,
  modelLabel,
  orderRoles,
  sectionForRole,
  type ConnectionTone,
} from './connections';

const TONE_DOT: Record<ConnectionTone, string> = {
  ready: 'bg-emerald-400',
  attention: 'bg-amber-400',
  inactive: 'bg-zinc-600',
};

const TONE_TEXT: Record<ConnectionTone, string> = {
  ready: 'text-emerald-300',
  attention: 'text-amber-300',
  inactive: 'text-zinc-400',
};

/**
 * One place that answers "is Nexus actually connected?".
 *
 * Five roles, not one provider: chat answers, embeddings index, vision reads
 * images, dictation and read-aloud handle speech. Each row states the endpoint
 * it resolved, whether the key is its own or inherited from chat, and can be
 * probed on its own — so a failure names the capability instead of collapsing
 * into "connection error".
 */
export function ConnectionsPanel({
  onManage,
  canProbe = true,
}: {
  /** Jump to the section with the editable fields for a role. */
  onManage: (section: SectionId) => void;
  /** Only the instance owner may spend provider credentials on a probe. */
  canProbe?: boolean;
}) {
  const connections = trpc.settings.connections.useQuery(undefined);
  const testRole = trpc.settings.testRole.useMutation();
  const testAll = trpc.settings.testOpenAI.useMutation();
  const [probes, setProbes] = useState<
    Partial<Record<ProviderRole, RoleProbe>>
  >({});
  const [testing, setTesting] = useState<ProviderRole | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);

  const roles = useMemo(
    () => orderRoles(connections.data?.roles ?? []),
    [connections.data],
  );
  const secretsAvailable = connections.data?.secretsAvailable ?? true;
  const readyCount = roles.filter(
    (role) => connectionState(role, probes[role.role]).tone === 'ready',
  ).length;

  function runProbe(role: ProviderRole) {
    setTesting(role);
    testRole.mutate(
      { role },
      {
        onSuccess: (result) => {
          setProbes((previous) => ({ ...previous, [role]: result }));
        },
        onSettled: () => setTesting(null),
      },
    );
  }

  function runAll() {
    testAll.mutate(undefined, {
      onSuccess: () => {
        // A combined result does not carry per-role steps; probe each role so
        // every row can show why it passed or failed.
        for (const role of roles) runProbe(role.role);
      },
    });
  }

  if (connections.isLoading) {
    return (
      <div className="px-5 py-6 text-xs text-zinc-500">
        Checking connections…
      </div>
    );
  }

  if (connections.isError) {
    return (
      <div className="px-5 py-4 text-xs leading-relaxed text-amber-300">
        Connections could not be read. Settings are unchanged — reload to try
        again.
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <p className="text-[11px] text-zinc-500">
          {readyCount}/{roles.length} connections ready
          {!secretsAvailable && ' · API keys cannot be saved yet'}
        </p>
        <span className="flex flex-wrap items-center gap-1.5">
          {canProbe && (
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="min-h-8 rounded-lg bg-nexus-600 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-nexus-500"
            >
              Set up a provider
            </button>
          )}
          {canProbe ? (
            <button
              type="button"
              onClick={runAll}
              disabled={testAll.isPending || testing !== null}
              className="min-h-8 rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-300 transition-colors hover:bg-surface-hover disabled:opacity-40"
            >
              {testAll.isPending ? 'Testing…' : 'Test all'}
            </button>
          ) : (
            <span className="text-[11px] text-zinc-500">
              Only the instance owner can probe connections
            </span>
          )}
        </span>
      </div>

      {setupOpen && <ProviderSetup onClose={() => setSetupOpen(false)} />}

      {!secretsAvailable && (
        <p className="border-b border-amber-900/40 bg-amber-950/20 px-5 py-2 text-[11px] leading-relaxed text-amber-300">
          <code>SETTINGS_SECRET</code> is missing from <code>.env</code>, so
          keys typed here cannot be stored. Keys provided as environment
          variables still work.
        </p>
      )}

      <ul className="divide-y divide-line">
        {roles.map((role) => {
          const probe = probes[role.role];
          const state = connectionState(role, probe);
          const isTesting = testing === role.role;
          return (
            <li key={role.role} className="px-5 py-3">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[12px] font-medium text-zinc-200">
                    <span
                      aria-hidden
                      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${TONE_DOT[state.tone]}`}
                    />
                    {role.label}
                    <span
                      className={`text-[10px] font-normal ${TONE_TEXT[state.tone]}`}
                    >
                      {state.label}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {role.purpose}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-400">
                    <span className="truncate font-mono text-[10px]">
                      {endpointLabel(role)}
                    </span>
                    {role.baseUrlInherited && (
                      <span className="rounded border border-line px-1 text-[9px] uppercase tracking-wide text-zinc-500">
                        from chat
                      </span>
                    )}
                    <span className="text-zinc-600">·</span>
                    <span className="truncate text-[10px] text-zinc-500">
                      {modelLabel(role)}
                    </span>
                  </p>
                  {state.hint && (
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                      {state.hint}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {canProbe && (
                    <button
                      type="button"
                      onClick={() => runProbe(role.role)}
                      disabled={isTesting}
                      aria-label={`Test ${role.label}`}
                      className="min-h-8 rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-300 transition-colors hover:bg-surface-hover disabled:opacity-40"
                    >
                      {isTesting ? 'Testing…' : 'Test'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onManage(sectionForRole(role.role))}
                    aria-label={`Manage ${role.label} connection`}
                    className="min-h-8 rounded-lg border border-line px-2.5 py-1 text-[11px] text-nexus-300 transition-colors hover:bg-surface-hover"
                  >
                    Manage
                  </button>
                </div>
              </div>

              {probe && (
                <ul className="mt-2 space-y-1" aria-live="polite">
                  {probe.steps.map((step) => (
                    <li
                      key={step.id}
                      className="flex items-start gap-1.5 text-[11px] leading-relaxed"
                    >
                      <span
                        aria-hidden
                        className={
                          step.ok ? 'text-emerald-400' : 'text-amber-400'
                        }
                      >
                        {step.ok ? '✓' : '!'}
                      </span>
                      <span className="min-w-0 text-zinc-400">
                        {step.label}
                        {step.detail && (
                          <span className="block text-[10px] text-zinc-500">
                            {step.detail}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
