import { describe, expect, it } from 'vitest';

import { parsePath, pathFor, portalPageFor } from './routes';

/**
 * The URL is the navigation model (ADR 0009): these tests pin the shape both
 * directions so a link that is written can always be parsed back.
 */
describe('parsePath', () => {
  it('maps the portal screens', () => {
    expect(parsePath('/')).toEqual({ name: 'home' });
    expect(parsePath('/topics')).toEqual({ name: 'topics' });
    expect(parsePath('/notes')).toEqual({ name: 'notes' });
    expect(parsePath('/calendar')).toEqual({ name: 'calendar' });
    expect(parsePath('/playground')).toEqual({ name: 'playground' });
    expect(parsePath('/settings')).toEqual({ name: 'settings' });
  });

  it('maps a topic and each mode', () => {
    expect(parsePath('/topics/abc')).toEqual({
      name: 'topic',
      id: 'abc',
      tab: 'learn',
    });
    expect(parsePath('/topics/abc/practice')).toEqual({
      name: 'topic',
      id: 'abc',
      tab: 'practice',
    });
    expect(parsePath('/topics/abc/voice')).toMatchObject({ tab: 'voice' });
    expect(parsePath('/topics/abc/language')).toMatchObject({
      tab: 'language',
    });
  });

  it('carries the practice sub-view', () => {
    expect(parsePath('/topics/abc/practice/review')).toEqual({
      name: 'topic',
      id: 'abc',
      tab: 'practice',
      studyTab: 'review',
    });
    expect(parsePath('/topics/abc/practice/notes')).toMatchObject({
      studyTab: 'notes',
    });
    // A sub-view only means something inside practice.
    expect(parsePath('/topics/abc/learn/review')).toMatchObject({
      tab: 'learn',
    });
    expect(parsePath('/topics/abc/practice/unknown')).toEqual({
      name: 'topic',
      id: 'abc',
      tab: 'practice',
    });
  });

  it('maps conversations, share links and invitations', () => {
    expect(parsePath('/conversations/conv-1')).toEqual({
      name: 'conversation',
      id: 'conv-1',
    });
    expect(parsePath('/share/nxs_abc')).toEqual({
      name: 'share',
      token: 'nxs_abc',
    });
    expect(parsePath('/invite/nxi_abc')).toEqual({
      name: 'invite',
      token: 'nxi_abc',
    });
  });

  it('tolerates a trailing slash and an unknown mode', () => {
    expect(parsePath('/topics/abc/')).toEqual({
      name: 'topic',
      id: 'abc',
      tab: 'learn',
    });
    expect(parsePath('/topics/abc/nonsense')).toEqual({
      name: 'topic',
      id: 'abc',
      tab: 'learn',
    });
  });

  it('reports an unknown path instead of guessing', () => {
    expect(parsePath('/nope/deeper')).toEqual({
      name: 'notFound',
      path: '/nope/deeper',
    });
    expect(parsePath('/conversations')).toMatchObject({ name: 'notFound' });
    expect(parsePath('/share')).toMatchObject({ name: 'notFound' });
  });
});

describe('pathFor', () => {
  const routes = [
    { name: 'home' },
    { name: 'topics' },
    { name: 'topic', id: 'abc', tab: 'learn' },
    { name: 'topic', id: 'abc', tab: 'practice' },
    { name: 'topic', id: 'abc', tab: 'practice', studyTab: 'review' },
    { name: 'topic', id: 'abc', tab: 'voice' },
    { name: 'conversation', id: 'conv-1' },
    { name: 'notes' },
    { name: 'calendar' },
    { name: 'playground' },
    { name: 'settings' },
    { name: 'share', token: 'nxs_abc' },
    { name: 'invite', token: 'nxi_abc' },
  ] as const;

  it('round-trips every route the shell can produce', () => {
    for (const route of routes) {
      expect(parsePath(pathFor(route as never))).toEqual(route);
    }
  });
});

describe('portalPageFor', () => {
  it('highlights the sidebar entry for the current route', () => {
    expect(portalPageFor({ name: 'topics' })).toBe('topics');
    expect(portalPageFor({ name: 'topic', id: 'a', tab: 'learn' })).toBe(
      'topic',
    );
    expect(portalPageFor({ name: 'conversation', id: 'c' })).toBe('topic');
    expect(portalPageFor({ name: 'notes' })).toBe('notes');
    expect(portalPageFor({ name: 'playground' })).toBe('playground');
    expect(portalPageFor({ name: 'calendar' })).toBe('calendar');
    expect(portalPageFor({ name: 'settings' })).toBe('settings');
    expect(portalPageFor({ name: 'home' })).toBe('home');
  });
});
