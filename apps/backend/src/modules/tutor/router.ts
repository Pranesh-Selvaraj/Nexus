import {
  setSessionMinutesInputSchema,
  setTutorGoalInputSchema,
  tutorFeedbackInputSchema,
  tutorGoalInputSchema,
  tutorNotNowInputSchema,
  type TutorGoal,
  type TutorToday,
} from '@nexus/contracts';

import { protectedProcedure, t } from '../../platform/auth/context.js';
import {
  getTopicGoal,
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
});
