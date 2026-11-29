import type { InvitationPreview } from '@nexus/contracts';

/**
 * Invitation links (issue #103) are fetched outside tRPC because the visitor
 * has no session yet — that is the entire point of the link.
 */
export async function fetchInvitePreview(
  token: string,
): Promise<{ preview?: InvitationPreview; error?: string; status: number }> {
  try {
    const res = await fetch(`/api/invites/${encodeURIComponent(token)}`);
    const body = (await res.json().catch(() => null)) as
      (InvitationPreview & { error?: string }) | { error?: string } | null;
    if (!res.ok) {
      return {
        status: res.status,
        error: body?.error ?? 'This invitation link is not valid',
      };
    }
    return { status: res.status, preview: body as InvitationPreview };
  } catch {
    return {
      status: 0,
      error: 'Could not reach the server. Is the API running?',
    };
  }
}

export interface AcceptInviteResult {
  ok: boolean;
  error?: string;
  status?: number;
}

export async function acceptInvite(
  token: string,
  password: string,
  name: string,
): Promise<AcceptInviteResult> {
  try {
    const res = await fetch('/api/invites/accept', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, password, name: name.trim() || undefined }),
    });
    if (res.ok) return { ok: true, status: res.status };
    const body = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    if (res.status === 401) {
      return {
        ok: false,
        status: res.status,
        error:
          body?.error ??
          'That address already has an account. Enter its password to accept.',
      };
    }
    if (res.status === 410 || res.status === 409) {
      return {
        ok: false,
        status: res.status,
        error: body?.error ?? 'This invitation can no longer be used.',
      };
    }
    if (res.status === 429) {
      return {
        ok: false,
        status: res.status,
        error: 'Too many attempts — wait a few minutes and try again.',
      };
    }
    return {
      ok: false,
      status: res.status,
      error: body?.error ?? 'Could not accept this invitation.',
    };
  } catch {
    return {
      ok: false,
      error: 'Could not reach the server. Is the API running?',
    };
  }
}
