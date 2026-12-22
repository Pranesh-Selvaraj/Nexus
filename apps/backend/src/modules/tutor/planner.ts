import type {
  TutorFactorKey,
  TutorFeeling,
  TutorPlanFactor,
  TutorPlanItem,
  TutorSessionMinutes,
} from '@nexus/contracts';

/**
 * The pure part of the tutor planner.
 *
 * Signals come from the module's SQL service; everything that decides what to
 * show lives here so it can be tested without a database and explained without
 * an LLM. The weights are deliberately plain integers: `score` is the sum of
 * the factor points the learner can see in "Why this?".
 */

/** One weak-spot question takes longer than a card because it needs reading. */
export const WEAK_SECONDS = 60;
export const CARD_SECONDS = 30;
export const MAX_WEAK_PER_SESSION = 5;
export const MAX_CARDS_PER_SESSION = 50;
/** Feedback older than this no longer changes session size. */
export const FEEDBACK_WINDOW_DAYS = 14;

export const WEIGHTS = {
  // A weak spot is a known failure, not merely work that is due: one is worth
  // more than a handful of scheduled cards, so persistent gaps surface first.
  weakSpot: 20,
  dueCard: 2,
  recentLapse: 3,
  maxLapseSignals: 3,
  goal: 5,
} as const;

export interface PlannerFeedback {
  feeling: TutorFeeling;
  createdAt: Date;
}

export interface PlannerTopic {
  workspaceId: string;
  workspaceName: string;
  goal: string | null;
  /** Cards due for this member, before fitting the session budget. */
  dueCount: number;
  /** Weak-spot questions this member keeps missing that can be checked one by one. */
  checkableWeakSpots: number;
  /** Reviews rated Again in the last seven days. */
  recentLapses: number;
  /** Latest session feedback for this topic, or null. */
  lastFeedback: PlannerFeedback | null;
}

export interface BuildPlanInput {
  topics: readonly PlannerTopic[];
  sessionMinutes: TutorSessionMinutes;
  now?: Date;
  /** One primary plan and at most one alternative. */
  limit?: number;
}

interface FittedLoad {
  cards: number;
  questions: number;
  minutes: number;
  multiplier: number;
  feedbackNote: string | null;
}

const FEEDBACK_LOAD: Record<
  TutorFeeling,
  { multiplier: number; note: string | null }
> = {
  too_hard: {
    multiplier: 0.75,
    note: 'Last session felt hard, so this plan is shorter.',
  },
  too_easy: {
    multiplier: 1.2,
    note: 'Last session felt easy, so this plan is longer.',
  },
  just_right: { multiplier: 1, note: null },
  not_useful: { multiplier: 1, note: null },
};

function plural(count: number, singular: string, pluralForm = `${singular}s`) {
  return count === 1 ? singular : pluralForm;
}

/** Fit the strongest available work into the time budget. Pure and deterministic. */
export function fitSession(
  topic: Pick<PlannerTopic, 'dueCount' | 'checkableWeakSpots' | 'lastFeedback'>,
  sessionMinutes: TutorSessionMinutes,
  now: Date = new Date(),
): FittedLoad {
  const feedbackIsFresh =
    topic.lastFeedback != null &&
    now.getTime() - topic.lastFeedback.createdAt.getTime() <=
      FEEDBACK_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const feedback = feedbackIsFresh
    ? FEEDBACK_LOAD[topic.lastFeedback!.feeling]
    : { multiplier: 1, note: null };

  const budgetSeconds = Math.round(sessionMinutes * 60 * feedback.multiplier);
  const weakAvailable = Math.max(0, Math.floor(topic.checkableWeakSpots));
  const dueAvailable = Math.max(0, Math.floor(topic.dueCount));

  // Weak spots matter more, but the session stays mostly cards so one hard
  // question does not swallow the whole plan. With no cards, use the time for
  // weak spots instead.
  let questions = Math.min(weakAvailable, MAX_WEAK_PER_SESSION);
  if (weakAvailable > 0) {
    const weakShare = Math.max(
      1,
      Math.floor((budgetSeconds * 0.4) / WEAK_SECONDS),
    );
    questions = Math.min(questions, weakShare);
  }

  const cardCapacity = Math.max(
    0,
    Math.floor((budgetSeconds - questions * WEAK_SECONDS) / CARD_SECONDS),
  );
  let cards = Math.max(
    0,
    Math.min(dueAvailable, MAX_CARDS_PER_SESSION, cardCapacity),
  );

  // When there are fewer due cards than the plan has room for, fill the
  // remaining time with more weak-spot questions (up to the cap).
  let remainingSeconds =
    budgetSeconds - questions * WEAK_SECONDS - cards * CARD_SECONDS;
  while (
    remainingSeconds >= WEAK_SECONDS &&
    questions < Math.min(weakAvailable, MAX_WEAK_PER_SESSION)
  ) {
    questions += 1;
    remainingSeconds -= WEAK_SECONDS;
  }

  const usedSeconds = questions * WEAK_SECONDS + cards * CARD_SECONDS;
  // A plan item always needs at least one activity; candidates only reach this
  // function with work available, and every allowed session length has room.
  const minutes = Math.max(1, Math.ceil(usedSeconds / 60));

  // Defensive: if the budget were somehow smaller than a single card, still
  // prefer a card over returning an empty item.
  if (cards === 0 && questions === 0 && dueAvailable > 0) cards = 1;

  return {
    cards,
    questions,
    minutes,
    multiplier: feedback.multiplier,
    feedbackNote: feedback.note,
  };
}

