import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { acceptInvite, fetchInvitePreview } from '../../lib/invites';
import { InvitePage } from './InvitePage';

vi.mock('../../lib/invites', () => ({
  fetchInvitePreview: vi.fn(),
  acceptInvite: vi.fn(),
}));

const mocked = {
  fetchInvitePreview: vi.mocked(fetchInvitePreview),
  acceptInvite: vi.mocked(acceptInvite),
};

const pendingPreview = {
  workspaceId: '11111111-1111-1111-1111-111111111111',
  workspaceName: 'Circuit theory',
  email: 'invitee@example.com',
  role: 'reader' as const,
  status: 'pending' as const,
  expiresAt: '2030-01-01T00:00:00.000Z',
  accountExists: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocked.fetchInvitePreview.mockResolvedValue({
    status: 200,
    preview: pendingPreview,
  });
  mocked.acceptInvite.mockResolvedValue({ ok: true, status: 201 });
});

describe('InvitePage', () => {
  it('shows what the visitor was invited to', async () => {
    render(<InvitePage token="nxi_token" onAccepted={() => {}} />);

    expect(
      await screen.findByText(
        'You were invited to “Circuit theory” as a reader',
      ),
    ).toBeVisible();
    expect(screen.getByText('invitee@example.com')).toBeVisible();
    expect(screen.getByRole('img', { name: 'Nexus' })).toBeVisible();
  });

  it('creates the account and reports acceptance to the shell', async () => {
    const onAccepted = vi.fn();
    render(<InvitePage token="nxi_token" onAccepted={onAccepted} />);
    await screen.findByText('invitee@example.com');

    await userEvent.type(
      screen.getByLabelText('Choose a password'),
      'invitee-secret',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Create account and join' }),
    );

    await waitFor(() => expect(onAccepted).toHaveBeenCalledOnce());
    expect(mocked.acceptInvite).toHaveBeenCalledWith(
      'nxi_token',
      'invitee-secret',
      '',
    );
  });

  it('explains an expired link instead of offering the form', async () => {
    mocked.fetchInvitePreview.mockResolvedValue({
      status: 200,
      preview: { ...pendingPreview, status: 'expired' },
    });
    render(<InvitePage token="nxi_token" onAccepted={() => {}} />);

    expect(
      await screen.findByText(/This invitation link has expired/),
    ).toBeVisible();
    expect(screen.queryByLabelText('Choose a password')).toBeNull();
  });

  it('surfaces a wrong password for an existing account', async () => {
    mocked.fetchInvitePreview.mockResolvedValue({
      status: 200,
      preview: { ...pendingPreview, accountExists: true },
    });
    mocked.acceptInvite.mockResolvedValue({
      ok: false,
      status: 401,
      error: 'That email already has an account.',
    });
    render(<InvitePage token="nxi_token" onAccepted={() => {}} />);

    await userEvent.type(
      await screen.findByLabelText('Your password'),
      'wrong-password',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Join this topic' }),
    );

    expect(
      await screen.findByText('That email already has an account.'),
    ).toBeVisible();
  });

  it('reports an invalid link', async () => {
    mocked.fetchInvitePreview.mockResolvedValue({
      status: 404,
      error: 'This invitation link is not valid',
    });
    render(<InvitePage token="nxi_bad" onAccepted={() => {}} />);

    expect(
      await screen.findByText('This invitation link is not valid'),
    ).toBeVisible();
  });
});
