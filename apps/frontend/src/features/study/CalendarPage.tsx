import { useMemo, useState } from 'react';

import { trpc } from '../../platform/trpc';
import { useTranslation } from '../../i18n';
import { IconChevronDown } from '../../components/Icons';
import {
  buildMonthGrid,
  fromIsoDate,
  toIsoDate,
  weekStartsOn,
  weekdayLabels,
} from './calendar-grid';

/**
 * Study calendar (issue #138).
 *
 * Not a general-purpose event calendar: it answers two questions a learner
 * actually asks — *what is due, and when* — and *what did I do*. Two numbers per
 * day (scheduled vs reviewed) because "nothing due" and "nothing done" are
 * different facts, and a month with holes cannot be laid out meaningfully.
 *
 * The grid is locale-aware: the week starts on the region's first day and the
 * weekday labels come from `Intl`, rather than assuming Monday/March/latin.
 */
export function CalendarPage({
  onOpenReview,
}: {
  onOpenReview: (workspaceId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? 'en';
  const timeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return 'UTC';
    }
  }, []);

  const today = useMemo(() => new Date(), []);
  const [cursor, setCursor] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selected, setSelected] = useState(() => toIsoDate(today));
  const [topicFilter, setTopicFilter] = useState('');

  const topics = trpc.workspace.list.useQuery(undefined);

  const firstDayOfWeek = weekStartsOn(locale);
  const grid = useMemo(
    () =>
      buildMonthGrid(cursor.getFullYear(), cursor.getMonth(), firstDayOfWeek),
    [cursor, firstDayOfWeek],
  );
  const labels = useMemo(
    () => weekdayLabels(locale, firstDayOfWeek, 'short'),
    [locale, firstDayOfWeek],
  );

  const from = grid[0]?.date ?? toIsoDate(cursor);
  const to = grid[grid.length - 1]?.date ?? from;
  const month = trpc.calendar.month.useQuery({
    from,
    to,
    timeZone,
    workspaceId: topicFilter || undefined,
  });
  const detail = trpc.calendar.day.useQuery({
    date: selected,
    timeZone,
    workspaceId: topicFilter || undefined,
  });

  // The selection follows the month: navigating away must not leave the detail
  // panel showing a day that is no longer on screen. Render-phase adjustment
  // (the documented alternative to setState-in-effect) keyed on the month, so it
  // cannot fight the user clicking a day in the visible grid.
  const monthKey = `${cursor.getFullYear()}-${cursor.getMonth()}`;
  const [prevMonthKey, setPrevMonthKey] = useState(monthKey);
  if (prevMonthKey !== monthKey) {
    setPrevMonthKey(monthKey);
    const monthPrefix = `${cursor.getFullYear()}-${`${cursor.getMonth() + 1}`.padStart(2, '0')}`;
    if (!selected.startsWith(monthPrefix)) {
      setSelected(`${monthPrefix}-01`);
    }
  }

  const counts = useMemo(
    () => new Map((month.data?.days ?? []).map((day) => [day.date, day])),
    [month.data],
  );

  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
  }).format(cursor);

  const dayLabel = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(fromIsoDate(selected));

  function shiftMonth(delta: number) {
    setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1));
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="border-b border-white/[0.06] px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="me-1 text-[15px] font-semibold text-zinc-100">
            {t('calendar.title')}
          </h1>
          <div className="flex items-center gap-1">
            <button
              onClick={() => shiftMonth(-1)}
              aria-label={t('calendar.previousMonth')}
              className="rounded-lg border border-white/10 p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.06]"
            >
              <IconChevronDown className="h-3.5 w-3.5 rotate-90" />
            </button>
            <span className="min-w-[10rem] text-center text-[13px] font-medium text-zinc-200">
              {monthLabel}
            </span>
            <button
              onClick={() => shiftMonth(1)}
              aria-label={t('calendar.nextMonth')}
              className="rounded-lg border border-white/10 p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.06]"
            >
              <IconChevronDown className="h-3.5 w-3.5 -rotate-90" />
            </button>
            <button
              onClick={() => {
                setCursor(new Date(today.getFullYear(), today.getMonth(), 1));
                setSelected(toIsoDate(today));
              }}
              className="ms-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-white/[0.06]"
            >
              {t('calendar.today')}
            </button>
          </div>

          <label className="ms-auto flex items-center gap-2 text-[11px] text-zinc-500">
            <span className="sr-only">{t('calendar.topicFilter')}</span>
            <select
              value={topicFilter}
              onChange={(event) => setTopicFilter(event.target.value)}
              aria-label={t('calendar.topicFilter')}
              className="max-w-[14rem] rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[12px] text-zinc-200 outline-none focus:border-nexus-500"
            >
              <option value="">{t('calendar.allTopics')}</option>
              {(topics.data ?? []).map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Month grid */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 lg:p-4">
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] uppercase tracking-wider text-zinc-600">
            {labels.map((label, index) => (
              <span key={`${label}-${index}`}>{label}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {grid.map((day) => {
              const data = counts.get(day.date);
              const isToday = day.date === toIsoDate(today);
              const isSelected = day.date === selected;
              return (
                <button
                  key={day.date}
                  onClick={() => setSelected(day.date)}
                  aria-label={`${day.date}: ${data?.due ?? 0} due, ${data?.reviewed ?? 0} reviewed`}
                  aria-pressed={isSelected}
                  className={`flex min-h-[68px] flex-col items-start gap-1 rounded-lg border p-1.5 text-start transition-colors ${
                    isSelected
                      ? 'border-nexus-600/60 bg-nexus-600/10'
                      : 'border-white/[0.05] hover:border-white/15 hover:bg-white/[0.03]'
                  } ${day.inMonth ? '' : 'opacity-40'}`}
                >
                  <span
                    className={`text-[11px] tabular-nums ${
                      isToday ? 'font-semibold text-nexus-300' : 'text-zinc-400'
                    }`}
                  >
                    {day.dayOfMonth}
                  </span>
                  <span className="flex flex-wrap items-center gap-1">
                    {(data?.due ?? 0) > 0 && (
                      <span className="rounded bg-amber-500/15 px-1 text-[10px] tabular-nums text-amber-300">
                        {data?.due}
                      </span>
                    )}
                    {(data?.reviewed ?? 0) > 0 && (
                      <span className="rounded bg-emerald-500/15 px-1 text-[10px] tabular-nums text-emerald-300">
                        {data?.reviewed}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-3 text-[10px] text-zinc-500">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-amber-500/60" />
              {t('calendar.legendDue')}
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-emerald-500/60" />
              {t('calendar.legendReviewed')}
            </span>
            <span className="ms-auto">
              {t('calendar.totals', {
                due: month.data?.totals.due ?? 0,
                reviewed: month.data?.totals.reviewed ?? 0,
              })}
            </span>
          </p>
        </div>

        {/* Day detail */}
        <aside className="w-full shrink-0 overflow-y-auto border-t border-white/[0.06] p-3 lg:w-80 lg:border-s lg:border-t-0 lg:p-4">
          <h2 className="text-[13px] font-semibold text-zinc-100">
            {dayLabel}
          </h2>
          {detail.isLoading && (
            <p className="mt-2 text-[11px] text-zinc-600">
              {t('common.loading')}
            </p>
          )}
          {!detail.isLoading && (detail.data?.topics.length ?? 0) === 0 && (
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
              {t('calendar.dayEmpty')}
            </p>
          )}
          <ul className="mt-2 space-y-1.5">
            {(detail.data?.topics ?? []).map((topic) => (
              <li
                key={topic.workspaceId}
                className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5"
              >
                <p className="truncate text-[12px] text-zinc-200">
                  {topic.workspaceName}
                </p>
                <p className="mt-0.5 text-[10px] text-zinc-500">
                  {t('calendar.topicCounts', {
                    due: topic.due,
                    reviewed: topic.reviewed,
                  })}
                </p>
                {topic.due > 0 && (
                  <button
                    onClick={() => onOpenReview(topic.workspaceId)}
                    className="mt-2 rounded-lg bg-nexus-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-nexus-500"
                  >
                    {t('calendar.review')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