function buildFactors(
  topic: PlannerTopic,
  load: FittedLoad,
): TutorPlanFactor[] {
  const factors: Array<{
    key: TutorFactorKey;
    label: string;
    detail: string;
    points: number;
  }> = [];

  if (load.questions > 0) {
    factors.push({
      key: 'weak_spots',
      label: 'Weak spots',
      detail:
        topic.checkableWeakSpots > load.questions
          ? `${load.questions} of ${topic.checkableWeakSpots} questions you keep missing fit this session.`
          : `${load.questions} ${plural(load.questions, 'question')} you keep missing.`,
      points: load.questions * WEIGHTS.weakSpot,
    });
  }

  if (load.cards > 0) {
    factors.push({
      key: 'due_cards',
      label: 'Due cards',
      detail:
        topic.dueCount > load.cards
          ? `${load.cards} of ${topic.dueCount} due cards fit this session.`
          : `${load.cards} ${plural(load.cards, 'card')} due now.`,
      points: load.cards * WEIGHTS.dueCard,
    });
  }

  if (topic.recentLapses > 0) {
    const counted = Math.min(topic.recentLapses, WEIGHTS.maxLapseSignals);
    factors.push({
      key: 'recent_lapses',
      label: 'Recently missed',
      detail: `${topic.recentLapses} ${plural(topic.recentLapses, 'card')} rated Again in the last 7 days.`,
      points: counted * WEIGHTS.recentLapse,
    });
  }

  if (topic.goal) {
    factors.push({
      key: 'goal',
      label: 'Your goal',
      detail: topic.goal,
      points: WEIGHTS.goal,
    });
  }

  return factors;
}

function buildReason(
  load: FittedLoad,
  totalDue: number,
  totalWeak: number,
): string {
  const parts: string[] = [];
  if (load.questions > 0 && load.cards > 0) {
    parts.push(
      `You keep missing ${load.questions} ${plural(load.questions, 'question')} here, and ${load.cards} ${plural(load.cards, 'card')} ${load.cards === 1 ? 'is' : 'are'} due now.`,
    );
  } else if (load.questions > 0) {
    parts.push(
      totalWeak > load.questions
        ? `${load.questions} of the ${totalWeak} questions you keep missing fit this session.`
        : `You keep missing ${load.questions} ${plural(load.questions, 'question')} here.`,
    );
  } else if (load.cards > 0) {
    parts.push(
      totalDue > load.cards
        ? `${load.cards} of the ${totalDue} cards due now fit this session.`
        : `${load.cards} ${plural(load.cards, 'card')} ${load.cards === 1 ? 'is' : 'are'} due now.`,
    );
  }
  if (load.feedbackNote) parts.push(load.feedbackNote);
  return parts.join(' ');
}

/**
 * Rank topics and build one concrete session per candidate. Only topics with
 * actionable work (due cards or checkable weak spots) produce an item; a goal
 * adds priority but never creates work that does not exist.
 */
export function buildPlan(input: BuildPlanInput): TutorPlanItem[] {
  const now = input.now ?? new Date();
  const limit = input.limit ?? 2;

  const candidates = input.topics
    .map((topic) => {
      const load = fitSession(topic, input.sessionMinutes, now);
      if (load.cards === 0 && load.questions === 0) return null;
      const factors = buildFactors(topic, load);
      const score = factors.reduce((sum, factor) => sum + factor.points, 0);
      const item: TutorPlanItem = {
        workspaceId: topic.workspaceId,
        workspaceName: topic.workspaceName,
        goal: topic.goal,
        minutes: load.minutes,
        cards: load.cards,
        questions: load.questions,
        score,
        reason: buildReason(load, topic.dueCount, topic.checkableWeakSpots),
        factors,
      };
      return item;
    })
    .filter((item): item is TutorPlanItem => item != null);

  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      b.cards + b.questions - (a.cards + a.questions) ||
      a.workspaceName.localeCompare(b.workspaceName) ||
      a.workspaceId.localeCompare(b.workspaceId),
  );

  return candidates.slice(0, Math.max(0, limit));
}
