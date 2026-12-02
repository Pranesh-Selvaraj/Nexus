import { Router } from 'express';
import rateLimit from 'express-rate-limit';

import { acceptInvitationInputSchema } from '@nexus/contracts';

import {
  acceptInvitation,
  previewInvitation,
} from '../../modules/collaboration/invitation.service.js';
import {
  createSession,
  sessionCookieHeader,
  sessionTtlMs,
} from '../../platform/auth/service.js';
import { sendApiError } from '../../platform/errors.js';
import { sanitizeForLog } from '../../shared/sanitize.js';

/**
 * REST surface: invitation links (issue #103).
 *
 * These two endpoints are deliberately outside `/trpc` and outside the session
 * guard: the whole point is that the recipient has no account yet. The token is
 * the credential, it is rate limited on its own bucket (like login), and the
 * preview exposes only the topic name, the invited address and the role.
 */
export function inviteRoutes(): Router {
  const router = Router();

  const previewLimiter = rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests, please retry in a minute' },
  });

  const acceptLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many attempts, please retry later' },
  });

  router.get('/api/invites/:token', previewLimiter, async (req, res) => {
    try {
      const preview = await previewInvitation(String(req.params.token));
      res.json(preview);
    } catch (err) {
      if (sendApiError(res, err)) return;
      console.error(
        '[invites] preview failed:',
        sanitizeForLog(err instanceof Error ? err.message : err),
      );
      res.status(500).json({ error: 'Could not read this invitation' });
    }
  });

  router.post('/api/invites/accept', acceptLimiter, async (req, res) => {
    try {
      const parsed = acceptInvitationInputSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          error:
            'Enter the invitation link and a password of at least 8 characters',
        });
        return;
      }
      const accepted = await acceptInvitation(parsed.data);
      const { token, expiresAt } = await createSession(accepted.user.id, {
        userAgent: req.headers['user-agent'],
        ip: req.ip,
      });
      res.setHeader(
        'Set-Cookie',
        sessionCookieHeader(token, Math.floor((await sessionTtlMs()) / 1000)),
      );
      res.status(201).json({
        user: accepted.user,
        workspaceId: accepted.workspaceId,
        role: accepted.role,
        expiresAt: expiresAt.toISOString(),
      });
    } catch (err) {
      if (sendApiError(res, err)) return;
      console.error(
        '[invites] accept failed:',
        sanitizeForLog(err instanceof Error ? err.message : err),
      );
      res.status(500).json({ error: 'Could not accept this invitation' });
    }
  });

  return router;
}
