import { TRPCError } from '@trpc/server';

import {
  setSessionMinutesInputSchema,
  setTutorGoalInputSchema,
  tutorFeedbackInputSchema,
  tutorGoalInputSchema,
  tutorNotNowInputSchema,
  tutorPlanStartedInputSchema,
  tutorProactiveSettingsSchema,
  type TutorGoal,
  type TutorOutcomes,
  type TutorProactiveCheckResult,
  type TutorProactiveSettings,
  type TutorToday,
} from '@nexus/contracts';

import { protectedProcedure, t } from '../../platform/auth/context.js';
import { ApiError } from '../../platform/errors.js';
import {
  getProactiveSettings,
  getTopicGoal,
  setProactiveSettings,
  setSessionMinutes,
  setTopicGoal,
} from '../learner/profile.service.js';
import { assertWorkspaceAccessTrpc } from '../workspaces/access.trpc.js';
import {
  getToday,
  recordSessionFeedback,
  resumePlan,
  snoozeTopic,
} from './today.service.js';
import {
  checkProactiveForUser,
  getTutorOutcomes,
  recordPlanStarted,
} from './proactive.service.js';

/**
 * The tutor's next-move API (phase 15a).
 *
 * Every procedure is scoped to the caller. The topic-level ones check workspace
 * access first, so a goal or pause cannot be written for a topic the caller
 * cannot open — and a shared topic's goal stays personal.
 */
export const tutorRouter = t.router({
  today: protectedProcedure.query(async ({ ctx }): Promise<TutorToday> =>
    getToday(ctx.user.id),
  ),

  setSessionMinutes: protectedProcedure
    .input(setSessionMinutesInputSchema)
    .mutation(
      async ({
        ctx,
        input,
      }): Promise<{ sessionMinutes: (typeof input)['minutes'] }> => ({
        sessionMinutes: await setSessionMinutes(ctx.user.id, input.minutes),
      }),
    ),

  goal: protectedProcedure
    .input(tutorGoalInputSchema)
    .query(async ({ ctx, input }): Promise<TutorGoal> => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId);
      return { goal: await getTopicGoal(ctx.user.id, input.workspaceId) };
    }),

  setGoal: protectedProcedure
    .input(setTutorGoalInputSchema)
    .mutation(async ({ ctx, input }): Promise<TutorGoal> => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId);
      return {
        goal: await setTopicGoal(ctx.user.id, input.workspaceId, input.goal),
      };
    }),

  notNow: protectedProcedure
    .input(tutorNotNowInputSchema)
    .mutation(async ({ ctx, input }) => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId);
      return snoozeTopic(ctx.user.id, input.workspaceId);
    }),

  resume: protectedProcedure.mutation(async ({ ctx }) => {
    await resumePlan(ctx.user.id);
    return { resumed: true };
  }),

  feedback: protectedProcedure
    .input(tutorFeedbackInputSchema)
    .mutation(async ({ ctx, input }) => {
      await assertWorkspaceAccessTrpc(ctx.user.id, input.workspaceId);
      return recordSessionFeedback(ctx.user.id, input);
    }),

  /** Proactive prompt cadence preferences for the caller (phase 15c). */
  proactiveSettings: protectedProcedure.query(
    async ({ ctx }): Promise<TutorProactiveSettings> =>
      getProactiveSettings(ctx.user.id),
  ),

  setProactiveSettings: protectedProcedure
    .input(tutorProactiveSettingsSchema)
    .mutation(async ({ ctx, input }): Promise<TutorProactiveSettings> => {
      try {
        return await setProactiveSettings(ctx.user.id, input);
      } catch (err) {
        if (err instanceof ApiError) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: err.message });
        }
        throw err;
      }
    }),

  /**
   * Run the same proactive check the worker schedule runs, for the caller
   * only. This is how the settings panel's "Check now" previews the cadence
   * without waiting for the next scheduled run.
   */
  proactiveCheck: protectedProcedure.mutation(
    async ({ ctx }): Promise<TutorProactiveCheckResult> =>
      checkProactiveForUser(ctx.user.id),
  ),

  /** Record that a planned session was accepted (pressed Start). */
  planStarted: protectedProcedure
    .input(tutorPlanStartedInputSchema)
    .mutation(async ({ ctx, input }) => recordPlanStarted(ctx.user.id, input)),

  /** Local outcome counts over the last 14 days (evidence ledger, no analytics). */
  outcomes: protectedProcedure.query(async ({ ctx }): Promise<TutorOutcomes> =>
    getTutorOutcomes(ctx.user.id),
  ),
});
