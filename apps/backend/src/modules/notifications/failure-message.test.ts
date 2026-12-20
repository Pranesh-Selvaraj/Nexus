import { describe, expect, it } from 'vitest';

import { describeFailure } from './failure-message.js';

describe('describeFailure', () => {
  it('turns ENOENT into an actionable sentence with no path', () => {
    const text = describeFailure(
      new Error(
        "ENOENT: no such file or directory, open '/tmp/nexus-dev-uploads/abc/file.pdf'",
      ),
      'lecture.pdf',
    );
    expect(text).toBe(
      '“lecture.pdf” is no longer on the server. Upload it again to index it.',
    );
    expect(text).not.toContain('/tmp');
  });

  it('names password-protected and unsupported files', () => {
    expect(
      describeFailure(new Error('PDF is password protected'), 'a.pdf'),
    ).toBe('“a.pdf” is password-protected and could not be read.');
    expect(describeFailure(new Error('Unsupported mime type'), 'a.xyz')).toBe(
      '“a.xyz” is not a supported file type.',
    );
  });

  it('strips paths from an unknown error and keeps one short sentence', () => {
    const text = describeFailure(
      new Error(
        'Parser crashed while reading /srv/data/secret/path.html. Retry later.',
      ),
    );
    expect(text).toBe(
      'A source could not be indexed: Parser crashed while reading.',
    );
    expect(text).not.toContain('/srv');
    expect(text.length).toBeLessThan(200);
  });

  it('falls back when the error is empty', () => {
    expect(describeFailure(new Error(''), 'x.md')).toBe(
      '“x.md” could not be indexed.',
    );
  });
});
