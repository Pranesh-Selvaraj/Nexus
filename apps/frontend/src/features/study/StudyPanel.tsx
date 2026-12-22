import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

import { useToast } from '../../components/Toast';
import { trpc } from '../../platform/trpc';
import { useReviewSync } from './hooks/useReviewSync';

import { Artifacts } from './Artifacts';
import { Dashboard } from './Dashboard';
import { Decks } from './Decks';
import { Notes } from './Notes';
import { Quizzes, QuizRunner } from './Quizzes';
import { TeachBack } from './TeachBack';
import { MixedSession } from './MixedSession';
import { ReviewSession } from './ReviewSession';
import type { TutorSessionSpec } from './study-intent';

interface Props {
  workspaceId: string;
  initialTab?: Tab;
  /** Deep link from a chat answer's "Quiz me": open this quiz in the runner. */
  initialQuizId?: string | null;
  /** "Study now" from Home: begin the session on mount, once. */
  autoStart?: boolean;
  /** A tutor plan from Home: run exactly this many cards and questions. */
  autoTutor?: TutorSessionSpec | null;
  /** Return to Home after a plan session. */
  onOpenHome?: () => void;
}

type Tab =
  | 'dashboard'
  | 'review'
  | 'decks'
  | 'quizzes'
  | 'teachback'
  | 'artifacts'
  | 'notes';

const TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'review', label: 'Review' },
  { id: 'decks', label: 'Decks' },
  { id: 'quizzes', label: 'Quizzes' },
  { id: 'teachback', label: 'Teach-back' },
  { id: 'artifacts', label: 'Artifacts' },
  { id: 'notes', label: 'Notes' },
];

