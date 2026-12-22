import { TRPCError } from '@trpc/server';
import { and, asc, eq, sql } from 'drizzle-orm';

import type {
  CheckQuestionResult,
  QuizDTO,
  QuizDetail,
  QuizResult,
  WeakSpot,
} from '@nexus/contracts';
import {
  checkQuestionInputSchema,
  generateQuizInputSchema,
  quizIdSchema,
  practiseQuestionsInputSchema,
  retryMissedInputSchema,
  submitQuizInputSchema,
  weakSpotsInputSchema,
  workspaceIdSchema,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { workspaceAccessPredicate } from '../workspaces/access.service.js';
import {
  flashcards,
  progressEvents,
  quizAttempts,
  quizQuestions,
  quizzes,
  workspaces,
} from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { assertWorkspaceAccessTrpc } from '../workspaces/access.trpc.js';
import { assertWorkspaceAccess } from '../workspaces/access.service.js';
import { recordEvidenceBestEffort } from '../learner/evidence.service.js';
import { getOrCreateDefaultDeck } from './deck.service.js';
import { emptySchedule } from './fsrs.service.js';
import {
  generateQuizFromText,
  gradeShortAnswers,
  heuristicShortGrade,
} from './quiz.service.js';
import {
  consumeModelBudgetTrpc,
  tryConsumeModelBudget,
} from '../usage/budget.service.js';
import { loadDocumentText } from '../documents/source-text.service.js';

async function assertWorkspaceOwnership(
  userId: string,
  workspaceId: string,
  minRole: 'reader' | 'editor' | 'owner' = 'reader',
): Promise<void> {
  await assertWorkspaceAccessTrpc(userId, workspaceId, minRole);
}

function toQuizDTO(row: {
  id: string;
  workspace_id: string;
  title: string;
  created_at: Date;
  question_count: number;
  attempts: number;
  best_score: number | string | null;
}): QuizDTO {
  const best = row.best_score == null ? null : Number(row.best_score);
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    title: row.title,
    questionCount: Number(row.question_count),
    attempts: Number(row.attempts),
    bestScore: best == null || Number.isNaN(best) ? null : best,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export const quizRouter = t.router({
  list: protectedProcedure
    .input(workspaceIdSchema)
    .query(async ({ ctx, input }): Promise<QuizDTO[]> => {
      await assertWorkspaceOwnership(ctx.user.id, input.workspaceId);
      const result = await db.execute(
        sql`
          SELECT q.id, q.workspace_id, q.title, q.created_at,
            (SELECT COUNT(*)::int FROM quiz_questions qq WHERE qq.quiz_id = q.id) AS question_count,
            (SELECT COUNT(*)::int FROM quiz_attempts a WHERE a.quiz_id = q.id) AS attempts,
            (SELECT MAX(a.score) FROM quiz_attempts a WHERE a.quiz_id = q.id) AS best_score
          FROM quizzes q
          WHERE q.workspace_id = ${input.workspaceId}
          ORDER BY q.created_at DESC
          LIMIT 200
        `,
      );
      const rows = (
        result as unknown as {
          rows: Array<{
            id: string;
            workspace_id: string;
            title: string;
            created_at: Date;
            question_count: number;
            attempts: number;
            best_score: number | string | null;
          }>;
        }
      ).rows;
      return rows.map(toQuizDTO);
    }),

  get: protectedProcedure
    .input(quizIdSchema)
    .query(async ({ ctx, input }): Promise<QuizDetail> => {
      const [quiz] = await db
        .select({
          id: quizzes.id,
          workspaceId: quizzes.workspaceId,
          title: quizzes.title,
          createdAt: quizzes.createdAt,
        })
        .from(quizzes)
        .innerJoin(workspaces, eq(workspaces.id, quizzes.workspaceId))
        .where(
          and(
            eq(quizzes.id, input.quizId),
            workspaceAccessPredicate(ctx.user.id),
          ),
        )
        .limit(1);
      if (!quiz) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Quiz not found' });
      }

      const questions = await db
        .select({
          id: quizQuestions.id,
          kind: quizQuestions.kind,
          prompt: quizQuestions.prompt,
          options: quizQuestions.options,
          explanation: quizQuestions.explanation,
        })
        .from(quizQuestions)
        .where(eq(quizQuestions.quizId, quiz.id))
        .orderBy(asc(quizQuestions.position));

      return {
        id: quiz.id,
        workspaceId: quiz.workspaceId,
        title: quiz.title,
        questionCount: questions.length,
        attempts: 0,
        bestScore: null,
        createdAt: new Date(quiz.createdAt).toISOString(),
        questions: questions.map((question) => ({
          id: question.id,
          kind: (['mcq', 'truefalse', 'short'] as const).includes(
            question.kind as never,
          )
            ? (question.kind as 'mcq' | 'truefalse' | 'short')
            : 'short',
          prompt: question.prompt,
          options: question.options,
          explanation: question.explanation,
        })),
      };
    }),

  generate: protectedProcedure
    .input(generateQuizInputSchema)
    .mutation(async ({ ctx, input }): Promise<QuizDTO> => {
      await assertWorkspaceOwnership(ctx.user.id, input.workspaceId, 'editor');
      const sourceText = input.documentId
        ? await loadDocumentText(input.workspaceId, input.documentId)
        : (input.text ?? '');
      await consumeModelBudgetTrpc(ctx.user.id, 1);

      const generated = await generateQuizFromText(
        sourceText,
        input.count,
        input.kinds,
      );
      if (generated.length === 0) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            'Could not generate quiz questions from this material. Try different question types or a longer passage.',
        });
      }

      const [quiz] = await db
        .insert(quizzes)
        .values({
          workspaceId: input.workspaceId,
          title: `Quiz · ${new Date().toISOString().slice(0, 10)}`,
        })
        .returning();
      if (!quiz) {
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      }

      await db.insert(quizQuestions).values(
        generated.map((question, index) => ({
          quizId: quiz.id,
          position: index,
          kind: question.kind,
          prompt: question.prompt,
          options: question.options,
          answer: question.answer,
          explanation: question.explanation,
        })),
      );

      return {
        id: quiz.id,
        workspaceId: quiz.workspaceId,
        title: quiz.title,
        questionCount: generated.length,
        attempts: 0,
        bestScore: null,
        createdAt: new Date(quiz.createdAt).toISOString(),
      };
    }),

  submit: protectedProcedure
    .input(submitQuizInputSchema)
    .mutation(async ({ ctx, input }): Promise<QuizResult> => {
      const [quiz] = await db
        .select({
          id: quizzes.id,
          workspaceId: quizzes.workspaceId,
        })
        .from(quizzes)
        .innerJoin(workspaces, eq(workspaces.id, quizzes.workspaceId))
        .where(
          and(
            eq(quizzes.id, input.quizId),
            workspaceAccessPredicate(ctx.user.id),
          ),
        )
        .limit(1);
      if (!quiz) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Quiz not found' });
      }

      const questions = await db
        .select()
        .from(quizQuestions)
        .where(eq(quizQuestions.quizId, quiz.id))
        .orderBy(asc(quizQuestions.position));

      const answerByQuestion = new Map(
        input.answers.map((answer) => [
          answer.questionId,
          answer.answer.trim(),
        ]),
      );

      // Short answers are graded by the model once; everything else locally.
      const shortItems = questions
        .filter((question) => question.kind === 'short')
        .map((question) => ({
          prompt: question.prompt,
          expected: typeof question.answer === 'string' ? question.answer : '',
          answer: answerByQuestion.get(question.id) ?? '',
        }));
      // Short answers are model-graded when budget allows; otherwise the
      // deterministic keyword grade keeps the attempt moving.
      const canGradeWithModel =
        shortItems.length === 0 ||
        (await tryConsumeModelBudget(ctx.user.id, 1));
      const shortGrades =
        shortItems.length === 0
          ? []
          : canGradeWithModel
            ? await gradeShortAnswers(shortItems)
            : shortItems.map((item) =>
                heuristicShortGrade(item.expected, item.answer),
              );
      const shortGradeByPrompt = new Map(
        shortItems.map((item, index) => [item.prompt, shortGrades[index]]),
      );

      const results: QuizResult['results'] = [];
      let correctCount = 0;
      const mistakes: {
        prompt: string;
        correctAnswer: string;
        explanation: string | null;
      }[] = [];

      for (const question of questions) {
        const yourAnswer = answerByQuestion.get(question.id) ?? '';
        const correctAnswer =
          typeof question.answer === 'string'
            ? question.answer
            : question.answer === true
              ? 'true'
              : 'false';
        let correct: boolean;
        let feedback: string | null = null;

        if (question.kind === 'short') {
          const grade = shortGradeByPrompt.get(question.prompt) ?? {
            correct: false,
            feedback: null,
          };
          correct = grade.correct;
          feedback = grade.feedback;
        } else if (question.kind === 'truefalse') {
          correct = yourAnswer.toLowerCase() === correctAnswer.toLowerCase();
        } else {
          correct = yourAnswer.toLowerCase() === correctAnswer.toLowerCase();
        }

        if (correct) correctCount += 1;
        else {
          mistakes.push({
            prompt: question.prompt,
            correctAnswer,
            explanation: question.explanation,
          });
        }

        results.push({
          questionId: question.id,
          prompt: question.prompt,
          kind: question.kind as 'mcq' | 'truefalse' | 'short',
          yourAnswer,
          correctAnswer,
          correct,
          explanation: question.explanation,
          feedback,
        });
      }

      const total = results.length;
      const score = total > 0 ? correctCount / total : 0;

      const [attempt] = await db
        .insert(quizAttempts)
        .values({
          quizId: quiz.id,
          userId: ctx.user.id,
          answers: input.answers,
          // The verdicts, not just the raw answers: weak-spot aggregation must not
          // re-grade a short answer whose model verdict is not reproducible.
          results: results.map((entry) => ({
            questionId: entry.questionId,
            prompt: entry.prompt,
            kind: entry.kind,
            correct: entry.correct,
          })),
          score,
          finishedAt: new Date(),
        })
        .returning({ id: quizAttempts.id });
      await db.insert(progressEvents).values({
        userId: ctx.user.id,
        workspaceId: quiz.workspaceId,
        kind: 'quiz',
        subject: quiz.id,
        correct: score >= 0.5,
      });
      await recordEvidenceBestEffort({
        userId: ctx.user.id,
        workspaceId: quiz.workspaceId,
        kind: 'quiz_attempt',
        sourceId: attempt?.id ?? null,
        outcome: score >= 0.5 ? 'recalled' : 'missed',
        detail: {
          quizId: quiz.id,
          score,
          correct: correctCount,
          total,
        },
      });

      // The mistake notebook: wrong answers become cards in the default deck.
      let cardsCreated = 0;
      if (input.createCardsForMistakes && mistakes.length > 0) {
        const deckId = await getOrCreateDefaultDeck(quiz.workspaceId);
        for (const mistake of mistakes) {
          await db.insert(flashcards).values({
            deckId,
            kind: 'qa',
            front: mistake.prompt,
            back: mistake.explanation
              ? `${mistake.correctAnswer}\n\n${mistake.explanation}`
              : mistake.correctAnswer,
            ...emptySchedule(),
          });
          cardsCreated += 1;
        }
      }

      return {
        score,
        correct: correctCount,
        total,
        cardsCreated,
        results,
      };
    }),

  /** Check one mcq/truefalse question without submitting a whole quiz. */
  check: protectedProcedure
    .input(checkQuestionInputSchema)
    .mutation(async ({ ctx, input }): Promise<CheckQuestionResult> => {
      const [row] = await db
        .select({
          kind: quizQuestions.kind,
          answer: quizQuestions.answer,
          explanation: quizQuestions.explanation,
          workspaceId: quizzes.workspaceId,
        })
        .from(quizQuestions)
        .innerJoin(quizzes, eq(quizzes.id, quizQuestions.quizId))
        .innerJoin(workspaces, eq(workspaces.id, quizzes.workspaceId))
        .where(
          and(
            eq(quizQuestions.id, input.questionId),
            workspaceAccessPredicate(ctx.user.id),
          ),
        )
        .limit(1);
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Question not found',
        });
      }
      if (row.kind === 'short') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Short answers are graded by submitting the quiz',
        });
      }
      const correctAnswer =
        row.kind === 'truefalse'
          ? row.answer === true
            ? 'true'
            : 'false'
          : typeof row.answer === 'string'
            ? row.answer
            : '';
      const correct =
        input.answer.trim().toLowerCase() === correctAnswer.toLowerCase();
      await recordEvidenceBestEffort({
        userId: ctx.user.id,
        workspaceId: row.workspaceId,
        kind: 'weak_check',
        sourceId: input.questionId,
        outcome: correct ? 'recalled' : 'missed',
        detail: { kind: row.kind },
      });
      return {
        correct,
        correctAnswer,
        explanation: row.explanation,
      };
    }),

  /**
   * Practise the questions this attempt got wrong: the same copy-a-quiz path as
   * `practise`, restricted to one quiz.
   */
  retryMissed: protectedProcedure
    .input(retryMissedInputSchema)
    .mutation(async ({ ctx, input }): Promise<{ quizId: string }> => {
      const [quiz] = await db
        .select({
          id: quizzes.id,
          workspaceId: quizzes.workspaceId,
          title: quizzes.title,
        })
        .from(quizzes)
        .innerJoin(workspaces, eq(workspaces.id, quizzes.workspaceId))
        .where(
          and(
            eq(quizzes.id, input.quizId),
            workspaceAccessPredicate(ctx.user.id),
          ),
        )
        .limit(1);
      if (!quiz) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Quiz not found' });
      }
      return copyQuestionsIntoQuiz({
        userId: ctx.user.id,
        workspaceId: quiz.workspaceId,
        questionIds: input.questionIds,
        title: `${quiz.title} · missed`,
        onlyQuizId: quiz.id,
      });
    }),

  /**
   * What this topic keeps getting wrong, most-missed first.
   *
   * Aggregated by prompt rather than question id: a retry quiz copies its
   * questions, so the same prompt has several rows and a learner does not care
   * which copy they failed.
   */
  weakSpots: protectedProcedure
    .input(weakSpotsInputSchema)
    .query(async ({ ctx, input }): Promise<WeakSpot[]> => {
      await assertWorkspaceAccess(ctx.user.id, input.workspaceId, 'reader');
      const result = await db.execute<{
        prompt: string;
        kind: string;
        misses: number;
        attempts: number;
        question_id: string;
        explanation: string | null;
        options: unknown;
      }>(sql`
        SELECT
          r->>'prompt' AS prompt,
          (array_agg(qq.kind ORDER BY a.finished_at DESC))[1] AS kind,
          COUNT(*) FILTER (WHERE (r->>'correct')::boolean = false)::int AS misses,
          COUNT(*)::int AS attempts,
          (array_agg(qq.id ORDER BY a.finished_at DESC))[1] AS question_id,
          (array_agg(qq.explanation ORDER BY a.finished_at DESC))[1] AS explanation,
          (array_agg(qq.options ORDER BY a.finished_at DESC))[1] AS options
        FROM quiz_attempts a
        JOIN quizzes q ON q.id = a.quiz_id
        CROSS JOIN LATERAL jsonb_array_elements(a.results) AS r
        JOIN quiz_questions qq ON qq.id = (r->>'questionId')::uuid
        WHERE q.workspace_id = ${input.workspaceId}
          AND a.user_id = ${ctx.user.id}
          AND a.results IS NOT NULL
        GROUP BY r->>'prompt'
        HAVING COUNT(*) FILTER (WHERE (r->>'correct')::boolean = false) > 0
        ORDER BY misses DESC, attempts DESC, prompt ASC
        LIMIT 10
      `);
      const rows = (
        result as unknown as { rows: Array<Record<string, unknown>> }
      ).rows;
      return rows.map((row) => ({
        prompt: String(row.prompt),
        kind: row.kind as WeakSpot['kind'],
        misses: Number(row.misses),
        attempts: Number(row.attempts),
        questionId: String(row.question_id),
        options: Array.isArray(row.options)
          ? row.options.map((option) => String(option))
          : null,
        explanation: row.explanation == null ? null : String(row.explanation),
      }));
    }),

  /**
   * Build a practice quiz from named questions anywhere in the topic. The ids
   * must already exist in a quiz of this workspace — a client selects, it does
   * not author.
   */
  practise: protectedProcedure
    .input(practiseQuestionsInputSchema)
    .mutation(async ({ ctx, input }): Promise<{ quizId: string }> =>
      copyQuestionsIntoQuiz({
        userId: ctx.user.id,
        workspaceId: input.workspaceId,
        questionIds: input.questionIds,
        title: 'Weak spots',
      }),
    ),

  delete: protectedProcedure
    .input(quizIdSchema)
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
      const [quiz] = await db
        .select({ id: quizzes.id, workspaceId: quizzes.workspaceId })
        .from(quizzes)
        .innerJoin(workspaces, eq(workspaces.id, quizzes.workspaceId))
        .where(
          and(
            eq(quizzes.id, input.quizId),
            workspaceAccessPredicate(ctx.user.id),
          ),
        )
        .limit(1);
      if (!quiz) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Quiz not found' });
      }
      await assertWorkspaceOwnership(ctx.user.id, quiz.workspaceId, 'editor');
      await db.delete(quizzes).where(eq(quizzes.id, quiz.id));
      return { deleted: true };
    }),
});

