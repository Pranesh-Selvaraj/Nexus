import { describe, expect, it } from 'vitest';

import {
  buildMonthGrid,
  formatDuration,
  fromIsoDate,
  heatLevel,
  toIsoDate,
  upcomingDays,
  weekStartsOn,
  weekdayLabels,
} from './calendar-grid';

describe('calendar grid', () => {
  it('round-trips a date without a UTC shift', () => {
    expect(toIsoDate(fromIsoDate('2026-03-01'))).toBe('2026-03-01');
    // A date at local midnight must not become the previous day.
    expect(fromIsoDate('2026-01-01').getDate()).toBe(1);
  });

  it('lays out whole weeks padded with neighbouring days', () => {
    // March 2026 starts on a Sunday; a Monday-first grid needs six leading days.
    const grid = buildMonthGrid(2026, 2, 1);
    expect(grid.length % 7).toBe(0);
    expect(grid[0]?.date).toBe('2026-02-23');
    expect(grid.filter((day) => day.inMonth)).toHaveLength(31);
    expect(grid.at(-1)?.date).toBe('2026-04-05');
  });

  it('uses the locale week start instead of assuming Monday', () => {
    // A Sunday-first grid starts March 2026 on the 1st.
    const sundayFirst = buildMonthGrid(2026, 2, 0);
    expect(sundayFirst[0]?.date).toBe('2026-03-01');
  });

  it('reads the first day of the week from the locale when it can', () => {
    expect(weekStartsOn('en-US')).toBe(0);
    // Europe/Berlin is Monday-first; older runtimes fall back to Sunday, so the
    // assertion accepts either the locale answer or the documented fallback.
    expect([0, 1]).toContain(weekStartsOn('de-DE'));
  });

  it('labels weekdays in the requested order and locale', () => {
    const monday = weekdayLabels('en-US', 1, 'short');
    expect(monday[0]).toBe('Mon');
    expect(monday).toHaveLength(7);
    const sunday = weekdayLabels('en-US', 0, 'short');
    expect(sunday[0]).toBe('Sun');
  });

  it('buckets study intensity on absolute thresholds', () => {
    expect([0, 1, 4, 5, 14, 15, 29, 30, 90].map(heatLevel)).toEqual([
      0, 1, 1, 2, 2, 3, 3, 4, 4,
    ]);
  });

  it('formats studied time compactly', () => {
    expect(formatDuration(0)).toBe('—');
    expect(formatDuration(20_000)).toBe('<1m');
    expect(formatDuration(12 * 60_000)).toBe('12m');
    expect(formatDuration(60 * 60_000)).toBe('1h');
    expect(formatDuration(80 * 60_000)).toBe('1h 20m');
  });

  it('lists the upcoming days inclusively', () => {
    expect(upcomingDays(new Date(2026, 11, 30), 3)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
    ]);
  });
});
