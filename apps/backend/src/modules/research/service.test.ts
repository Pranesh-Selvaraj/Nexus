import { describe, expect, it } from 'vitest';

import { domainOf, isUsableResearchUrl } from './service.js';

describe('research candidate filtering', () => {
  it('strips www for the display domain', () => {
    expect(domainOf('https://www.Example.org/a/b')).toBe('example.org');
    expect(domainOf('not a url')).toBe('');
  });

  it('accepts readable web pages and YouTube transcripts', () => {
    expect(isUsableResearchUrl('https://example.org/article')).toBe(true);
    expect(isUsableResearchUrl('https://www.youtube.com/watch?v=abc')).toBe(
      true,
    );
  });

  it('rejects binary downloads, credentials and non-http schemes', () => {
    expect(isUsableResearchUrl('https://example.org/paper.pdf')).toBe(false);
    expect(isUsableResearchUrl('https://example.org/archive.zip')).toBe(false);
    expect(isUsableResearchUrl('https://user:pass@example.org/a')).toBe(false);
    expect(isUsableResearchUrl('file:///etc/passwd')).toBe(false);
    expect(isUsableResearchUrl('javascript:alert(1)')).toBe(false);
  });
});
