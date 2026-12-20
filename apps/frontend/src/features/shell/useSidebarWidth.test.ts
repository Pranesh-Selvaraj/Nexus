import { describe, expect, it } from 'vitest';

import {
  clampSidebarWidth,
  SIDEBAR_WIDTH_DEFAULT,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
} from './useSidebarWidth';

describe('clampSidebarWidth', () => {
  it('keeps a dragged width inside the rail bounds', () => {
    expect(clampSidebarWidth(100)).toBe(SIDEBAR_WIDTH_MIN);
    expect(clampSidebarWidth(999)).toBe(SIDEBAR_WIDTH_MAX);
    expect(clampSidebarWidth(300)).toBe(300);
  });

  it('rounds fractional drag positions and rejects junk', () => {
    expect(clampSidebarWidth(270.6)).toBe(271);
    expect(clampSidebarWidth(Number.NaN)).toBe(SIDEBAR_WIDTH_DEFAULT);
  });
});
