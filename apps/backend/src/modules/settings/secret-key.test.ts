import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  resetSettingsSecretCache,
  resolveSettingsSecret,
  settingsSecretFromFile,
  settingsSecretPath,
} from './secret-key.js';

function scratch(): string {
  return mkdtempSync(path.join(tmpdir(), 'nexus-secret-'));
}

afterEach(() => {
  vi.unstubAllEnvs();
  resetSettingsSecretCache();
});

describe('settings secret resolution', () => {
  it('prefers SETTINGS_SECRET from the environment', () => {
    const file = path.join(scratch(), 'key');
    vi.stubEnv('SETTINGS_SECRET_FILE', file);
    vi.stubEnv('SETTINGS_SECRET', 'from-environment');
    expect(resolveSettingsSecret()).toBe('from-environment');
    expect(settingsSecretFromFile()).toBe(false);
  });

  it('generates a key once when none is configured, and reuses it', () => {
    const file = path.join(scratch(), 'nested', 'key');
    vi.stubEnv('SETTINGS_SECRET_FILE', file);
    vi.stubEnv('SETTINGS_SECRET', '');

    const first = resolveSettingsSecret();
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(settingsSecretFromFile()).toBe(true);

    // 0600: the key is as sensitive as the secrets it protects.
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(readFileSync(file, 'utf8').trim()).toBe(first);

    resetSettingsSecretCache();
    expect(resolveSettingsSecret()).toBe(first);
  });

  it('reads a key that already exists in the file', () => {
    const dir = scratch();
    const file = path.join(dir, 'key');
    writeFileSync(file, 'existing-key\n', { mode: 0o600 });
    vi.stubEnv('SETTINGS_SECRET_FILE', file);
    vi.stubEnv('SETTINGS_SECRET', '');
    expect(resolveSettingsSecret()).toBe('existing-key');
    expect(settingsSecretFromFile()).toBe(true);
  });

  it('returns null when the key cannot be created', () => {
    // A path under a file, not a directory: creation must fail.
    const dir = scratch();
    const blocker = path.join(dir, 'blocker');
    writeFileSync(blocker, 'x');
    vi.stubEnv('SETTINGS_SECRET_FILE', path.join(blocker, 'key'));
    vi.stubEnv('SETTINGS_SECRET', '');
    expect(resolveSettingsSecret()).toBeNull();
  });

  it('defaults the path inside the uploads directory', () => {
    vi.stubEnv('SETTINGS_SECRET_FILE', '');
    expect(settingsSecretPath().endsWith('.settings-secret')).toBe(true);
  });
});
