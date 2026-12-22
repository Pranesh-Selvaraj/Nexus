import { afterEach, describe, expect, it } from 'vitest';

import {
  clearDocumentTitle,
  setAppName,
  setDocumentTitle,
} from './document-title';

afterEach(() => {
  clearDocumentTitle('test-route');
  clearDocumentTitle('test-topic');
  clearDocumentTitle('test-conversation');
  setAppName('Nexus');
});

describe('document title', () => {
  it('uses the app base title when nothing claims the page', () => {
    setAppName('Nexus');
    expect(document.title).toBe('Nexus · grounded learning workspace');
  });

  it('prefers the highest-priority claim and falls back when it clears', () => {
    setDocumentTitle('test-route', 'Topics', 0);
    expect(document.title).toBe('Topics · Nexus');
    setDocumentTitle('test-topic', 'Attention & Transformers', 1);
    expect(document.title).toBe('Attention & Transformers · Nexus');
    setDocumentTitle('test-conversation', 'Why residuals help', 2);
    expect(document.title).toBe('Why residuals help · Nexus');
    clearDocumentTitle('test-conversation');
    expect(document.title).toBe('Attention & Transformers · Nexus');
    clearDocumentTitle('test-topic');
    expect(document.title).toBe('Topics · Nexus');
    clearDocumentTitle('test-route');
    expect(document.title).toBe('Nexus · grounded learning workspace');
  });

  it('ignores blank titles and follows a renamed app', () => {
    setDocumentTitle('test-topic', '   ', 1);
    expect(document.title).toBe('Nexus · grounded learning workspace');
    setDocumentTitle('test-topic', 'German A2', 1);
    setAppName('Study Desk');
    expect(document.title).toBe('German A2 · Study Desk');
  });
});