/** Study loop: dashboard, flashcard review (FSRS), decks and notes. */
export function StudyPanel({
  workspaceId,
  initialTab,
  initialQuizId,
  autoStart = false,
  autoTutor = null,
  onOpenHome,
}: Props) {
  const [tab, setTab] = useState<Tab>(initialTab ?? 'dashboard');
  const [reviewDeckId, setReviewDeckId] = useState<string | null>(null);
  const [activeQuizId, setActiveQuizId] = useState<string | null>(
    initialQuizId ?? null,
  );
  // After a "Study now" quiz, go straight into the due cards.
  const [afterQuizReview, setAfterQuizReview] = useState(false);
  // Cards and weak-spot questions interleaved in one run.
  const [mixed, setMixed] = useState(false);
  // A tutor-plan run: the exact counts promised on Home. Arriving from Home's
  // Start button mounts the panel with the spec, so the session is open on the
  // first render without a state-setting effect.
  const [tutorSpec, setTutorSpec] = useState<TutorSessionSpec | null>(
    autoTutor,
  );
  const sessionOpen = mixed || tutorSpec != null;
  const utils = trpc.useUtils();
  const toast = useToast();
  const practise = trpc.quiz.practise.useMutation({
    onError: (err) =>
      toast.push({ kind: 'error', message: `Could not start: ${err.message}` }),
  });
  const { online, pending } = useReviewSync(workspaceId);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  /** WAI-ARIA tab pattern: ←/→ move and select, Home/End jump to the ends. */
  function onTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const ids = TABS.map((item) => item.id);
    let next = -1;
    if (event.key === 'ArrowRight') next = (index + 1) % ids.length;
    else if (event.key === 'ArrowLeft')
      next = (index - 1 + ids.length) % ids.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = ids.length - 1;
    if (next === -1) return;
    event.preventDefault();
    const id = ids[next]!;
    setMixed(false);
    setTab(id);
    tabRefs.current[id]?.focus();
  }

  // A tab click while a mixed or tutor session is running leaves the session:
  // the tab row is still visible, so it must not look dead.
  function chooseTab(id: Tab): void {
    if (sessionOpen) {
      setMixed(false);
      setTutorSpec(null);
      setReviewDeckId(null);
    }
    setTab(id);
  }

  /**
   * "Study now": one button for what to do next. Weak-spot questions first (they
   * are the ones this topic keeps getting wrong), then the due cards. When there
   * are no weak spots it is just the review.
   */
  // ⌘⇧S while Practice is open: same as the dashboard's Study now button.
  useEffect(() => {
    const onStudyNow = () => {
      if (!sessionOpen) void studyNow();
    };
    window.addEventListener('nexus:study-now', onStudyNow);
    return () => window.removeEventListener('nexus:study-now', onStudyNow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionOpen]);

  // Auto-start once per mount: the Home button already said "study now" — or
  // the plan's Start button already promised this exact tutor session.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoStart || autoStarted.current) return;
    autoStarted.current = true;
    // A tutor plan is already open from initial state; only the plain study
    // intent needs to choose a session here.
    if (!autoTutor) void studyNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, autoTutor]);

  async function studyNow(): Promise<void> {
    try {
      const [spots, progress] = await Promise.all([
        utils.quiz.weakSpots.fetch({ workspaceId }),
        utils.study.progress.fetch({ workspaceId }),
      ]);
      const checkable = spots.filter((spot) => spot.kind !== 'short');
      // Both kinds of work: interleave them in one run.
      if (checkable.length > 0 && progress.dueNow > 0) {
        setMixed(true);
        return;
      }
      if (spots.length > 0) {
        const { quizId } = await practise.mutateAsync({
          workspaceId,
          questionIds: spots.map((spot) => spot.questionId),
        });
        setAfterQuizReview(progress.dueNow > 0);
        setActiveQuizId(quizId);
        setTab('quizzes');
        return;
      }
    } catch {
      // Fall through to the cards: a failed quiz build must not block review.
    }
    setAfterQuizReview(false);
    setMixed(false);
    setTab('review');
  }

  return (
    // Still-English panel (translated in 11d): dir="auto" keeps the copy LTR
    // inside an RTL document. Once the copy is Arabic the first strong
    // character flips it to RTL on its own.
    <div dir="auto" className="flex min-h-0 flex-1 flex-col">
      {(!online || pending > 0) && (
        <div
          role="status"
          className="border-b border-amber-900/50 bg-amber-950/25 px-4 py-2 text-center text-[11px] text-amber-300"
        >
          {!online
            ? `Offline — reviews are saved on this device${pending > 0 ? ` (${pending} pending)` : ''} and sync when you reconnect.`
            : `Syncing ${pending} offline review${pending === 1 ? '' : 's'}…`}
        </div>
      )}
      <div
        role="tablist"
        aria-label="Practice"
        className="flex items-center gap-1 overflow-x-auto border-b border-zinc-800 px-3 py-2"
      >
        {TABS.map((item, index) => (
          <button
            key={item.id}
            ref={(element) => {
              tabRefs.current[item.id] = element;
            }}
            id={`study-tab-${item.id}`}
            role="tab"
            aria-selected={!sessionOpen && tab === item.id}
            aria-controls={
              sessionOpen ? 'study-panel-mixed' : `study-panel-${item.id}`
            }
            tabIndex={!sessionOpen && tab === item.id ? 0 : -1}
            onKeyDown={(event) => onTabKeyDown(event, index)}
            onClick={() => chooseTab(item.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              !sessionOpen && tab === item.id
                ? 'bg-nexus-600/20 text-nexus-200 ring-1 ring-nexus-600/40'
                : 'text-zinc-400 hover:bg-zinc-800'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={sessionOpen ? 'study-panel-mixed' : `study-panel-${tab}`}
        aria-label={
          sessionOpen
            ? tutorSpec
              ? 'Tutor session'
              : 'Mixed review'
            : undefined
        }
        aria-labelledby={sessionOpen ? undefined : `study-tab-${tab}`}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto max-w-4xl px-4 py-6 md:px-6">
          {sessionOpen && (
            <MixedSession
              key={tutorSpec ? 'tutor' : 'mixed'}
              workspaceId={workspaceId}
              mode={tutorSpec ? 'tutor' : 'mixed'}
              cardLimit={tutorSpec?.cards ?? 10}
              questionLimit={tutorSpec?.questions}
              onHome={onOpenHome}
              onDone={() => {
                setMixed(false);
                setTutorSpec(null);
                setTab('dashboard');
              }}
            />
          )}
          {!sessionOpen && (
            <>
              {tab === 'dashboard' && (
                <Dashboard
                  workspaceId={workspaceId}
                  studyPending={practise.isPending}
                  onStudyNow={() => void studyNow()}
                  onReview={() => {
                    setReviewDeckId(null);
                    setTab('review');
                  }}
                />
              )}
              {tab === 'review' && (
                <ReviewSession
                  workspaceId={workspaceId}
                  deckId={reviewDeckId}
                  online={online}
                  onDone={() => setTab('dashboard')}
                />
              )}
              {tab === 'decks' && (
                <Decks
                  workspaceId={workspaceId}
                  onReview={(deckId) => {
                    setReviewDeckId(deckId);
                    setTab('review');
                  }}
                />
              )}
              {tab === 'quizzes' &&
                (activeQuizId ? (
                  <QuizRunner
                    key={activeQuizId}
                    quizId={activeQuizId}
                    onExit={() => {
                      setActiveQuizId(null);
                      if (afterQuizReview) {
                        setAfterQuizReview(false);
                        setReviewDeckId(null);
                        setTab('review');
                      }
                    }}
                    onStartQuiz={setActiveQuizId}
                  />
                ) : (
                  <Quizzes
                    workspaceId={workspaceId}
                    onStart={setActiveQuizId}
                  />
                ))}
              {tab === 'teachback' && <TeachBack workspaceId={workspaceId} />}
              {tab === 'artifacts' && <Artifacts workspaceId={workspaceId} />}
              {tab === 'notes' && <Notes workspaceId={workspaceId} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Decks
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Quizzes
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Studio artifacts
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Notes & highlights
// ---------------------------------------------------------------------------
