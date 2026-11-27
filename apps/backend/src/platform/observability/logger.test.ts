import { describe, expect, it } from 'vitest';

import { redactTokenisedUrl } from './logger.js';

/**
 * Share and invitation URLs are bearer capabilities; the access log must not
 * become a list of live credentials (ADR 0007, SECURITY.md).
 */
describe('redactTokenisedUrl', () => {
  it('masks the token segment of share and invitation links', () => {
    expect(redactTokenisedUrl('/api/share/nxs_abc123')).toBe(
      '/api/share/[redacted]',
    );
    expect(redactTokenisedUrl('/api/invites/nxi_abc123?x=1')).toBe(
      '/api/invites/[redacted]?x=1',
    );
  });

  it('leaves ordinary paths untouched', () => {
    expect(redactTokenisedUrl('/trpc/members.invite')).toBe(
      '/trpc/members.invite',
    );
    expect(redactTokenisedUrl('/api/invites/accept')).toBe(
      '/api/invites/accept',
    );
    expect(redactTokenisedUrl('/healthz')).toBe('/healthz');
  });

  it('masks every token in the path, not just the first', () => {
    expect(redactTokenisedUrl('/api/share/nxs_a/extra/api/share/nxs_b')).toBe(
      '/api/share/[redacted]/extra/api/share/[redacted]',
    );
  });
});
