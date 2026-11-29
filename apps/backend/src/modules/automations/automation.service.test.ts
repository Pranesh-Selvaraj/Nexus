import { describe, expect, it } from 'vitest';

import { renderTemplate } from './automation.service.js';

/**
 * Template rendering is the only part of the runner that touches user text on
 * its way into a note or an outbound body, so it gets its own tests.
 */
describe('renderTemplate', () => {
  it('substitutes known fields', () => {
    expect(
      renderTemplate('Indexed {{title}} ({{chunkCount}} chunks)', {
        title: 'Hybrid retrieval',
        chunkCount: 12,
      }),
    ).toBe('Indexed Hybrid retrieval (12 chunks)');
  });

  it('tolerates spacing variants', () => {
    expect(renderTemplate('{{ title }}', { title: 'x' })).toBe('x');
    expect(renderTemplate('{{  title  }}', { title: 'x' })).toBe('x');
  });

  it('renders an unknown field as empty rather than "undefined"', () => {
    expect(renderTemplate('[{{ nope }}]', { title: 'x' })).toBe('[]');
  });

  it('leaves text with no placeholders untouched', () => {
    expect(renderTemplate('plain text', {})).toBe('plain text');
  });

  it('does not recurse into substituted values', () => {
    // A title containing a placeholder must not be expanded a second time.
    expect(renderTemplate('{{title}}', { title: '{{title}}' })).toBe(
      '{{title}}',
    );
  });
});
