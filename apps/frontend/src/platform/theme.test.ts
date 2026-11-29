import { afterEach, describe, expect, it } from 'vitest';

import {
  applyTheme,
  currentPreference,
  isThemePreference,
  resolveTheme,
  setTheme,
} from './theme';

afterEach(() => {
  setTheme('dark');
  document.documentElement.removeAttribute('data-theme');
});

describe('theme preference', () => {
  it('resolves system against the OS preference', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('lets an explicit choice win over the system', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('rejects unknown stored values', () => {
    expect(isThemePreference('sepia')).toBe(false);
    expect(isThemePreference(null)).toBe(false);
    expect(isThemePreference('light')).toBe(true);
  });

  it('writes the resolved theme onto <html>', () => {
    applyTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('persists the choice for this device', () => {
    setTheme('light');
    expect(currentPreference()).toBe('light');
    expect(localStorage.getItem('nexus.theme')).toBe('light');
  });
});
