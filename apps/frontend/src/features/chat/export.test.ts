import { describe, expect, it } from 'vitest';

import { conversationFileName, conversationMarkdown } from './export';

describe('conversationMarkdown', () => {
  const exportedAt = new Date('2026-05-01T12:00:00Z');

  it('writes the question, the answer and the cited sources', () => {
    const md = conversationMarkdown({
      title: 'Entropy',
      workspaceName: 'Statistical mechanics',
      exportedAt,
      messages: [
        { role: 'user', content: 'What is entropy?' },
        {
          role: 'assistant',
          content: 'A measure of microstates [1].',
          sources: [
            { number: 1, title: 'Thermodynamics.pdf', page: 4, cited: true },
            { number: 2, title: 'Notes.md', page: null, cited: false },
          ],
        },
      ],
    });
    expect(md).toContain('# Entropy');
    expect(md).toContain('Topic: Statistical mechanics · Exported 2026-05-01');
    expect(md).toContain('## You\n\nWhat is entropy?');
    expect(md).toContain('## Nexus\n\nA measure of microstates [1].');
    expect(md).toContain('Sources:\n\n1. Thermodynamics.pdf (p. 4)');
    expect(md).not.toContain('Notes.md');
  });

  it('skips failed turns and keeps uncited source lists when none are cited', () => {
    const md = conversationMarkdown({
      title: 'Broken',
      exportedAt,
      messages: [
        { role: 'user', content: 'Hi' },
        { role: 'assistant', kind: 'error', content: 'Provider failed' },
        {
          role: 'assistant',
          content: 'Answer',
          sources: [{ title: 'Doc.md' }],
        },
      ],
    });
    expect(md).not.toContain('Provider failed');
    expect(md).toContain('1. Doc.md');
  });

  it('makes a safe filename from the title', () => {
    expect(conversationFileName('Why is a/b: "entropy"?')).toBe(
      'Why is a b entropy.md',
    );
    expect(conversationFileName('   ')).toBe('conversation.md');
  });
});
