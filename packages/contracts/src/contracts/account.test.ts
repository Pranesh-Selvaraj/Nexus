import { describe, expect, it } from 'vitest';

import { deviceLabel } from './account.js';

const UA = {
  chromeLinux:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  firefoxWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0',
  safariMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  edgeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  curl: 'curl/8.5.0',
};

describe('deviceLabel', () => {
  it('names the browser and the platform', () => {
    expect(deviceLabel(UA.chromeLinux)).toBe('Chrome on Linux');
    expect(deviceLabel(UA.firefoxWindows)).toBe('Firefox on Windows');
    expect(deviceLabel(UA.safariMac)).toBe('Safari on macOS');
  });

  it('prefers the more specific engine over the shared one', () => {
    // Edge and Chrome both contain "Chrome/"; the Edge token wins.
    expect(deviceLabel(UA.edgeWindows)).toBe('Edge on Windows');
  });

  it('handles mobile platforms', () => {
    expect(deviceLabel(UA.chromeAndroid)).toBe('Chrome on Android');
    expect(deviceLabel(UA.iphone)).toBe('Safari on iOS');
  });

  it('falls back instead of guessing', () => {
    expect(deviceLabel(UA.curl)).toBe('curl');
    expect(deviceLabel('')).toBe('Unknown device');
    expect(deviceLabel(null)).toBe('Unknown device');
    expect(deviceLabel('something odd')).toBe('Browser');
  });
});