/**
 * Copy existing quiz questions into a fresh quiz.
 *
 * Shared by "practise missed" (one quiz's wrong answers) and "practise weak
 * spots" (the same prompt across quizzes). The ids are validated to belong to
 * the workspace — or to one quiz — so this endpoint cannot be used to author
 * questions.
 */
async function copyQuestionsIntoQuiz(params: {
  userId: string;
  workspaceId: string;
  questionIds: readonly string[];
  title: string;
  onlyQuizId?: string;
}): Promise<{ quizId: string }> {
  await assertWorkspaceAccess(params.userId, params.workspaceId, 'editor');
  const wanted = new Set(params.questionIds);
  const rows = await db
    .select({
      id: quizQuestions.id,
      quizId: quizQuestions.quizId,
      position: quizQuestions.position,
      kind: quizQuestions.kind,
      prompt: quizQuestions.prompt,
      options: quizQuestions.options,
      answer: quizQuestions.answer,
      explanation: quizQuestions.explanation,
      sourceChunkId: quizQuestions.sourceChunkId,
    })
    .from(quizQuestions)
    .innerJoin(quizzes, eq(quizzes.id, quizQuestions.quizId))
    .where(
      and(
        eq(quizzes.workspaceId, params.workspaceId),
        params.onlyQuizId ? eq(quizzes.id, params.onlyQuizId) : sql`true`,
      ),
    )
    .orderBy(asc(quizQuestions.quizId), asc(quizQuestions.position));

  const picked = rows.filter((row) => wanted.has(row.id));
  if (picked.length === 0) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'None of those questions belong to this quiz',
    });
  }

  const [created] = await db
    .insert(quizzes)
    .values({
      workspaceId: params.workspaceId,
      title: `${params.title} (${picked.length})`.slice(0, 200),
    })
    .returning({ id: quizzes.id });
  if (!created) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Could not create the practice quiz',
    });
  }
  await db.insert(quizQuestions).values(
    picked.map((question, index) => ({
      quizId: created.id,
      position: index,
      kind: question.kind,
      prompt: question.prompt,
      options: question.options,
      answer: question.answer,
      explanation: question.explanation,
      sourceChunkId: question.sourceChunkId,
    })),
  );
  return { quizId: created.id };
}
