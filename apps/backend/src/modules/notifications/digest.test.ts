import { describe, expect, it } from 'vitest';

import { composeDigest, DIGEST_INTERVALS_MS, isDigestDue } from './digest.js';

describe('isDigestDue', () => {
  const now = new Date('2026-05-01T12:00:00Z');

  it('is never due when the preference is off', () => {
    expect(
      isDigestDue({
        preference: 'off',
        lastSentAt: null,
        now,
      }),
    ).toBe(false);
  });

  it('is due when it was never sent', () => {
    expect(isDigestDue({ preference: 'weekly', lastSentAt: null, now })).toBe(
      true,
    );
  });

  it('waits a full day for a daily digest', () => {
    const yesterday = new Date(
      now.getTime() - DIGEST_INTERVALS_MS.daily + 1000,
    );
    expect(
      isDigestDue({ preference: 'daily', lastSentAt: yesterday, now }),
    ).toBe(false);
    const dayAgo = new Date(now.getTime() - DIGEST_INTERVALS_MS.daily);
    expect(isDigestDue({ preference: 'daily', lastSentAt: dayAgo, now })).toBe(
      true,
    );
  });

  it('does not send a weekly digest daily', () => {
    const yesterday = new Date(now.getTime() - DIGEST_INTERVALS_MS.daily);
    expect(
      isDigestDue({ preference: 'weekly', lastSentAt: yesterday, now }),
    ).toBe(false);
  });
});

describe('composeDigest', () => {
  it('lists the items with their links and says where to change the setting', () => {
    const message = composeDigest({
      name: 'Ada',
      items: [
        {
          title: 'New comment on Week 3',
          body: 'Looks good.',
          href: '/topics/1',
        },
      ],
      unread: 1,
      baseUrl: 'https://nexus.example',
    });
    expect(message.subject).toBe('1 unread notification in Nexus');
    expect(message.text).toContain('Hello Ada,');
    expect(message.text).toContain('https://nexus.example/topics/1');
    expect(message.text).toContain('Settings → Notifications');
    // No "and N more" when everything fit.
    expect(message.text).not.toContain('more.');
  });

  it('counts what it could not include', () => {
    const message = composeDigest({
      name: null,
      items: Array.from({ length: 3 }, (_unused, index) => ({
        title: `Item ${index + 1}`,
        body: null,
        href: null,
      })),
      unread: 9,
      baseUrl: 'https://nexus.example',
    });
    expect(message.subject).toBe('3 unread notifications in Nexus');
    expect(message.text).toContain('…and 6 more.');
    expect(message.text).toContain('Hello,');
  });

  it('tolerates a link without a leading slash', () => {
    const message = composeDigest({
      name: null,
      items: [{ title: 'Thing', body: null, href: 'topics/2' }],
      unread: 1,
      baseUrl: 'https://nexus.example',
    });
    expect(message.text).toContain('https://nexus.example/topics/2');
  });
});
