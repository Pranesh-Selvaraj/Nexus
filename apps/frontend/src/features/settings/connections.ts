import type { ConnectionView, RoleProbe } from '@nexus/contracts';

import type { SectionId } from './sections';

/**
 * How a connection reads in the settings panel.
 *
 * The server resolves inheritance and reports the facts; this module turns
 * them into one line a person can act on. Keeping it pure means the wording
 * and the precedence (a failed probe beats "configured") are testable without
 * a browser.
 */

export type ConnectionTone = 'ready' | 'attention' | 'inactive';

export interface ConnectionState {
  tone: ConnectionTone;
  label: string;
  /** One sentence explaining the next step, when there is one. */
  hint?: string;
}

/** Settings section a role's detailed controls live in. */
export function sectionForRole(role: ConnectionView['role']): SectionId {
  switch (role) {
    case 'chat':
    case 'embeddings':
      return 'models';
    case 'vision':
      return 'vision';
    case 'stt':
    case 'tts':
      return 'voice';
  }
}

const FAILURE_COPY: Record<
  NonNullable<RoleProbe['steps'][number]['failure']>,
  { label: string; hint: string }
> = {
  auth: {
    label: 'Key rejected',
    hint: 'Re-enter the API key for this endpoint. A key saved from this panel also needs SETTINGS_SECRET in .env.',
  },
  plan: {
    label: 'Key or plan refused',
    hint: 'Plan-scoped keys — for example a Go key on a pay-as-you-go endpoint — only work on their own endpoint.',
  },
  model: {
    label: 'Model not served',
    hint: 'Use Fetch models to pick a model this endpoint serves.',
  },
  endpoint: {
    label: 'Endpoint rejected the request',
    hint: 'Check the base URL: it is the API root, and some providers serve embeddings from a different origin.',
  },
  unreachable: {
    label: 'Unreachable',
    hint: 'The endpoint did not answer. Check the URL, the network and the provider status.',
  },
  unknown: {
    label: 'Check failed',
    hint: 'Open the details below for the provider’s own message.',
  },
};

/** One status line for a role, preferring a fresh probe over static config. */
export function connectionState(
  connection: ConnectionView,
  probe?: RoleProbe | null,
): ConnectionState {
  if (probe) {
    if (probe.ok) {
      // The endpoint is already on the row, and the steps say what answered.
      return { tone: 'ready', label: 'Verified just now' };
    }
    const failed = probe.steps.find((step) => !step.ok);
    const copy = failed?.failure ? FAILURE_COPY[failed.failure] : null;
    return {
      tone: 'attention',
      label: copy?.label ?? 'Check failed',
      hint: failed?.detail ?? copy?.hint,
    };
  }

  if (!connection.ready) {
    return {
      tone: 'attention',
      label: 'Needs a key',
      hint: 'A remote endpoint cannot answer without an API key. Paste the key for this endpoint and save.',
    };
  }

  if (connection.keyConfigured) {
    return {
      tone: 'ready',
      label: connection.apiKeyInherited ? 'Ready — key inherited' : 'Ready',
      hint: connection.baseUrlInherited ? 'Uses the chat endpoint.' : undefined,
    };
  }

  return {
    tone: 'ready',
    label: 'Local endpoint',
    hint: 'No key needed for a server on this machine or network.',
  };
}

/** The endpoint as it should be shown (empty means OpenAI's default). */
export function endpointLabel(connection: ConnectionView): string {
  if (!connection.baseUrl) return 'api.openai.com (default)';
  return connection.baseUrl.replace(/\/+$/, '');
}

/** Model label, with the "inherited" case spelled out. */
export function modelLabel(connection: ConnectionView): string {
  const model = connection.model.trim();
  if (model) return model;
  if (connection.role === 'chat') return 'not set';
  return 'reuse chat model';
}

/**
 * Probing a connection spends the instance's provider credentials, so it is an
 * owner action. A reader still sees the resolved connection (it contains no key
 * material) but not the buttons that would spend someone else's quota.
 */
export function canProbeConnections(canEditInstance: boolean): boolean {
  return canEditInstance;
}

/** Roles ordered the way the panel lists them. */
export function orderRoles(roles: readonly ConnectionView[]): ConnectionView[] {
  const order: ConnectionView['role'][] = [
    'chat',
    'embeddings',
    'vision',
    'stt',
    'tts',
  ];
  return [...roles].sort(
    (a, b) => order.indexOf(a.role) - order.indexOf(b.role),
  );
}
