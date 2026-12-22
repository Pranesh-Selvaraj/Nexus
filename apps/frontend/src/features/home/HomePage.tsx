import { useEffect, useMemo, useRef, useState } from 'react';

import {
  TUTOR_SESSION_MINUTES,
  type TutorPlanItem,
  type TutorSessionMinutes,
  type UserDTO,
} from '@nexus/contracts';

import { useTranslation } from '../../i18n';
import { ProviderSetup } from '../onboarding/ProviderSetup';
import { ComposerSources } from '../chat/ComposerSources';
import { MicControl } from '../voice/MicControl';
import { trpc } from '../../platform/trpc';
import { useChatPreferences } from '../../platform/chat-preferences';
import { IconArrowUp, IconChevronDown } from '../../components/Icons';
import { NexusLockup } from '../../components/NexusLockup';
import { useToast } from '../../components/Toast';
import { toIsoDate, upcomingDays } from '../study/calendar-grid';

interface Props {
  /** The signed-in account, for the time-of-day greeting. */
  user: UserDTO;
  /** Open a topic's chat with this question filled in, not sent. */
  onAskQuestion: (topicId: string, question: string) => void;
  onOpenTopic: (topicId: string) => void;
  /** Open a recent conversation from the dashboard revealed below the hero. */
  onOpenConversation: (conversationId: string) => void;
  /** Open a topic's Practice dashboard, where "Study now" lives. */
  onStudyTopic: (topicId: string) => void;
  /** Open a topic's Practice dashboard without starting a session. */
  onOpenPracticeTopic: (topicId: string) => void;
  /** Start exactly the session the tutor plan promised. */
  onStartTutorSession: (
    topicId: string,
    spec: { cards: number; questions: number; minutes: number },
  ) => void;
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
  user,
  onAskQuestion,
  onOpenTopic,
  onOpenConversation,
  onStudyTopic,
  onOpenPracticeTopic,
  onStartTutorSession,
  onOpenTopics,
  onCreateTopic,
  onOpenCalendar,
}: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const utils = trpc.useUtils();
  const overview = trpc.dashboard.overview.useQuery(undefined);
  const data = overview.data;
  const recentChats = trpc.chat.recent.useQuery(undefined);
  const modelOptions = trpc.chat.modelOptions.useQuery(undefined);
  const voiceConfig = trpc.voice.config.useQuery(undefined);
  const [chatPrefs, setChatPreferences] = useChatPreferences();
  const plan = trpc.tutor.today.useQuery(undefined);
  const planData = plan.data;
  const primary: TutorPlanItem | undefined = planData?.items[0];
  const secondary: TutorPlanItem | undefined = planData?.items[1];
  const [whyOpen, setWhyOpen] = useState(false);
  const setSessionMinutes = trpc.tutor.setSessionMinutes.useMutation({
    onSuccess: () => {
      void utils.tutor.today.invalidate();
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const notNow = trpc.tutor.notNow.useMutation({
    onSuccess: () => {
      setWhyOpen(false);
      void utils.tutor.today.invalidate();
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const resumePlan = trpc.tutor.resume.useMutation({
    onSuccess: () => {
      void utils.tutor.today.invalidate();
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const planStarted = trpc.tutor.planStarted.useMutation();
  const notifications = trpc.notifications.list.useQuery(undefined, {
    refetchInterval: 60_000,
  });
  const markPromptRead = trpc.notifications.markRead.useMutation({
    onSuccess: () => void utils.notifications.list.invalidate(),
  });
  const [dismissedPromptId, setDismissedPromptId] = useState<string | null>(
    null,
  );
  const tutorPrompt =
    notifications.data?.items.find(
      (item) =>
        item.kind === 'tutor' && !item.read && item.id !== dismissedPromptId,
    ) ?? null;

  function startTutorSession(item: TutorPlanItem): void {
    planStarted.mutate({
      workspaceId: item.workspaceId,
      cards: item.cards,
      questions: item.questions,
      minutes: item.minutes,
    });
    onStartTutorSession(item.workspaceId, {
      cards: item.cards,
      questions: item.questions,
      minutes: item.minutes,
    });
  }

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
  const pausedLabel = planData?.pausedUntil
    ? new Intl.DateTimeFormat(locale, {
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(planData.pausedUntil))
    : null;

  // Home's single composer: ask in a topic that has sources, land in its chat
  // with the question still editable. The plan's topic is the default pick.
  const [question, setQuestion] = useState('');
  const [chosenTopicId, setChosenTopicId] = useState<string | null>(null);
  const askRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dashboardRef = useRef<HTMLElement>(null);
  const greetingWord = t(
    today.getHours() < 12
      ? 'home.greetingMorning'
      : today.getHours() < 18
        ? 'home.greetingAfternoon'
        : 'home.greetingEvening',
  );
  const firstName = user.name?.trim().split(/\s+/)[0] ?? '';
  const greeting = `${greetingWord}${firstName ? `, ${firstName}` : ''}.`;
  const askTopics = (data?.topics ?? []).filter(
    (topic) => topic.documentCount > 0,
  );
  const defaultAskTopicId =
    askTopics.find((topic) => topic.id === primary?.workspaceId)?.id ??
    askTopics[0]?.id ??
    '';
  const askTopicId = askTopics.some((topic) => topic.id === chosenTopicId)
    ? chosenTopicId!
    : defaultAskTopicId;
  const providerMissing =
    connections.isSuccess &&
    connections.data.roles.every((role) => !role.ready);
  const models = modelOptions.data?.models ?? [];
  const chosenModel =
    chatPrefs.model && !models.some((model) => model.id === chatPrefs.model)
      ? undefined
      : models.find((model) => model.id === chatPrefs.model);
  const effortValues = chosenModel?.reasoning?.values ?? [];
  const effectiveEffort = effortValues.includes(chatPrefs.reasoningEffort)
    ? chatPrefs.reasoningEffort
    : (chosenModel?.reasoning?.default ?? effortValues[0] ?? '');

  function submitQuestion(): void {
    const trimmed = question.trim();
    if (!trimmed || !askTopicId) return;
    onAskQuestion(askTopicId, trimmed);
    setQuestion('');
  }

  // The Home stage is one viewport tall. The first downward wheel or Down /
  // PageDown key at the top advances straight to the learning dashboard below
  // instead of nudging the page a few pixels. Inputs keep their own keys.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const scrollToDashboard = () => {
      const target = dashboardRef.current;
      if (!target) return;
      const top =
        target.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop;
      const reduced =
        typeof matchMedia === 'function' &&
        matchMedia('(prefers-reduced-motion: reduce)').matches;
      scroller.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
    };
    const atTop = () => scroller.scrollTop <= 2;
    const dashboardOffset = () => {
      const target = dashboardRef.current;
      if (!target) return Number.POSITIVE_INFINITY;
      return (
        target.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop
      );
    };
    const atDashboardStart = () =>
      Math.abs(scroller.scrollTop - dashboardOffset()) <= 2;
    const scrollToHero = () => {
      const reduced =
        typeof matchMedia === 'function' &&
        matchMedia('(prefers-reduced-motion: reduce)').matches;
      scroller.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    };
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      if (event.deltaY > 0 && atTop()) {
        event.preventDefault();
        scrollToDashboard();
      } else if (
        event.deltaY < 0 &&
        scroller.scrollTop > 2 &&
        (atDashboardStart() || scroller.scrollTop <= dashboardOffset() + 2)
      ) {
        // One upward wheel gesture at (or while travelling to) the dashboard
        // returns to the Home hero, mirroring the one-gesture reveal.
        event.preventDefault();
        scrollToHero();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'PageDown') {
        if (!atTop()) return;
        event.preventDefault();
        scrollToDashboard();
      } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
        // One Up / PageUp from the dashboard always returns to the Home hero.
        if (scroller.scrollTop <= 2) return;
        event.preventDefault();
        scrollToHero();
      }
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      scroller.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // ⌘⇧S from anywhere on Home: start the planned session, or fall back to the
  // thread with the most waiting, or continue the most recent topic.
  useEffect(() => {
    const onStudyNow = () => {
      if (primary) {
        onStartTutorSession(primary.workspaceId, {
          cards: primary.cards,
          questions: primary.questions,
          minutes: primary.minutes,
        });
      } else if (nextThread) onStudyTopic(nextThread.id);
      else if (recentTopic) onOpenTopic(recentTopic.id);
    };
    window.addEventListener('nexus:study-now', onStudyNow);
    return () => window.removeEventListener('nexus:study-now', onStudyNow);
  }, [
    primary,
    nextThread,
    recentTopic,
    onStartTutorSession,
    onStudyTopic,
    onOpenTopic,
  ]);

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
      <section className="relative flex min-h-full flex-col items-center justify-center px-4 pb-16 pt-6">
        <div className="flex w-full max-w-[47rem] flex-col items-center">
          {needsSetup && (
            <section
              aria-label="Provider setup"
              className="mb-6 w-full rounded-2xl border border-amber-800/60 bg-amber-950/25 px-4 py-3 text-start"
            >
              <p className="text-[13px] font-medium text-amber-300">
                Nexus is not connected to a provider yet
              </p>
              <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-amber-300/80">
                Answers and source indexing both need an endpoint. It takes
                three steps: choose a provider, paste its key (a local server
                needs none), then verify.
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

          {/* The centered hero: Nexus lockup, greeting, then the one composer. */}
          <NexusLockup
            title="Nexus"
            className="mb-6 h-11 w-auto text-zinc-100 sm:mb-7 sm:h-14"
          />
          <div className="mb-5 text-center">
            <h1 className="text-2xl font-normal leading-8 tracking-tight text-zinc-200">
              {greeting}
            </h1>
            <p className="mt-0.5 text-sm text-zinc-500">{t('home.title')}</p>
          </div>

          {providerMissing ? (
            !needsSetup && (
              <section
                aria-label={t('home.askTitle')}
                className="w-full rounded-3xl border border-dashed border-line bg-surface/40 px-6 py-5 text-center"
              >
                <p className="text-sm text-zinc-400">
                  {t('home.askNoProvider')}
                </p>
              </section>
            )
          ) : data ? (
            askTopics.length > 0 ? (
              <form
                className="w-full"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitQuestion();
                }}
              >
                <div className="rounded-3xl border border-line bg-surface/80 p-2 shadow-[0_6px_24px_-4px_rgba(0,0,0,0.1)] backdrop-blur-sm">
                  <label htmlFor="home-ask" className="sr-only">
                    {t('home.askLabel')}
                  </label>
                  <textarea
                    id="home-ask"
                    ref={askRef}
                    rows={1}
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    onKeyDown={(event) => {
                      if (
                        event.key === 'Enter' &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.preventDefault();
                        submitQuestion();
                      }
                    }}
                    placeholder={t('home.askPlaceholder')}
                    className="max-h-40 w-full resize-none bg-transparent px-4 pb-0.5 pt-2.5 text-[15px] leading-6 text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-0.5">
                    <label className="flex min-w-0 items-center gap-1.5 text-[11px] text-zinc-500">
                      <span className="shrink-0">{t('home.askIn')}</span>
                      <select
                        aria-label={t('home.askIn')}
                        value={askTopicId}
                        onChange={(event) =>
                          setChosenTopicId(event.target.value)
                        }
                        className="max-w-[15rem] truncate rounded-lg bg-transparent px-1.5 py-1 text-xs text-zinc-300 transition-colors hover:bg-surface-hover focus:bg-surface-hover focus:outline-none"
                      >
                        {askTopics.map((topic) => (
                          <option key={topic.id} value={topic.id}>
                            {topic.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
                      {askTopicId && (
                        <ComposerSources
                          workspaceId={askTopicId}
                          disabled={!askTopicId}
                          onAttached={() => {
                            void utils.dashboard.overview.invalidate();
                            void utils.workspace.list.invalidate();
                          }}
                        />
                      )}
                      <MicControl
                        workspaceId={askTopicId}
                        config={voiceConfig.data}
                        disabled={!askTopicId}
                        onTranscript={(text) => {
                          setQuestion(text);
                          requestAnimationFrame(() => askRef.current?.focus());
                        }}
                      />
                      <select
                        aria-label="Model"
                        title="Model"
                        value={chatPrefs.model}
                        onChange={(event) => {
                          const nextModel = event.target.value;
                          const reasoning = models.find(
                            (model) => model.id === nextModel,
                          )?.reasoning;
                          setChatPreferences({
                            model: nextModel,
                            reasoningEffort:
                              reasoning?.default ?? reasoning?.values[0] ?? '',
                          });
                        }}
                        className="max-w-[11rem] truncate rounded-lg bg-transparent px-1.5 py-1 text-xs text-zinc-400 transition-colors hover:bg-surface-hover focus:bg-surface-hover focus:outline-none"
                      >
                        <option value="">Default model</option>
                        {chatPrefs.model &&
                          !models.some(
                            (model) => model.id === chatPrefs.model,
                          ) && (
                            <option value={chatPrefs.model}>
                              {chatPrefs.model}
                            </option>
                          )}
                        {models.map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.label ?? model.id}
                          </option>
                        ))}
                      </select>
                      {effortValues.length > 0 && (
                        <select
                          aria-label="Thinking effort"
                          title="Thinking effort"
                          value={effectiveEffort}
                          onChange={(event) =>
                            setChatPreferences({
                              reasoningEffort: event.target.value,
                            })
                          }
                          className="rounded-lg bg-transparent px-1.5 py-1 text-xs capitalize text-zinc-400 transition-colors hover:bg-surface-hover focus:bg-surface-hover focus:outline-none"
                        >
                          {effortValues.map((value) => (
                            <option key={value} value={value}>
                              {value}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="submit"
                        disabled={!question.trim() || !askTopicId}
                        aria-label={t('home.askSend')}
                        title={t('home.askSend')}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-950 transition-[opacity,background-color] hover:opacity-90 disabled:cursor-not-allowed disabled:bg-surface-hover disabled:text-zinc-500"
                      >
                        <IconArrowUp className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
                {!question && (
                  <div className="mx-auto mt-4 w-full max-w-[39.5rem] text-start">
                    <p className="mb-1 text-xs text-zinc-500">
                      {t('home.suggested')}
                    </p>
                    <div className="flex flex-col">
                      {[
                        {
                          title: t('home.suggestSummary'),
                          hint: t('home.suggestSummaryHint'),
                        },
                        {
                          title: t('home.suggestExplain'),
                          hint: t('home.suggestExplainHint'),
                        },
                        {
                          title: t('home.suggestPractice'),
                          hint: t('home.suggestPracticeHint'),
                        },
                      ].map((suggestion) => (
                        <button
                          key={suggestion.title}
                          type="button"
                          onClick={() => {
                            setQuestion(suggestion.title);
                            requestAnimationFrame(() =>
                              askRef.current?.focus(),
                            );
                          }}
                          className="-mx-2 rounded-lg px-2 py-2 text-start transition-colors hover:bg-surface-hover"
                        >
                          <span className="block text-sm leading-5 text-zinc-200">
                            {suggestion.title}
                          </span>
                          <span className="block text-xs leading-5 text-zinc-500">
                            {suggestion.hint}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </form>
            ) : (
              <section
                aria-label={t('home.askTitle')}
                className="w-full rounded-3xl border border-dashed border-line bg-surface/40 px-6 py-6 text-center"
              >
                <p className="text-sm text-zinc-400">
                  {(data.topics.length ?? 0) === 0
                    ? t('home.askNoTopics')
                    : t('home.askNoSources')}
                </p>
                <button
                  type="button"
                  onClick={
                    (data.topics.length ?? 0) === 0
                      ? onCreateTopic
                      : onOpenTopics
                  }
                  className="mt-3 rounded-xl border border-line px-4 py-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-surface-hover hover:text-zinc-100"
                >
                  {(data.topics.length ?? 0) === 0
                    ? t('home.createTopic')
                    : t('home.openTopics')}
                </button>
              </section>
            )
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => {
            const target = dashboardRef.current;
            const scroller = scrollRef.current;
            if (!target || !scroller) return;
            const top =
              target.getBoundingClientRect().top -
              scroller.getBoundingClientRect().top +
              scroller.scrollTop;
            const reduced =
              typeof matchMedia === 'function' &&
              matchMedia('(prefers-reduced-motion: reduce)').matches;
            scroller.scrollTo({
              top,
              behavior: reduced ? 'auto' : 'smooth',
            });
          }}
          className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-200"
        >
          {t('home.scrollDashboard')}
          <IconChevronDown className="h-3.5 w-3.5" />
        </button>
      </section>

      <section
        ref={dashboardRef}
        id="home-dashboard"
        className="mx-auto min-h-full w-full max-w-6xl px-5 pb-12 pt-2 md:px-8"
      >
        {tutorPrompt && (
          <section
            aria-label={t('home.proactiveLabel')}
            className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-nexus-700/40 bg-nexus-600/5 px-4 py-3"
          >
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-nexus-300">
                {t('home.proactiveLabel')}
              </p>
              <p className="mt-0.5 text-sm font-medium text-zinc-100">
                {tutorPrompt.title}
              </p>
              {tutorPrompt.body && (
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                  {tutorPrompt.body}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  markPromptRead.mutate({ ids: [tutorPrompt.id] });
                  const match = /^\/topics\/([^/]+)\/practice/.exec(
                    tutorPrompt.href ?? '',
                  );
                  if (match?.[1]) onOpenPracticeTopic(match[1]);
                  else onOpenTopic(match?.[1] ?? tutorPrompt.href ?? '');
                }}
                className="rounded-lg bg-nexus-600 px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-nexus-500"
              >
                {t('home.proactiveOpen')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDismissedPromptId(tutorPrompt.id);
                  markPromptRead.mutate({ ids: [tutorPrompt.id] });
                }}
                className="rounded-lg px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover hover:text-zinc-200"
              >
                {t('home.proactiveDismiss')}
              </button>
            </div>
          </section>
        )}

        {/* Today: the tutor's concrete plan, with the reason and controls. */}
        <section className="mt-0" aria-label={t('home.today')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              {t('home.planTitle')}
            </p>
            {(data?.topics.length ?? 0) > 0 && (
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                {t('home.sessionLength')}
                <select
                  aria-label={t('home.sessionLength')}
                  value={planData?.sessionMinutes ?? 15}
                  disabled={setSessionMinutes.isPending || plan.isLoading}
                  onChange={(event) => {
                    const minutes = Number(event.target.value);
                    if (
                      (TUTOR_SESSION_MINUTES as readonly number[]).includes(
                        minutes,
                      )
                    ) {
                      setSessionMinutes.mutate({
                        minutes: minutes as TutorSessionMinutes,
                      });
                    }
                  }}
                  className="rounded-lg border border-line bg-zinc-950 px-2 py-1 text-[11px] text-zinc-300 focus:border-nexus-500 focus:outline-none disabled:opacity-50"
                >
                  {TUTOR_SESSION_MINUTES.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {minutes} min
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {plan.isLoading && !planData ? (
            <p className="mt-3 text-sm text-zinc-500">
              {t('home.planLoading')}
            </p>
          ) : plan.isError && !planData ? (
            <div className="mt-3 rounded-2xl border border-line bg-surface/50 px-5 py-4">
              <p className="text-sm text-zinc-300">{t('home.planError')}</p>
              <button
                type="button"
                onClick={() => void plan.refetch()}
                className="mt-3 rounded-lg border border-line px-3 py-1.5 text-xs text-zinc-300 transition-colors hover:bg-surface-hover"
              >
                {t('home.planRetry')}
              </button>
            </div>
          ) : primary ? (
            <div className="mt-3 rounded-2xl border border-line bg-surface p-5 shadow-[0_18px_46px_-34px_rgba(15,23,42,0.4)] sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-xl font-medium leading-snug tracking-tight text-zinc-100 sm:text-2xl">
                    {t('home.planStartWith', {
                      topic: primary.workspaceName,
                    })}
                  </h2>
                  {primary.goal && (
                    <p className="mt-1 truncate text-xs text-zinc-500">
                      {t('home.planGoal', { goal: primary.goal })}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  {primary.questions > 0 && (
                    <span className="rounded-full bg-nexus-600/15 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-nexus-300">
                      {primary.questions} weak spot
                      {primary.questions === 1 ? '' : 's'}
                    </span>
                  )}
                  {primary.cards > 0 && (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-amber-300">
                      {primary.cards} card{primary.cards === 1 ? '' : 's'}
                    </span>
                  )}
                  <span className="rounded-full border border-line px-2 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-400">
                    ≈ {primary.minutes} min
                  </span>
                </div>
              </div>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-300">
                {primary.reason}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => startTutorSession(primary)}
                  className="max-w-full truncate rounded-xl bg-nexus-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500"
                >
                  {t('home.startSession')}
                </button>
                <button
                  type="button"
                  aria-expanded={whyOpen}
                  onClick={() => setWhyOpen((open) => !open)}
                  className="rounded-xl border border-line px-4 py-2 text-sm text-zinc-300 transition-colors hover:bg-surface-hover"
                >
                  {t('home.whyThis')}
                </button>
                <button
                  type="button"
                  disabled={notNow.isPending}
                  onClick={() =>
                    notNow.mutate({ workspaceId: primary.workspaceId })
                  }
                  title="Pause this suggestion for two hours"
                  className="rounded-xl px-3 py-2 text-sm text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-300 disabled:opacity-50"
                >
                  {t('home.notNow')}
                </button>
              </div>

              {whyOpen && (
                <div className="mt-4 rounded-xl border border-line bg-surface/50 px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    {t('home.whyThisTitle')}
                  </p>
                  <ul className="mt-2 space-y-2">
                    {primary.factors.map((factor) => (
                      <li
                        key={factor.key}
                        className="flex items-start justify-between gap-4 text-xs"
                      >
                        <span className="min-w-0">
                          <span className="font-medium text-zinc-200">
                            {factor.label}.
                          </span>{' '}
                          <span className="text-zinc-400">{factor.detail}</span>
                        </span>
                        <span className="shrink-0 tabular-nums text-zinc-500">
                          +{factor.points}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-[11px] leading-relaxed text-zinc-600">
                    {t('home.whyThisFootnote')}
                  </p>
                </div>
              )}

              {secondary && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <p className="min-w-0 truncate text-xs text-zinc-500">
                    <span className="text-zinc-400">
                      {t('home.alsoWaiting')}:
                    </span>{' '}
                    {secondary.workspaceName} — {secondary.reason}
                  </p>
                  <button
                    type="button"
                    onClick={() => startTutorSession(secondary)}
                    className="shrink-0 rounded-lg border border-line px-3 py-1 text-xs text-zinc-300 transition-colors hover:bg-surface-hover"
                  >
                    {t('home.start')}
                  </button>
                </div>
              )}
            </div>
          ) : planData?.pausedUntil ? (
            <div className="mt-3 rounded-2xl border border-line bg-surface/50 px-5 py-4">
              <p className="text-lg font-medium text-zinc-200">
                {t('home.pausedTitle')}
              </p>
              <p className="mt-1 text-sm text-zinc-400">
                {t('home.pausedUntil', { time: pausedLabel ?? '' })}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={resumePlan.isPending}
                  onClick={() => resumePlan.mutate()}
                  className="rounded-xl bg-nexus-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500 disabled:opacity-50"
                >
                  {t('home.resumeNow')}
                </button>
                <button
                  type="button"
                  onClick={onOpenCalendar}
                  className="rounded-xl border border-line px-4 py-2 text-sm text-zinc-300 transition-colors hover:bg-surface-hover"
                >
                  {t('calendar.title')}
                </button>
              </div>
            </div>
          ) : nextThread ? (
            // A topic whose only work is short-answer weak spots has no mixed
            // session to plan, so keep the direct Study now fallback.
            <>
              <p className="mt-3 max-w-3xl text-xl font-medium leading-snug tracking-tight text-zinc-200 sm:text-2xl">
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
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => onStudyTopic(nextThread.id)}
                  className="max-w-[22rem] truncate rounded-xl bg-nexus-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500"
                  title={`Study now in ${nextThread.name}`}
                >
                  Study now: {nextThread.name}
                </button>
                <button
                  onClick={onOpenCalendar}
                  className="rounded-xl border border-line px-4 py-2 text-sm text-zinc-300 transition-colors hover:bg-surface-hover"
                >
                  {t('calendar.title')}
                </button>
              </div>
            </>
          ) : (data?.topics.length ?? 0) > 0 ? (
            <>
              <p className="mt-3 max-w-3xl text-xl font-medium leading-snug tracking-tight text-zinc-200 sm:text-2xl">
                {t('home.planClear', {
                  sources: `${sources} source${sources === 1 ? '' : 's'}`,
                  threads: `${data?.topics.length ?? 0} thread${
                    (data?.topics.length ?? 0) === 1 ? '' : 's'
                  }`,
                })}
              </p>
              <p className="mt-1.5 text-[13px] text-zinc-500">
                {reviewsToday > 0
                  ? t('home.planReviewed', { count: reviewsToday })
                  : t('home.planHint')}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {recentTopic && (
                  <button
                    onClick={() => onOpenTopic(recentTopic.id)}
                    className="max-w-[18rem] truncate rounded-xl bg-nexus-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500"
                    title={recentTopic.name}
                  >
                    Continue: {recentTopic.name}
                  </button>
                )}
                <button
                  onClick={onOpenCalendar}
                  className="rounded-xl border border-line px-4 py-2 text-sm text-zinc-300 transition-colors hover:bg-surface-hover"
                >
                  {t('calendar.title')}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-3 max-w-3xl text-xl font-medium leading-snug tracking-tight text-zinc-200 sm:text-2xl">
                {t('home.planEmpty')}
              </p>
              <p className="mt-1.5 text-[13px] text-zinc-500">
                {t('home.planEmptyHint')}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  onClick={onCreateTopic}
                  className="rounded-xl bg-nexus-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-nexus-500"
                >
                  {t('home.createTopic')}
                </button>
                <button
                  onClick={onOpenCalendar}
                  className="rounded-xl border border-line px-4 py-2 text-sm text-zinc-300 transition-colors hover:bg-surface-hover"
                >
                  {t('calendar.title')}
                </button>
              </div>
            </>
          )}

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

        {(recentChats.data?.length ?? 0) > 0 && (
          <section className="mt-9" aria-label={t('home.recentChats')}>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              {t('home.recentChats')}
            </h2>
            <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {(recentChats.data ?? []).slice(0, 6).map((chat) => (
                <li key={chat.id}>
                  <button
                    type="button"
                    onClick={() => onOpenConversation(chat.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-surface-hover"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-zinc-200">
                        {chat.title}
                      </span>
                      <span className="block truncate text-[11px] text-zinc-500">
                        {chat.workspaceName} · {relativeTime(chat.updatedAt)}
                      </span>
                    </span>
                    <span aria-hidden className="text-zinc-500">
                      →
                    </span>
                  </button>
                </li>
              ))}
            </ul>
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
      </section>
    </div>
  );
}
