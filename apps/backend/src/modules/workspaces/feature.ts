import { TRPCError } from '@trpc/server';

import { getSetting } from '../settings/settings.service.js';

/**
 * Collaboration is opt-in.
 *
 * Nexus is useful as a single-person workspace, so members, invitations, public
 * share links and borrowing another topic's sources are all off until an owner
 * turns `features.sharing` on. The gate is enforced on the server, not only by
 * hiding buttons: a hidden control is not a permission.
 */
export async function sharingEnabled(): Promise<boolean> {
  return (await getSetting('features.sharing')) === 'true';
}

export async function assertSharingEnabled(): Promise<void> {
  if (await sharingEnabled()) return;
  throw new TRPCError({
    code: 'FORBIDDEN',
    message:
      'Collaboration and sharing are turned off on this instance. An owner can enable them in Settings → Access & integrations.',
  });
}
