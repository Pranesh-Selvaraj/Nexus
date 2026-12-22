import { useMemo, useState } from 'react';

import { useTranslation } from '../../i18n';
import { IconCalendar, IconChevronDown } from '../../components/Icons';
import { trpc } from '../../platform/trpc';
import {
  buildMonthGrid,
  formatDuration,
  fromIsoDate,
  heatLevel,
  toIsoDate,
  weekStartsOn,
  weekdayLabels,
} from './calendar-grid';

/** Heat bucket → cell surface. Deliberately one hue: the calendar is a
 *  contribution graph for study, not a pie chart. */
const HEAT = [
  'bg-surface',
  'bg-emerald-500/[0.10]',
  'bg-emerald-500/[0.20]',
  'bg-emerald-500/[0.32]',
  'bg-emerald-500/[0.45]',
] as const;

const RATING_TONE: Record<number, string> = {
  1: 'bg-red-500/20 text-red-300',
  2: 'bg-amber-500/20 text-amber-300',
  3: 'bg-emerald-500/20 text-emerald-300',
  4: 'bg-nexus-600/25 text-nexus-200',
};

const RATING_LABEL: Record<number, string> = {
  1: 'again',
  2: 'hard',
  3: 'good',
  4: 'easy',
};

/**
 * Study calendar (issue #138).
 *
 * The question this answers is not "what events do I have" but "what did I
 * study, how did it go, and what is coming". So: a heat-shaded month where the
 * colour *is* the amount of practice, a summary of the range above it, and a day
 * panel that lists the cards reviewed that day with the rating each one got.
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
  const todayIso = toIsoDate(today);
  const [cursor, setCursor] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selected, setSelected] = useState(todayIso);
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
  const dayName = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    [locale],
  );

  const from = grid[0]?.date ?? toIsoDate(cursor);
  const to = grid[grid.length - 1]?.date ?? from;
  const scope = { timeZone, workspaceId: topicFilter || undefined };

  const month = trpc.calendar.month.useQuery({ from, to, ...scope });
  const summary = trpc.calendar.summary.useQuery({ from, to, ...scope });
  const detail = trpc.calendar.day.useQuery({ date: selected, ...scope });

  // The selection follows the month (render-phase adjustment, not an effect).
  const monthKey = `${cursor.getFullYear()}-${cursor.getMonth()}`;
  const [prevMonthKey, setPrevMonthKey] = useState(monthKey);
  if (prevMonthKey !== monthKey) {
    setPrevMonthKey(monthKey);
    const prefix = `${cursor.getFullYear()}-${`${cursor.getMonth() + 1}`.padStart(2, '0')}`;
    if (!selected.startsWith(prefix)) setSelected(`${prefix}-01`);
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

  const selectedDay = counts.get(selected);
  const studied = (detail.data?.topics ?? []).filter(
    (topic) => topic.reviewed > 0,
  );
  const due = (detail.data?.topics ?? []).filter((topic) => topic.due > 0);

  const stats = [
    {
      label: t('calendar.statReviews'),
      value: String(summary.data?.reviews ?? 0),
      hint: t('calendar.statReviewsHint'),
    },
    {
      label: t('calendar.statStudied'),
      value: formatDuration(summary.data?.durationMs ?? 0),
      hint: t('calendar.statStudiedHint'),
    },
    {
      label: t('calendar.statCards'),
      value: String(summary.data?.cardsStudied ?? 0),
      hint: t('calendar.statCardsHint'),
    },
    {
      label: t('calendar.statRetention'),
      value:
        summary.data?.retention == null
          ? '—'
          : `${Math.round(summary.data.retention * 100)}%`,
      hint: t('calendar.statRetentionHint'),
    },
    {
      label: t('calendar.statDays'),
      value: `${summary.data?.activeDays ?? 0}/${month.data?.days.length ?? 0}`,
      hint: t('calendar.statDaysHint'),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="border-b border-line px-5 py-4 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="me-2 text-lg font-semibold tracking-tight text-zinc-100">
            {t('calendar.title')}
          </h1>
          <div className="flex items-center gap-1">
            <button
              onClick={() =>
                setCursor(
                  new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1),
                )
              }
              aria-label={t('calendar.previousMonth')}
              className="rounded-full p-1.5 text-zinc-400 transition-colors hover:bg-surface-hover hover:text-zinc-100"
            >
              <IconChevronDown className="h-3.5 w-3.5 rotate-90" />
            </button>
            <span className="min-w-[10rem] text-center text-sm font-medium text-zinc-200">
              {monthLabel}
            </span>
            <button
              onClick={() =>
                setCursor(
                  new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1),
                )
              }
              aria-label={t('calendar.nextMonth')}
              className="rounded-full p-1.5 text-zinc-400 transition-colors hover:bg-surface-hover hover:text-zinc-100"
            >
              <IconChevronDown className="h-3.5 w-3.5 -rotate-90" />
            </button>
            <button
              onClick={() => {
                setCursor(new Date(today.getFullYear(), today.getMonth(), 1));
                setSelected(todayIso);
              }}
              className="ms-1 rounded-full border border-line px-3 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover hover:text-zinc-100"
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
              className="max-w-[14rem] rounded-full border border-line bg-surface px-3 py-1.5 text-[12px] text-zinc-200 outline-none focus:border-nexus-500"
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

        {/* Range summary: what the month amounts to, before the grid. */}
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-[0_12px_30px_-28px_rgba(15,23,42,0.35)]"
            >
              <dt className="text-[10px] uppercase tracking-wider text-zinc-500">
                {stat.label}
              </dt>
              <dd className="mt-0.5 text-base font-semibold tabular-nums text-zinc-100">
                {stat.value}
              </dd>
              <dd className="text-[10px] text-zinc-600">{stat.hint}</dd>
            </div>
          ))}
        </dl>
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
              const level = heatLevel(data?.reviewed ?? 0);
              const isToday = day.date === todayIso;
              const isSelected = day.date === selected;
              const dueCount = data?.due ?? 0;
              const reviewedCount = data?.reviewed ?? 0;
              const againCount = data?.again ?? 0;
              // The accessible name has to contain the visible text (label in
              // name): the day number, "N studied", "N again" and "N due".
              const label = [
                `${dayName.format(fromIsoDate(day.date))}: ${dueCount} due, ${reviewedCount} reviewed`,
                reviewedCount > 0 ? `${reviewedCount} studied` : null,
                againCount > 0 ? `${againCount} again` : null,
              ]
                .filter(Boolean)
                .join(', ');
              return (
                <button
                  key={day.date}
                  onClick={() => setSelected(day.date)}
                  aria-label={label}
                  aria-pressed={isSelected}
                  className={`group relative flex min-h-[88px] flex-col justify-between rounded-xl border p-2 text-start transition-colors ${
                    isSelected
                      ? 'border-nexus-500/70 shadow-[0_0_0_2px_rgba(99,102,241,0.12)]'
                      : 'border-line hover:border-nexus-500/40'
                  } ${HEAT[level]}`}
                >
                  <span
                    className={`text-[11px] tabular-nums ${
                      isToday
                        ? 'font-semibold text-nexus-200'
                        : day.inMonth
                          ? 'text-zinc-400'
                          : 'text-zinc-500'
                    }`}
                  >
                    {day.dayOfMonth}
                  </span>

                  <span className="flex flex-wrap items-end gap-1">
                    {reviewedCount > 0 && (
                      <span className="text-[10px] font-medium tabular-nums text-emerald-300">
                        {reviewedCount}
                        <span className="ms-0.5 font-normal">
                          {t('calendar.cellStudied')}
                        </span>
                      </span>
                    )}
                    {againCount > 0 && (
                      <span
                        className="rounded bg-red-500/20 px-1 text-[9px] tabular-nums text-red-300"
                        title={t('calendar.cellAgainHint')}
                      >
                        {againCount} again
                      </span>
                    )}
                  </span>

                  {dueCount > 0 && (
                    <span className="absolute end-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500/20 px-1 text-[9px] font-semibold tabular-nums text-amber-300">
                      {dueCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px] text-zinc-500">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-amber-500/50" />
              {t('calendar.legendDue')}
            </span>
            <span className="flex items-center gap-1">
              {t('calendar.legendStudied')}
              {HEAT.slice(1).map((tone, index) => (
                <span key={tone} className={`h-2 w-3 rounded-sm ${tone}`}>
                  <span className="sr-only">{index + 1}</span>
                </span>
              ))}
            </span>
            <span className="ms-auto">
              {t('calendar.totals', {
                due: month.data?.totals.due ?? 0,
                reviewed: month.data?.totals.reviewed ?? 0,
              })}
            </span>
          </div>
        </div>

        {/* Day detail: what was studied, and what is left */}
        <aside className="w-full shrink-0 overflow-y-auto border-t border-line p-3 lg:w-96 lg:border-s lg:border-t-0 lg:p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-zinc-100">
              {dayLabel}
            </h2>
            <span className="text-[10px] tabular-nums text-zinc-500">
              {selectedDay?.reviewed
                ? (selectedDay.durationMs ?? 0) > 0
                  ? t('calendar.dayRecap', {
                      studied: selectedDay.reviewed,
                      time: formatDuration(selectedDay.durationMs ?? 0),
                    })
                  : t('calendar.dayRecapNoTime', {
                      studied: selectedDay.reviewed,
                    })
                : t('calendar.dayNothingStudied')}
            </span>
          </div>

          {detail.isLoading && (
            <p className="mt-3 text-[11px] text-zinc-600">
              {t('common.loading')}
            </p>
          )}

          {!detail.isLoading && studied.length === 0 && due.length === 0 && (
            <div className="mt-3 rounded-xl border border-dashed border-line px-3 py-6 text-center">
              <IconCalendar className="mx-auto h-5 w-5 text-zinc-600" />
              <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                {t('calendar.dayEmpty')}
              </p>
            </div>
          )}

          {studied.length > 0 && (
            <section className="mt-4">
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {t('calendar.studiedTitle')}
              </h3>
              <ul className="mt-2 space-y-2">
                {studied.map((topic) => (
                  <li
                    key={topic.workspaceId}
                    className="rounded-xl border border-line bg-surface p-3"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="min-w-0 truncate text-[12px] text-zinc-200">
                        {topic.workspaceName}
                      </p>
                      <span className="shrink-0 text-[10px] tabular-nums text-zinc-500">
                        {(topic.durationMs ?? 0) > 0
                          ? t('calendar.topicRecap', {
                              studied: topic.reviewed,
                              time: formatDuration(topic.durationMs),
                            })
                          : String(topic.reviewed)}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {[1, 2, 3, 4].map((rating) => {
                        const count =
                          topic.ratings[
                            RATING_LABEL[rating] as
                              'again' | 'hard' | 'good' | 'easy'
                          ];
                        if (!count) return null;
                        return (
                          <span
                            key={rating}
                            className={`rounded px-1.5 py-0.5 text-[9px] font-medium tabular-nums ${RATING_TONE[rating]}`}
                          >
                            {count} {RATING_LABEL[rating]}
                          </span>
                        );
                      })}
                    </div>

                    {topic.cards.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {topic.cards.slice(0, 6).map((card) => (
                          <li
                            key={`${card.cardId}-${card.reviewedAt}`}
                            className="flex items-start gap-1.5 text-[11px] leading-snug text-zinc-400"
                          >
                            <span
                              aria-hidden
                              className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                                RATING_TONE[card.rating]?.split(' ')[0] ??
                                'bg-zinc-600'
                              }`}
                            />
                            <span dir="auto" className="min-w-0 line-clamp-2">
                              {card.front}
                            </span>
                          </li>
                        ))}
                        {topic.cards.length > 6 && (
                          <li className="ps-3 text-[10px] text-zinc-600">
                            {t('calendar.moreCards', {
                              count: topic.cards.length - 6,
                            })}
                          </li>
                        )}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {due.length > 0 && (
            <section className="mt-4">
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {t('calendar.dueTitle')}
              </h3>
              <ul className="mt-2 space-y-1.5">
                {due.map((topic) => (
                  <li
                    key={topic.workspaceId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[12px] text-zinc-200">
                        {topic.workspaceName}
                      </p>
                      <p className="text-[10px] tabular-nums text-amber-300/90">
                        {t('calendar.dueCount', { count: topic.due })}
                      </p>
                    </div>
                    <button
                      onClick={() => onOpenReview(topic.workspaceId)}
                      className="shrink-0 rounded-lg bg-nexus-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-nexus-500"
                    >
                      {t('calendar.review')}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
