import { useEffect, useMemo, useState } from 'react';

import { useTranslation } from '../../i18n';
import { ProviderSetup } from '../onboarding/ProviderSetup';
import { trpc } from '../../platform/trpc';
import { NexusLockup } from '../../components/NexusLockup';
import { toIsoDate, upcomingDays } from '../study/calendar-grid';

interface Props {
  onOpenTopic: (topicId: string) => void;
  /** Open a topic's Practice dashboard, where "Study now" lives. */
  onStudyTopic: (topicId: string) => void;
  onOpenTopics: () => void;
  onCreateTopic: () => void;
  onOpenCalendar: () => void;
}

function relativeTime(iso: string | null): string {
  if (!iso) return 'no activity yet';
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

/**
 * Universal dashboard: everything the learner is working on, across topics.
 * The portal opens here instead of an empty chat.
 */
export function HomePage({
  onOpenTopic,
  onStudyTopic,
  onOpenTopics,
  onCreateTopic,
  onOpenCalendar,
}: Props) {
  const { t } = useTranslation();
  const overview = trpc.dashboard.overview.useQuery(undefined);
  const data = overview.data;

  // First run: an instance with no usable provider cannot answer anything, so
  // Home says so once and offers the setup instead of waiting for the first
  // failed question. Only the owner can fix it, so only the owner sees it.
  const connections = trpc.settings.connections.useQuery(undefined);
  const permissions = trpc.settings.permissions.useQuery(undefined);
  const [setupOpen, setSetupOpen] = useState(false);
  const needsSetup =
    connections.isSuccess &&
    connections.data.roles.every((role) => !role.ready) &&
    permissions.data?.canEditInstance === true;

  // Next seven days of due cards (issue #138): "due now" is one number, this
  // shows whether tomorrow is worse.
  const today = useMemo(() => new Date(), []);
  const weekDays = useMemo(() => upcomingDays(today, 7), [today]);
  const timeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return 'UTC';
    }
  }, []);
  const week = trpc.calendar.month.useQuery({
    from: weekDays[0] ?? toIsoDate(today),
    to: weekDays[6] ?? toIsoDate(today),
    timeZone,
  });
  const weekDaysData = week.data?.days ?? [];
  const locale =
    typeof navigator === 'undefined' ? 'en' : navigator.language || 'en';
  const weekdayShort = (date: string) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(
      new Date(`${date}T00:00:00`),
    );

  const due = data?.totals.dueCards ?? 0;
  const weak = data?.totals.weakSpots ?? 0;
  const threadsWithWork = (data?.topics ?? []).filter(
    (topic) => topic.dueCount > 0 || topic.weakSpots > 0,
  );
  // Where to start: the thread with the most waiting (weak spots count double
  // because they are the material this topic keeps getting wrong).
  const nextThread = [...threadsWithWork].sort(
    (a, b) => b.dueCount + b.weakSpots * 2 - (a.dueCount + a.weakSpots * 2),
  )[0];
  const sources = data?.totals.documents ?? 0;
  const reviewsToday = data?.totals.reviewsToday ?? 0;
  // ~25 s a card is what a review actually costs once the answer is recalled;
  // shown as a rounded range, never as a false-precision number.
  const minutes = Math.max(1, Math.round((due * 25) / 60));

  const words = data?.totals.wordsIngested ?? 0;
  const dailyGoal = data?.totals.dailyGoal ?? 20;
  const streakDays = data?.totals.streakDays ?? 0;
  const streakGraceUsed = data?.totals.streakGraceUsed ?? false;
  const goalPct = Math.min(
    100,
    Math.round((reviewsToday / Math.max(1, dailyGoal)) * 100),
  );
  // The topic the learner touched most recently, used as the "continue" action
  // when nothing is due (creating a new topic is not the next step then).
  const recentTopic = data?.topics[0];

  // ⌘⇧S from anywhere on Home: start the suggested thread, or continue the most
  // recent one when nothing is waiting.
  useEffect(() => {
    const onStudyNow = () => {
      if (nextThread) onStudyTopic(nextThread.id);
      else if (recentTopic) onOpenTopic(recentTopic.id);
    };
    window.addEventListener('nexus:study-now', onStudyNow);
    return () => window.removeEventListener('nexus:study-now', onStudyNow);
  }, [nextThread, recentTopic, onStudyTopic, onOpenTopic]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl px-5 py-8 md:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            {/* The lockup from the README and brand kit, inlined so it follows
                the theme: the wordmark is currentColor, the mark keeps the accent. */}
            <NexusLockup
              title="Nexus"
              className="mb-4 h-9 w-auto text-zinc-100 sm:h-10"
            />
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
              {t('home.title')}
            </h1>
          </div>
          <button
            onClick={onCreateTopic}
            className="rounded-xl bg-nexus-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500"
          >
            + {t('home.newTopic')}
          </button>
        </header>

        {needsSetup && (
          <section
            aria-label="Provider setup"
            className="mt-6 rounded-xl border border-amber-800/60 bg-amber-950/25 px-4 py-3"
          >
            <p className="text-[13px] font-medium text-amber-200">
              Nexus is not connected to a provider yet
            </p>
            <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-amber-200/80">
              Answers and source indexing both need an endpoint. It takes three
              steps: choose a provider, paste its key (a local server needs
              none), then verify.
            </p>
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="mt-2 rounded-lg bg-amber-500 px-3 py-1.5 text-[12px] font-semibold text-amber-950 transition-colors hover:bg-amber-400"
            >
              Set up a provider
            </button>
          </section>
        )}

        {setupOpen && (
          <ProviderSetup
            onClose={() => {
              setSetupOpen(false);
              void connections.refetch();
            }}
          />
        )}

        {/* Today: one sentence that says what to do, one action that does it. */}
        <section className="mt-8" aria-label={t('home.today')}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
            {t('home.today')}
          </p>
          <p className="mt-1.5 max-w-3xl text-xl font-medium leading-snug tracking-tight text-zinc-200 sm:text-2xl">
            {due > 0 || weak > 0 ? (
              <>
                {due > 0 && (
                  <>
                    {due} card{due === 1 ? '' : 's'}
                  </>
                )}
                {due > 0 && weak > 0 && ' and '}
                {weak > 0 && (
                  <>
                    {weak} weak-spot question{weak === 1 ? '' : 's'}
                  </>
                )}{' '}
                waiting across {threadsWithWork.length} thread
                {threadsWithWork.length === 1 ? '' : 's'}
                {due > 0 && (
                  <>
                    {' '}
                    — <span className="text-nexus-300">≈ {minutes} min</span>
                  </>
                )}
                .
              </>
            ) : (data?.topics.length ?? 0) > 0 ? (
              t('home.planClear', {
                sources: `${sources} source${sources === 1 ? '' : 's'}`,
                threads: `${data?.topics.length ?? 0} thread${
                  (data?.topics.length ?? 0) === 1 ? '' : 's'
                }`,
              })
            ) : (
              t('home.planEmpty')
            )}
          </p>
          <p className="mt-1.5 text-[13px] text-zinc-500">
            {(data?.topics.length ?? 0) === 0
              ? t('home.planEmptyHint')
              : reviewsToday > 0
                ? t('home.planReviewed', { count: reviewsToday })
                : t('home.planHint')}
          </p>
          {(data?.topics.length ?? 0) > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <div
                  className="h-1.5 w-40 overflow-hidden rounded-full bg-zinc-800"
                  role="img"
                  aria-label={`Daily goal: ${reviewsToday} of ${dailyGoal} reviews`}
                >
                  <div
                    className={`h-full rounded-full transition-[width] ${
                      reviewsToday >= dailyGoal
                        ? 'bg-emerald-400/80'
                        : 'bg-nexus-500/80'
                    }`}
                    style={{ width: `${goalPct}%` }}
                  />
                </div>
                <span className="text-[11px] tabular-nums text-zinc-500">
                  {reviewsToday} of {dailyGoal} reviews today
                </span>
              </div>
              {streakDays > 0 && (
                <span
                  title={
                    reviewsToday === 0
                      ? 'Review one card today to keep the streak'
                      : streakGraceUsed
                        ? 'Consecutive days with a review; one missed day was bridged'
                        : 'Consecutive days with a review'
                  }
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    reviewsToday === 0
                      ? 'border-amber-800/60 bg-amber-950/30 text-amber-300'
                      : 'border-nexus-800 bg-nexus-600/15 text-nexus-200'
                  }`}
                >
                  {streakDays}-day streak
                  {reviewsToday === 0 ? ' · at risk' : ''}
                  {streakGraceUsed ? ' · grace used' : ''}
                </span>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {nextThread ? (
              <button
                onClick={() => onStudyTopic(nextThread.id)}
                className="max-w-[22rem] truncate rounded-xl bg-nexus-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500"
                title={`Study now in ${nextThread.name}`}
              >
                Study now: {nextThread.name}
              </button>
            ) : recentTopic ? (
              <button
                onClick={() => onOpenTopic(recentTopic.id)}
                className="max-w-[18rem] truncate rounded-xl bg-nexus-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500"
                title={recentTopic.name}
              >
                Continue: {recentTopic.name}
              </button>
            ) : (
              <button
                onClick={onCreateTopic}
                className="rounded-xl bg-nexus-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500"
              >
                {t('home.createTopic')}
              </button>
            )}
            <button
              onClick={onOpenCalendar}
              className="rounded-xl border border-line px-4 py-2 text-sm text-zinc-300 transition-colors hover:bg-surface-hover"
            >
              {t('calendar.title')}
            </button>
            <button
              onClick={onOpenTopics}
              className="rounded-xl px-3 py-2 text-sm text-zinc-500 transition-colors hover:text-zinc-200"
            >
              {t('home.allThreads')} →
            </button>
          </div>
        </section>

        {overview.isLoading && (
          <p className="mt-8 text-sm text-zinc-500">{t('home.loading')}</p>
        )}

        {/* The week, as a strip of pearls rather than seven little cards. */}
        {week.data && (
          <section className="mt-7">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {weekDays.map((date) => {
                const day = weekDaysData.find((entry) => entry.date === date);
                const isToday = date === toIsoDate(new Date());
                const count = day?.due ?? 0;
                return (
                  <button
                    key={date}
                    onClick={onOpenCalendar}
                    // The name is the button's own content: a screen-reader-only
                    // date and count followed by the visible weekday and day.
                    // An aria-label would have to contain the visible text
                    // verbatim to pass the label-in-name rule.
                    className={`flex min-w-[3.2rem] flex-col items-center gap-1 rounded-lg px-2 py-1.5 transition-colors ${
                      isToday ? 'bg-nexus-600/15' : 'hover:bg-surface-hover'
                    }`}
                  >
                    <span className="sr-only">
                      {date}: {count} {t('calendar.legendDue')}
                    </span>
                    <span className="text-[9px] uppercase tracking-wide text-zinc-600">
                      {weekdayShort(date)}
                    </span>
                    <span
                      className={`text-[13px] font-semibold tabular-nums ${
                        isToday ? 'text-nexus-200' : 'text-zinc-300'
                      }`}
                    >
                      {Number(date.slice(8, 10))}
                    </span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        count > 0 ? 'bg-amber-400' : 'bg-zinc-800'
                      }`}
                      title={
                        count > 0
                          ? `${count} ${t('calendar.legendDue')}`
                          : undefined
                      }
                    />
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Threads: a continuation, not a grid of tiles. */}
        {(data?.topics.length ?? 0) > 0 && (
          <section className="mt-9" aria-label={t('home.threads')}>
            <div className="flex items-baseline justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                {t('home.threads')}
              </h2>
              <button
                onClick={onOpenTopics}
                className="text-[11px] text-zinc-500 transition-colors hover:text-zinc-300"
              >
                {t('home.allThreads')} →
              </button>
            </div>

            <ul className="relative mt-3">
              {/* One line runs through every thread: the point is that study is
                  a continuation, so the list is a spine and each topic a bead. */}
              <span
                aria-hidden
                className="absolute inset-y-2 start-[7px] w-px bg-gradient-to-b from-transparent via-line to-transparent"
              />
              {(data?.topics ?? []).slice(0, 8).map((topic) => {
                const active = topic.dueCount > 0 || topic.weakSpots > 0;
                return (
                  <li
                    key={topic.id}
                    className="group relative flex items-center gap-2 ps-7"
                  >
                    <button
                      onClick={() => onOpenTopic(topic.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2.5 text-start transition-colors hover:bg-surface-hover"
                    >
                      <span
                        aria-hidden
                        className={`absolute start-[1px] top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full border-2 transition-colors ${
                          active
                            ? 'border-amber-400/80 bg-amber-400/30'
                            : 'border-zinc-700 bg-rail'
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-zinc-100">
                          {topic.name}
                        </span>
                        <span className="block truncate text-[11px] text-zinc-500">
                          {topic.documentCount} source
                          {topic.documentCount === 1 ? '' : 's'} ·{' '}
                          {relativeTime(topic.lastActivityAt)}
                          {topic.processingCount > 0
                            ? ` · ${topic.processingCount} processing`
                            : ''}
                        </span>
                      </span>
                      {active ? (
                        <span className="flex shrink-0 items-center gap-1.5">
                          {topic.weakSpots > 0 && (
                            <span
                              title={`${topic.weakSpots} weak-spot question${topic.weakSpots === 1 ? '' : 's'}`}
                              className="rounded-full bg-nexus-600/15 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-nexus-300"
                            >
                              {topic.weakSpots} weak
                            </span>
                          )}
                          {topic.dueCount > 0 && (
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-amber-300">
                              {topic.dueCount} due
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="shrink-0 text-[10px] text-zinc-500">
                          quiet
                        </span>
                      )}
                      <span
                        aria-hidden
                        className="shrink-0 text-[11px] text-zinc-600 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-300"
                      >
                        →
                      </span>
                    </button>
                    {active && (
                      <button
                        type="button"
                        onClick={() => onStudyTopic(topic.id)}
                        aria-label={`Study ${topic.name}`}
                        className="shrink-0 rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover hover:text-zinc-100"
                      >
                        Study
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {words > 0 && (
              <p className="ms-7 mt-2 text-[11px] text-zinc-600">
                {words.toLocaleString()} words woven across your threads.
              </p>
            )}
          </section>
        )}

        {(data?.recentDocuments.length ?? 0) > 0 && (
          <section className="mt-8 pb-8">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              Recently added
            </h2>
            <ul className="mt-2 divide-y divide-zinc-800/70 rounded-2xl border border-zinc-800">
              {data?.recentDocuments.map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center gap-3 px-4 py-2.5"
                >
                  <span className="text-[10px] uppercase text-zinc-600">
                    {doc.fileType ?? 'file'}
                  </span>
                  <button
                    onClick={() => onOpenTopic(doc.workspaceId)}
                    className="min-w-0 flex-1 truncate text-left text-sm text-zinc-300 hover:text-white"
                  >
                    {doc.title}
                  </button>
                  <span className="shrink-0 text-[11px] text-zinc-600">
                    {doc.workspaceName}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] uppercase ${
                      doc.status === 'ready'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : doc.status === 'failed'
                          ? 'bg-red-500/15 text-red-400'
                          : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {doc.status}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
