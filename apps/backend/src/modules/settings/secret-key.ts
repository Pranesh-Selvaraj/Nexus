import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { UPLOAD_DIR } from '../../shared/paths.js';

/**
 * Where the settings-encryption key comes from.
 *
 * `SETTINGS_SECRET` in the environment is the documented way to control it, and
 * it stays first: a deployment that manages secrets properly should own the key.
 *
 * But requiring a hand-edited `.env` before the UI can store an API key was a
 * footgun: a fresh self-hosted instance answered "SETTINGS_SECRET is not set"
 * at the exact moment the user was trying to configure a provider. So when the
 * variable is absent, a key is generated once and written next to the data it
 * protects (`<UPLOAD_DIR>/.settings-secret`, mode 0600) — the same trust boundary
 * as the database password in `.env`. Deleting the file is equivalent to
 * rotating the key: stored secrets become unreadable and the UI asks for them
 * again.
 */

const FILE_NAME = '.settings-secret';

/** Where the generated key lives; `SETTINGS_SECRET_FILE` overrides the path. */
export function settingsSecretPath(): string {
  const override = process.env.SETTINGS_SECRET_FILE?.trim();
  return override && override !== ''
    ? path.resolve(override)
    : path.join(UPLOAD_DIR, FILE_NAME);
}

let cached: string | null = null;
let fromFile = false;

/**
 * The effective key, or null when it cannot be determined (no env value and the
 * key file cannot be created — a read-only filesystem, for instance).
 */
export function resolveSettingsSecret(): string | null {
  if (cached !== null) return cached;

  const fromEnv = process.env.SETTINGS_SECRET?.trim();
  if (fromEnv) {
    cached = fromEnv;
    fromFile = false;
    return cached;
  }

  const file = settingsSecretPath();
  try {
    const existing = readFileSync(file, 'utf8').trim();
    if (existing !== '') {
      cached = existing;
      fromFile = true;
      return cached;
    }
  } catch {
    // Not created yet (or unreadable): fall through and try to create it.
  }

  try {
    const generated = randomBytes(32).toString('hex');
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(file, `${generated}\n`, { mode: 0o600, flag: 'wx' });
    cached = generated;
    fromFile = true;
    console.warn(
      `[settings] generated a settings key at ${file}; set SETTINGS_SECRET to manage it yourself`,
    );
    return cached;
  } catch {
    // Another process may have created it between the read and the write.
    try {
      const existing = readFileSync(file, 'utf8').trim();
      if (existing !== '') {
        cached = existing;
        fromFile = true;
        return cached;
      }
    } catch {
      /* fall through */
    }
    return null;
  }
}

/** True when the key came from the generated file rather than the environment. */
export function settingsSecretFromFile(): boolean {
  resolveSettingsSecret();
  return fromFile;
}

/** Forget the cached key (tests, and after changing the environment). */
export function resetSettingsSecretCache(): void {
  cached = null;
  fromFile = false;
}
