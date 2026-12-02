import { afterEach, describe, expect, it } from 'vitest';

import {
  appearanceDataset,
  applyAppearance,
  currentAppearance,
  DEFAULT_APPEARANCE,
  parseAppearance,
  setAppearance,
} from './appearance';

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.chatFont;
  delete document.documentElement.dataset.chatWidth;
  delete document.documentElement.dataset.chatDensity;
});

describe('parseAppearance', () => {
  it('defaults when nothing is stored', () => {
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
  });

  it('keeps known values and repairs unknown ones', () => {
    expect(
      parseAppearance(JSON.stringify({ font: 'large', width: 'huge' })),
    ).toEqual({ ...DEFAULT_APPEARANCE, font: 'large' });
  });

  it('survives malformed storage', () => {
    expect(parseAppearance('{not json')).toEqual(DEFAULT_APPEARANCE);
  });
});

describe('applyAppearance', () => {
  it('writes the three attributes CSS reads', () => {
    applyAppearance({ font: 'small', width: 'narrow', density: 'compact' });
    expect(document.documentElement.dataset.chatFont).toBe('small');
    expect(document.documentElement.dataset.chatWidth).toBe('narrow');
    expect(document.documentElement.dataset.chatDensity).toBe('compact');
  });

  it('exposes the same mapping as a pure object', () => {
    expect(
      appearanceDataset({
        font: 'large',
        width: 'wide',
        density: 'comfortable',
      }),
    ).toEqual({
      chatFont: 'large',
      chatWidth: 'wide',
      chatDensity: 'comfortable',
    });
  });
});

describe('persistence', () => {
  it('stores a partial change and keeps the rest', () => {
    setAppearance({ font: 'large' });
    expect(setAppearance({ width: 'wide' })).toEqual({
      font: 'large',
      width: 'wide',
      density: DEFAULT_APPEARANCE.density,
    });
    expect(currentAppearance().font).toBe('large');
    expect(document.documentElement.dataset.chatWidth).toBe('wide');
  });
});
