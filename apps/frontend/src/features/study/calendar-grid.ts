/**
 * Calendar grid helpers (issue #138).
 *
 * Pure so the layout can be tested without a browser, and locale-aware so the
 * week starts on the day the reader expects: Monday in most of Europe, Sunday in
 * the US, Saturday in much of the Middle East. `Intl` knows the answer; guessing
 * "Monday" is the bug this function exists to avoid.
 */

export interface GridDay {
  /** `YYYY-MM-DD`. */
  date: string;
  /** Day of month, for the cell label. */
  dayOfMonth: number;
  /** False for the padding days that complete the first and last weeks. */
  inMonth: boolean;
}

/** `YYYY-MM-DD` for a local date (never UTC-shifted). */
export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parse `YYYY-MM-DD` as a local date, avoiding the UTC midnight trap. */
export function fromIsoDate(value: string): Date {
  const [year = '1970', month = '1', day = '1'] = value.split('-');
  return new Date(Number(year), Number(month) - 1, Number(day));
}

/**
 * First day of the week for a locale: 0 = Sunday … 6 = Saturday.
 * Falls back to Sunday when the runtime does not expose the region data.
 */
export function weekStartsOn(locale: string): number {
  try {
    const info = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    const infoWeek = info.getWeekInfo?.() ?? info.weekInfo;
    // `Intl` numbers weekdays 1..7 with Monday = 1; convert to 0 = Sunday.
    if (infoWeek && typeof infoWeek.firstDay === 'number') {
      return infoWeek.firstDay % 7;
    }
  } catch {
    // Older runtimes: fall through to the default below.
  }
  return 0;
}

/**
 * A month laid out for display: full weeks, padded with the neighbouring
 * month's days so every row has the same number of cells.
 */
export function buildMonthGrid(
  year: number,
  month: number,
  firstDayOfWeek: number,
): GridDay[] {
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = (first.getDay() - firstDayOfWeek + 7) % 7;
  const cells = Math.ceil((leading + daysInMonth) / 7) * 7;

  const days: GridDay[] = [];
  for (let index = 0; index < cells; index += 1) {
    const date = new Date(year, month, 1 - leading + index);
    days.push({
      date: toIsoDate(date),
      dayOfMonth: date.getDate(),
      inMonth: date.getMonth() === month,
    });
  }
  return days;
}

/** Weekday labels in the locale, starting at `firstDayOfWeek`. */
export function weekdayLabels(
  locale: string,
  firstDayOfWeek: number,
  format: 'short' | 'narrow' = 'short',
): string[] {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: format });
  // 2024-01-07 is a Sunday, a stable anchor for a 7-day window.
  return Array.from({ length: 7 }, (_unused, index) =>
    formatter.format(new Date(2024, 0, 7 + ((firstDayOfWeek + index) % 7))),
  );
}

/** The inclusive list of `YYYY-MM-DD` days from `start` for `count` days. */
export function upcomingDays(start: Date, count: number): string[] {
  return Array.from({ length: count }, (_unused, index) => {
    const date = new Date(start);
    date.setDate(date.getDate() + index);
    return toIsoDate(date);
  });
}

/**
 * Heat bucket for a day's study intensity (0–4), for the calendar's shading.
 * Thresholds are absolute rather than relative to the month: a colour that means
 * "busy" in a quiet month and "quiet" in a busy one teaches nothing.
 */
export function heatLevel(reviewed: number): 0 | 1 | 2 | 3 | 4 {
  if (reviewed <= 0) return 0;
  if (reviewed < 5) return 1;
  if (reviewed < 15) return 2;
  if (reviewed < 30) return 3;
  return 4;
}

/** `12m`, `1h 20m`, `—` for zero — compact enough for a cell or a chip. */
export function formatDuration(durationMs: number): string {
  if (durationMs <= 0) return '—';
  const minutes = Math.round(durationMs / 60_000);
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}
