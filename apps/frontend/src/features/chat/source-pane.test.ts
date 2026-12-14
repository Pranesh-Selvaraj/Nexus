import { describe, expect, it } from 'vitest';

import { readSourceMode, writeSourceMode } from './source-pane';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
    data,
  };
}

describe('source pane mode', () => {
  it('docks by default', () => {
    expect(readSourceMode(memoryStorage())).toBe('docked');
  });

  it('remembers the overlay choice', () => {
    const storage = memoryStorage();
    writeSourceMode('overlay', storage);
    expect(readSourceMode(storage)).toBe('overlay');
  });

  it('treats an unknown stored value as docked', () => {
    expect(readSourceMode(memoryStorage({ 'nexus.source-pane': 'side' }))).toBe(
      'docked',
    );
  });

  it('survives storage that throws (private mode)', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(readSourceMode(broken)).toBe('docked');
    expect(() => writeSourceMode('overlay', broken)).not.toThrow();
  });
});
