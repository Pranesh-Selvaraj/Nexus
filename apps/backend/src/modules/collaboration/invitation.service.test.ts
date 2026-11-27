import { describe, expect, it } from 'vitest';

import {
  INVITE_TOKEN_PATTERN,
  invitationStatus,
} from './invitation.service.js';

/**
 * The invitation lifecycle is decided by three nullable timestamps, and every
 * branch is reachable in production (expired link opened late, revoked link
 * shared in a chat, a replay of an accepted link). These tests pin the order of
 * precedence so the preview and the accept endpoint cannot disagree.
 */
const baseRow = {
  id: '00000000-0000-0000-0000-000000000001',
  workspaceId: '00000000-0000-0000-0000-000000000002',
  email: 'invitee@example.com',
  role: 'reader' as const,
  tokenHash: 'hash',
  invitedBy: null,
  expiresAt: new Date('2030-01-01T00:00:00Z'),
  acceptedAt: null,
  acceptedBy: null,
  revokedAt: null,
  createdAt: new Date('2029-12-25T00:00:00Z'),
};

describe('invitationStatus', () => {
  it('is pending before the expiry', () => {
    expect(invitationStatus(baseRow, new Date('2029-12-26T00:00:00Z'))).toBe(
      'pending',
    );
  });

  it('is expired at or after the expiry instant', () => {
    expect(invitationStatus(baseRow, new Date('2030-01-01T00:00:00Z'))).toBe(
      'expired',
    );
  });

  it('reports acceptance before expiry', () => {
    const accepted = {
      ...baseRow,
      acceptedAt: new Date('2029-12-26T00:00:00Z'),
    };
    expect(invitationStatus(accepted, new Date('2031-01-01T00:00:00Z'))).toBe(
      'accepted',
    );
  });

  it('reports revocation before expiry', () => {
    const revoked = { ...baseRow, revokedAt: new Date('2029-12-26T00:00:00Z') };
    expect(invitationStatus(revoked, new Date('2031-01-01T00:00:00Z'))).toBe(
      'revoked',
    );
  });
});

describe('INVITE_TOKEN_PATTERN', () => {
  it('accepts the tokens the service mints', () => {
    // 32 random bytes base64url-encoded plus the recognisable prefix.
    const token = `nxi_${'A'.repeat(43)}`;
    expect(INVITE_TOKEN_PATTERN.test(token)).toBe(true);
  });

  it('rejects short, foreign and malformed tokens', () => {
    expect(INVITE_TOKEN_PATTERN.test('nxi_short')).toBe(false);
    expect(INVITE_TOKEN_PATTERN.test(`nxs_${'A'.repeat(43)}`)).toBe(false);
    expect(INVITE_TOKEN_PATTERN.test('nxi_has spaces in it')).toBe(false);
    expect(INVITE_TOKEN_PATTERN.test('')).toBe(false);
  });
});
