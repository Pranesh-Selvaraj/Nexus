import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';

import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { fetchAuthConfig, login, register } from '../../lib/auth';
import { useTranslation } from '../../i18n';
import type { AuthConfig } from '../../lib/auth';
import { AuthLayout } from './AuthLayout';

interface Props {
  onAuthed: () => void;
}

type Mode = 'login' | 'register';

const FALLBACK_CONFIG: AuthConfig = {
  authEnabled: true,
  registrationEnabled: false,
  localEmail: null,
};

const fieldClass =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none transition-colors focus:border-nexus-500 focus:ring-2 focus:ring-nexus-500/15 disabled:opacity-60';

const labelClass = 'mb-1 block text-xs font-medium text-zinc-300';

/**
 * The sign-in / sign-up screen. The two modes are always available when the
 * instance allows registration; on a closed instance the screen says so and,
 * when the API exposes it, offers the local account in one click instead of
 * leaving the visitor to guess an email.
 */
export function LoginPage({ onAuthed }: Props) {
  const { t } = useTranslation();
  const [config, setConfig] = useState<AuthConfig>(FALLBACK_CONFIG);
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void fetchAuthConfig().then((next) => {
      setConfig(next);
      if (!next.registrationEnabled) setMode('login');
    });
  }, []);

  useEffect(() => {
    emailRef.current?.focus();
  }, []);

  const registering = mode === 'register' && config.registrationEnabled;

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setPassword('');
    setShowPassword(false);
    requestAnimationFrame(() => emailRef.current?.focus());
  }

  function useLocalAccount() {
    if (!config.localEmail) return;
    setMode('login');
    setEmail(config.localEmail);
    setError(null);
    requestAnimationFrame(() => passwordRef.current?.focus());
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = registering
      ? await register(email, password, name)
      : await login(email, password);
    if (result.ok) {
      onAuthed();
      return;
    }
    setBusy(false);
    setError(result.error ?? t('login.fallbackError'));
    // Never keep a rejected password in the field.
    if (result.status === 401) setPassword('');
  }

  function handlePasswordKey(event: KeyboardEvent<HTMLInputElement>) {
    setCapsLock(event.getModifierState?.('CapsLock') ?? false);
  }

  return (
    <AuthLayout footer={<p>{t('login.footer')}</p>}>
      <div className="text-center">
        <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-zinc-100">
          {registering ? t('login.headingRegister') : t('login.headingSignIn')}
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          {registering ? t('login.subtitleRegister') : t('login.subtitle')}
        </p>
      </div>

      {config.registrationEnabled && (
        <div
          role="tablist"
          aria-label={t('login.toggleTabs')}
          className="mt-6 grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-hover p-1"
        >
          {(
            [
              ['login', t('login.signIn')],
              ['register', t('login.createAccount')],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => switchMode(value)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === value
                  ? 'bg-surface text-zinc-100 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
        {registering && (
          <Field
            id="name"
            label={
              <>
                {t('login.nameOptional')}{' '}
                <span className="text-zinc-600">({t('login.optional')})</span>
              </>
            }
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={busy}
            placeholder={t('login.namePlaceholder')}
          />
        )}

        <Field
          id="email"
          label={t('common.email')}
          inputRef={emailRef}
          type="email"
          required
          autoComplete="username"
          spellCheck={false}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={busy}
          placeholder={t('login.emailPlaceholder')}
        />

        <div>
          <div className="flex items-baseline justify-between">
            <label htmlFor="password" className={labelClass}>
              {t('common.password')}
            </label>
            {registering && (
              <span className="mb-1 text-[11px] text-zinc-600">
                {t('login.passwordHint')}
              </span>
            )}
          </div>
          <div className="relative">
            <input
              id="password"
              ref={passwordRef}
              type={showPassword ? 'text' : 'password'}
              required
              minLength={registering ? 8 : undefined}
              autoComplete={registering ? 'new-password' : 'current-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              onKeyUp={handlePasswordKey}
              onKeyDown={handlePasswordKey}
              disabled={busy}
              className={`${fieldClass} pe-16`}
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={showPassword ? t('common.hide') : t('common.show')}
              aria-pressed={showPassword}
              className="absolute inset-y-0 end-2 my-auto h-6 rounded px-2 text-[11px] font-medium text-zinc-500 transition-colors hover:text-zinc-200"
            >
              {showPassword ? t('common.hide') : t('common.show')}
            </button>
          </div>
          {capsLock && (
            <p className="mt-1.5 text-[11px] text-amber-400">
              {t('login.capsLock')}
            </p>
          )}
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
          disabled={!email || !password}
          className="w-full rounded-lg py-2.5"
        >
          {busy
            ? registering
              ? t('login.creating')
              : t('login.signingIn')
            : registering
              ? t('login.createAccount')
              : t('login.signIn')}
        </Button>
      </form>

      <div className="mt-5 space-y-2 text-center text-xs leading-relaxed text-zinc-500">
        {config.registrationEnabled ? (
          <p>
            {registering ? t('login.alreadyHaveAccount') : t('login.noAccount')}{' '}
            <button
              type="button"
              onClick={() => switchMode(registering ? 'login' : 'register')}
              className="font-medium text-nexus-300 hover:text-nexus-200"
            >
              {registering ? t('login.signIn') : t('login.createOne')}
            </button>
          </p>
        ) : config.localEmail ? (
          <p>
            {t('login.singleUserInstance')}{' '}
            <button
              type="button"
              onClick={useLocalAccount}
              className="font-medium text-nexus-300 hover:text-nexus-200"
            >
              {t('login.useEmail', { email: config.localEmail })}
            </button>
          </p>
        ) : (
          <p>{t('login.registrationClosed')}</p>
        )}
        {!config.registrationEnabled && (
          <p className="text-zinc-600">
            {t('login.openRegistrationWith')}{' '}
            <code className="rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
              ALLOW_REGISTRATION=true
            </code>
          </p>
        )}
      </div>
    </AuthLayout>
  );
}
