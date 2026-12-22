import { z } from 'zod';

/**
 * Session lengths a learner can ask the tutor to plan for. Kept small on
 * purpose: the plan uses the choice to decide how many cards and weak-spot
 * questions fit, and every option is short enough to start without a ritual.
 */
export const TUTOR_SESSION_MINUTES = [5, 10, 15, 25, 40] as const;
export type TutorSessionMinutes = (typeof TUTOR_SESSION_MINUTES)[number];

export const tutorSessionMinutesSchema = z
  .number()
  .int()
  .refine(
    (value): value is TutorSessionMinutes =>
      (TUTOR_SESSION_MINUTES as readonly number[]).includes(value),
    { message: 'Choose 5, 10, 15, 25 or 40 minutes' },
  );

export const tutorFeelingSchema = z.enum([
  'too_easy',
  'just_right',
  'too_hard',
  'not_useful',
]);
export type TutorFeeling = z.infer<typeof tutorFeelingSchema>;

export const tutorFactorKeySchema = z.enum([
  'weak_spots',
  'due_cards',
  'recent_lapses',
  'goal',
]);
export type TutorFactorKey = z.infer<typeof tutorFactorKeySchema>;

/**
 * One reason the planner ranked this topic where it did. `points` is the
 * actual contribution to the ordering, so "why this?" can show the real
 * arithmetic rather than a post-hoc story.
 */
export const tutorPlanFactorSchema = z.object({
  key: tutorFactorKeySchema,
  label: z.string(),
  detail: z.string(),
  points: z.number().int(),
});
export type TutorPlanFactor = z.infer<typeof tutorPlanFactorSchema>;

export const tutorPlanItemSchema = z.object({
  workspaceId: z.string().uuid(),
  workspaceName: z.string(),
  /** The caller's own goal for this topic, if they set one. */
  goal: z.string().nullable(),
  /** Estimated time for the planned activities. */
  minutes: z.number().int().positive(),
  /** How many due cards this session should include. */
  cards: z.number().int().nonnegative(),
  /** How many checkable weak-spot questions this session should include. */
  questions: z.number().int().nonnegative(),
  /** Ordering score; the sum of `factors[].points`. */
  score: z.number().int().nonnegative(),
  /** One sentence the learner sees above the Start button. */
  reason: z.string(),
  factors: z.array(tutorPlanFactorSchema),
});
export type TutorPlanItem = z.infer<typeof tutorPlanItemSchema>;

export const tutorTodaySchema = z.object({
  generatedAt: z.string(),
  sessionMinutes: tutorSessionMinutesSchema,
  items: z.array(tutorPlanItemSchema).max(2),
  /** Set only when something with work was postponed and nothing is left to suggest. */
  pausedUntil: z.string().nullable(),
});
export type TutorToday = z.infer<typeof tutorTodaySchema>;

export const setSessionMinutesInputSchema = z.object({
  minutes: tutorSessionMinutesSchema,
});

export const tutorGoalInputSchema = z.object({
  workspaceId: z.string().uuid(),
});

export const setTutorGoalInputSchema = z.object({
  workspaceId: z.string().uuid(),
  /** An empty string or null clears the goal. */
  goal: z.string().trim().max(280).nullable(),
});

export const tutorGoalSchema = z.object({
  goal: z.string().nullable(),
});
export type TutorGoal = z.infer<typeof tutorGoalSchema>;

export const tutorNotNowInputSchema = z.object({
  workspaceId: z.string().uuid(),
});

export const tutorSnoozeResultSchema = z.object({
  pausedUntil: z.string(),
});
export type TutorSnoozeResult = z.infer<typeof tutorSnoozeResultSchema>;

export const tutorFeedbackInputSchema = z.object({
  workspaceId: z.string().uuid(),
  feeling: tutorFeelingSchema,
  cardsReviewed: z.number().int().min(0).max(100).default(0),
  questionsAnswered: z.number().int().min(0).max(100).default(0),
});
export type TutorFeedbackInput = z.infer<typeof tutorFeedbackInputSchema>;

/**
 * Proactive presence preferences (phase 15c). Per learner, like session length:
 * a quiet in-app/bell suggestion is prepared on a schedule but never starts a
 * session or opens a modal. Quiet hours are minutes from local midnight in the
 * learner's IANA timezone; equal start and end turn quiet hours off.
 */
export const PROACTIVE_DEFAULTS = {
  enabled: true,
  dailyCap: 1,
  quietStartMinute: 22 * 60,
  quietEndMinute: 8 * 60,
  timezone: 'UTC',
} as const;

export const tutorProactiveSettingsSchema = z.object({
  enabled: z.boolean(),
  /** Maximum proactive prompts per local day (1–3). */
  dailyCap: z.number().int().min(1).max(3),
  quietStartMinute: z.number().int().min(0).max(1439),
  quietEndMinute: z.number().int().min(0).max(1439),
  /** IANA timezone used to interpret quiet hours and the daily cap. */
  timezone: z.string().min(1).max(80),
});
export type TutorProactiveSettings = z.infer<
  typeof tutorProactiveSettingsSchema
>;

export const tutorProactiveSkipReasonSchema = z.enum([
  'disabled',
  'quiet_hours',
  'daily_cap',
  'cooldown',
  'snoozed',
  'no_plan',
]);
export type TutorProactiveSkipReason = z.infer<
  typeof tutorProactiveSkipReasonSchema
>;

export const tutorProactiveCheckResultSchema = z.object({
  delivered: z.boolean(),
  reason: z.enum([
    'delivered',
    'disabled',
    'quiet_hours',
    'daily_cap',
    'cooldown',
    'snoozed',
    'no_plan',
  ]),
  /** The topic a delivered suggestion points at. */
  workspaceId: z.string().uuid().nullable().optional(),
  title: z.string().nullable().optional(),
});
export type TutorProactiveCheckResult = z.infer<
  typeof tutorProactiveCheckResultSchema
>;

export const tutorPlanStartedInputSchema = z.object({
  workspaceId: z.string().uuid(),
  cards: z.number().int().min(0).max(100),
  questions: z.number().int().min(0).max(100),
  minutes: z.number().int().min(1).max(120),
});
export type TutorPlanStartedInput = z.infer<typeof tutorPlanStartedInputSchema>;

/** Local outcome counts (no third-party analytics). */
export const tutorOutcomesSchema = z.object({
  days: z.number().int().positive(),
  promptsDelivered: z.number().int().nonnegative(),
  plansStarted: z.number().int().nonnegative(),
  sessionsCompleted: z.number().int().nonnegative(),
  nextDayReturns: z.number().int().nonnegative(),
});
export type TutorOutcomes = z.infer<typeof tutorOutcomesSchema>;
