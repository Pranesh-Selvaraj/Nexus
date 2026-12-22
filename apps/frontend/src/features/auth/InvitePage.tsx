import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import type { InvitationPreview } from '@nexus/contracts';

import { NexusLogo } from '../../components/NexusLogo';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { acceptInvite, fetchInvitePreview } from '../../lib/invites';
import { useTranslation } from '../../i18n';
import { LocaleToggle } from '../../components/LocaleToggle';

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
  const { t, i18n } = useTranslation();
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
      // Store a key (or the server's message) and translate at render, so the
      // fetch effect does not depend on the current language.
      else setLoadError(result.error ?? 'invite.invalid');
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
    setError(result.error ?? t('login.fallbackError'));
  }

  const unusable =
    preview != null && preview.status !== 'pending'
      ? preview.status === 'expired'
        ? t('invite.expired')
        : preview.status === 'revoked'
          ? t('invite.revoked')
          : t('invite.used')
      : null;

  return (
    <div className="flex min-h-full flex-col overflow-y-auto bg-zinc-950 text-zinc-100">
      <header className="flex items-center gap-2 px-5 py-4 sm:px-8">
        <NexusLogo className="h-5 w-[36px] text-nexus-400" />
        <span className="text-sm font-semibold tracking-tight">Nexus</span>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-14 pt-4">
        <div className="w-full max-w-[22rem]">
          <div className="text-center">
            <h1 className="text-2xl font-semibold tracking-tight">
              {t('invite.title')}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-500">
              {preview
                ? t('invite.invitedAs', {
                    workspace: preview.workspaceName,
                    role: preview.role,
                  })
                : t('invite.checking')}
            </p>
          </div>

          <div className="mt-7 rounded-2xl border border-line bg-surface p-6 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
            {!preview && !loadError && (
              <p className="text-xs text-zinc-500">{t('invite.checking')}</p>
            )}

            {loadError && (
              <p
                role="alert"
                className="rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs text-red-300"
              >
                {t(loadError)}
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
                    {t('invite.invitedAddress')}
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
                        {t('invite.yourName')}{' '}
                        <span className="text-zinc-600">
                          ({t('login.optional')})
                        </span>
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
                      {t('login.passwordHint')}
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
                      className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 pe-16 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none transition-colors focus:border-nexus-500 focus:ring-2 focus:ring-nexus-500/15 disabled:opacity-60"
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
                      {showPassword ? t('common.hide') : t('common.show')}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-600">
                    {preview.accountExists
                      ? t('invite.existingAccountHint')
                      : t('invite.newAccountHint')}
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
                  className="w-full rounded-full py-2.5"
                >
                  {busy
                    ? t('invite.joining')
                    : preview.accountExists
                      ? t('invite.join')
                      : t('invite.createAndJoin')}
                </Button>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="flex items-center justify-between gap-3 px-5 py-4 text-[11px] text-zinc-500 sm:px-8">
        <p>
          {t('invite.expires', {
            date: preview ? formatDate(preview.expiresAt, i18n.language) : '—',
          })}
        </p>
        <LocaleToggle />
      </footer>
    </div>
  );
}

function formatDate(iso: string, locale: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString(locale, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
}
