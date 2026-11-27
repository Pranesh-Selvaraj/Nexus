import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import type { InvitationPreview } from '@nexus/contracts';

import { NexusLogo } from '../../components/NexusLogo';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { Panel } from '../../ui/Panel';
import { acceptInvite, fetchInvitePreview } from '../../lib/invites';

interface Props {
  token: string;
  /** Called after the session cookie is set so the shell can boot. */
  onAccepted: () => void;
}

const labelClass = 'mb-1 block text-xs font-medium text-zinc-400';

/**
 * Invitation landing page (issue #103), reached at `/invite/<token>` with no
 * session. The visitor sees what they were invited to, sets a password (or
 * confirms the existing account's) and is signed in and added on submit.
 */
export function InvitePage({ token, onAccepted }: Props) {
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchInvitePreview(token).then((result) => {
      if (cancelled) return;
      if (result.preview) setPreview(result.preview);
      else setLoadError(result.error ?? 'This invitation link is not valid');
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (preview && !preview.accountExists) passwordRef.current?.focus();
  }, [preview]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy || !preview) return;
    setBusy(true);
    setError(null);
    const result = await acceptInvite(token, password, name);
    if (result.ok) {
      onAccepted();
      return;
    }
    setBusy(false);
    setError(result.error ?? 'Could not accept this invitation.');
  }

  const unusable =
    preview != null && preview.status !== 'pending'
      ? preview.status === 'expired'
        ? 'This invitation link has expired. Ask the topic owner for a new one.'
        : preview.status === 'revoked'
          ? 'This invitation was revoked by the topic owner.'
          : 'This invitation has already been used. Sign in instead.'
      : null;

  return (
    <div className="relative flex min-h-full items-center justify-center bg-zinc-950 px-4 py-10 text-zinc-100">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(620px 320px at 50% -8%, rgba(124,58,237,0.18), transparent 70%)',
        }}
      />

      <div className="relative w-full max-w-sm">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[13px] bg-gradient-to-br from-nexus-500 to-nexus-700 shadow-lg shadow-nexus-900/40">
            <NexusLogo className="h-4 w-[30px] text-white" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">
            Join a Nexus topic
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            {preview
              ? `You were invited to “${preview.workspaceName}” as a ${preview.role}`
              : 'Checking your invitation…'}
          </p>
        </div>

        <Panel className="p-6">
          {!preview && !loadError && (
            <p className="text-xs text-zinc-500">Checking the link…</p>
          )}

          {loadError && (
            <p
              role="alert"
              className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300"
            >
              {loadError}
            </p>
          )}

          {preview && unusable && (
            <div className="space-y-3">
              <p
                role="alert"
                className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200"
              >
                {unusable}
              </p>
              <p className="text-[11px] leading-relaxed text-zinc-500">
                The invitation was for {preview.email}.
              </p>
            </div>
          )}

          {preview && !unusable && (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                  Invited address
                </p>
                <p className="mt-0.5 break-all text-sm text-zinc-200">
                  {preview.email}
                </p>
              </div>

              {!preview.accountExists && (
                <Field
                  id="name"
                  label={
                    <>
                      Your name{' '}
                      <span className="text-zinc-600">(optional)</span>
                    </>
                  }
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={busy}
                  placeholder="Alex"
                />
              )}

              <div>
                <div className="flex items-baseline justify-between">
                  <label htmlFor="invite-password" className={labelClass}>
                    {preview.accountExists
                      ? 'Your password'
                      : 'Choose a password'}
                  </label>
                  <span className="mb-1 text-[11px] text-zinc-600">
                    at least 8 characters
                  </span>
                </div>
                <div className="relative">
                  <input
                    id="invite-password"
                    ref={passwordRef}
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete={
                      preview.accountExists
                        ? 'current-password'
                        : 'new-password'
                    }
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={busy}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 pr-16 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors focus:border-nexus-500 disabled:opacity-60"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((shown) => !shown)}
                    aria-label={
                      showPassword ? 'Hide password' : 'Show password'
                    }
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-2 my-auto h-6 rounded px-2 text-[11px] font-medium text-zinc-500 transition-colors hover:text-zinc-200"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-600">
                  {preview.accountExists
                    ? 'This address already has an account. Enter its password to join the topic with it.'
                    : 'This creates your account and adds you to the topic in one step.'}
                </p>
              </div>

              {error && (
                <p
                  role="alert"
                  aria-live="polite"
                  className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300"
                >
                  {error}
                </p>
              )}

              <Button
                type="submit"
                loading={busy}
                disabled={password.length < 8}
                className="w-full"
              >
                {busy
                  ? 'Joining…'
                  : preview.accountExists
                    ? 'Join this topic'
                    : 'Create account and join'}
              </Button>
            </form>
          )}
        </Panel>

        <p className="mt-4 text-center text-[11px] text-zinc-600">
          Invitation expires {preview ? formatDate(preview.expiresAt) : '—'}
        </p>
      </div>
    </div>
  );
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
}
