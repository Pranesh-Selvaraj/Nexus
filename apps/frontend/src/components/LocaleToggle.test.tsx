import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LocaleToggle } from './LocaleToggle';
import { initLocales, LOCALE_STORAGE_KEY, setLocale } from '../i18n';

/** Minimal pack: enough keys to assert a translation actually applied. */
const PACK = { nav: { home: 'الرئيسية' }, common: { close: 'إغلاق' } };

function stubFetch(handler: (url: string) => unknown) {
  vi.stubGlobal('fetch', (input: string | URL) =>
    Promise.resolve({
      ok: true,
      json: () => Promise.resolve(handler(String(input))),
    }),
  );
}

afterEach(async () => {
  vi.unstubAllGlobals();
  await setLocale('en');
  localStorage.removeItem(LOCALE_STORAGE_KEY);
  document.documentElement.removeAttribute('dir');
  document.documentElement.removeAttribute('lang');
});

/**
 * Order matters in this file: the first test asserts the "no packs installed"
 * state, the rest install one through the same module instance.
 */
describe('LocaleToggle', () => {
  it('renders nothing when the instance ships no locale pack', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve({ ok: false, json: () => Promise.resolve(null) }),
    );
    await initLocales();

    const { container } = render(<LocaleToggle />);
    expect(container).toBeEmptyDOMElement();
  });

  it('offers every installed pack and switches the document to RTL', async () => {
    stubFetch((url) =>
      url.endsWith('index.json')
        ? [{ code: 'ar', name: 'العربية', dir: 'rtl' }]
        : PACK,
    );
    await initLocales();

    render(<LocaleToggle />);
    const english = await screen.findByRole('button', { name: 'English' });
    const arabic = screen.getByRole('button', { name: 'العربية' });
    expect(english).toHaveAttribute('aria-pressed', 'true');
    expect(arabic).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(arabic);

    await waitFor(() => expect(arabic).toHaveAttribute('aria-pressed', 'true'));
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ar');

    await userEvent.click(screen.getByRole('button', { name: 'English' }));

    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
  });
});
