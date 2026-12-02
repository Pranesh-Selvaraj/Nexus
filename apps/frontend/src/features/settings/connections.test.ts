import { describe, expect, it } from 'vitest';

import type { ConnectionView, RoleProbe } from '@nexus/contracts';

import {
  connectionState,
  endpointLabel,
  modelLabel,
  orderRoles,
  sectionForRole,
} from './connections';

function connection(
  role: ConnectionView['role'],
  extra: Partial<ConnectionView> = {},
): ConnectionView {
  return {
    role,
    label: role,
    purpose: 'purpose',
    baseUrl: 'https://api.example.com/v1',
    model: 'some-model',
    keyConfigured: true,
    baseUrlInherited: false,
    apiKeyInherited: false,
    ready: true,
    modelRequired: role !== 'chat',
    ...extra,
  };
}

function probe(role: ConnectionView['role'], extra: Partial<RoleProbe> = {}) {
  return {
    role,
    ok: true,
    baseUrl: 'https://api.example.com/v1',
    model: 'some-model',
    steps: [{ id: 'endpoint' as const, label: 'ok', ok: true }],
    ...extra,
  } satisfies RoleProbe;
}

describe('connectionState', () => {
  it('reports a verified probe before static configuration', () => {
    expect(connectionState(connection('chat'), probe('chat'))).toMatchObject({
      tone: 'ready',
      label: 'Verified just now',
    });
  });

  it('says a remote endpoint with no key needs one', () => {
    const state = connectionState(
      connection('chat', { keyConfigured: false, ready: false }),
    );
    expect(state.tone).toBe('attention');
    expect(state.label).toBe('Needs a key');
  });

  it('accepts a local endpoint without a key', () => {
    const state = connectionState(
      connection('embeddings', {
        keyConfigured: false,
        ready: true,
        baseUrl: 'http://localhost:11434/v1',
      }),
    );
    expect(state).toMatchObject({ tone: 'ready', label: 'Local endpoint' });
  });

  it('translates probe failures into the thing to fix', () => {
    const failed = probe('embeddings', {
      ok: false,
      steps: [
        {
          id: 'embedding',
          label: 'Embedding model returns vectors',
          ok: false,
          failure: 'endpoint',
          detail: '404 status code (no body)',
        },
      ],
    });
    const state = connectionState(connection('embeddings'), failed);
    expect(state.tone).toBe('attention');
    expect(state.label).toBe('Endpoint rejected the request');
    expect(state.hint).toContain('404');
  });

  it('names the plan case rather than blaming the key', () => {
    const state = connectionState(
      connection('chat'),
      probe('chat', {
        ok: false,
        steps: [{ id: 'model', label: 'model', ok: false, failure: 'plan' }],
      }),
    );
    expect(state.label).toBe('Key or plan refused');
  });
});

describe('labels', () => {
  it('shows the OpenAI default instead of an empty endpoint', () => {
    expect(endpointLabel(connection('chat', { baseUrl: '' }))).toBe(
      'api.openai.com (default)',
    );
    expect(
      endpointLabel(connection('chat', { baseUrl: 'https://x.dev/v1/' })),
    ).toBe('https://x.dev/v1');
  });

  it('spells out model inheritance', () => {
    expect(modelLabel(connection('vision', { model: '' }))).toBe(
      'reuse chat model',
    );
    expect(modelLabel(connection('chat', { model: '' }))).toBe('not set');
    expect(modelLabel(connection('chat'))).toBe('some-model');
  });
});

describe('routing', () => {
  it('orders roles the way the panel lists them', () => {
    const ordered = orderRoles([
      connection('tts'),
      connection('embeddings'),
      connection('chat'),
      connection('vision'),
      connection('stt'),
    ]);
    expect(ordered.map((view) => view.role)).toEqual([
      'chat',
      'embeddings',
      'vision',
      'stt',
      'tts',
    ]);
  });

  it('sends each role to the section that owns its fields', () => {
    expect(sectionForRole('chat')).toBe('models');
    expect(sectionForRole('embeddings')).toBe('models');
    expect(sectionForRole('vision')).toBe('vision');
    expect(sectionForRole('stt')).toBe('voice');
    expect(sectionForRole('tts')).toBe('voice');
  });
});
