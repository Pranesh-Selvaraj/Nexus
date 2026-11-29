import { useSyncExternalStore } from 'react';

import {
  availableLocales,
  BASE_LOCALE,
  setLocale,
  subscribeLocales,
  useTranslation,
} from '../i18n';

/** English is always available; the rest come from the installed packs. */
const ENGLISH_NAME = 'English';

/**
 * Interface-language switch (issue #105, ADR 0010). Renders nothing when the
 * instance ships no locale packs — English is the only language, so there is
 * nothing to switch to and no dead control in the UI.
 *
 * Available on the login and invite screens as well as in Settings, because
 * someone who reads another language should not have to sign in through a form
 * in a language they may not read.
 */
export function LocaleToggle() {
  const { t, i18n } = useTranslation();
  const packs = useSyncExternalStore(subscribeLocales, availableLocales);
  if (packs.length === 0) return null;

  const active = i18n.resolvedLanguage ?? BASE_LOCALE;
  const options = [
    { code: BASE_LOCALE, name: ENGLISH_NAME },
    ...packs.map(({ code, name }) => ({ code, name })),
  ];

  return (
    <div
      role="group"
      aria-label={t('common.language')}
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-950/70 p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.code}
          type="button"
          lang={option.code}
          onClick={() => void setLocale(option.code)}
          aria-pressed={active === option.code}
          className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
            active === option.code
              ? 'bg-zinc-800 text-zinc-100'
              : 'text-zinc-500 hover:text-zinc-300'
          }`}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}
