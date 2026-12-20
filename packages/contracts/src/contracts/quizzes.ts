import { z } from 'zod';
export const quizKindSchema = z.enum(['mcq', 'truefalse', 'short']);
export type QuizKind = z.infer<typeof quizKindSchema>;

export const quizQuestionDTOSchema = z.object({
  id: z.string().uuid(),
  kind: quizKindSchema,
  prompt: z.string(),
  options: z.array(z.string()).nullable(),
  explanation: z.string().nullable(),
});
export type QuizQuestionDTO = z.infer<typeof quizQuestionDTOSchema>;

export const quizDTOSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  title: z.string(),
  questionCount: z.number().int().nonnegative(),
  attempts: z.number().int().nonnegative(),
  bestScore: z.number().min(0).max(1).nullable(),
  createdAt: z.string(),
});
export type QuizDTO = z.infer<typeof quizDTOSchema>;

export const quizDetailSchema = quizDTOSchema.extend({
  questions: z.array(quizQuestionDTOSchema),
});
export type QuizDetail = z.infer<typeof quizDetailSchema>;

export const generateQuizInputSchema = z
  .object({
    workspaceId: z.string().uuid(),
    documentId: z.string().uuid().optional(),
    text: z.string().trim().min(20).max(8000).optional(),
    count: z.number().int().min(1).max(20).default(5),
    kinds: z.array(quizKindSchema).min(1).default(['mcq', 'truefalse']),
  })
  .refine((value) => value.documentId || value.text, {
    message: 'Provide a documentId or text to build the quiz from',
  });

export const quizIdSchema = z.object({ quizId: z.string().uuid() });

/**
 * Retry only the questions that were answered wrong. The ids must belong to the
 * quiz — the server copies the questions into a new quiz rather than letting a
 * client author its own.
 */
/**
 * What a learner keeps getting wrong in a topic. Aggregated from stored attempt
 * results by prompt, so a retry quiz's copy of a question counts with the
 * original.
 */
export const weakSpotSchema = z.object({
  prompt: z.string(),
  kind: quizKindSchema,
  /** Times answered wrong. */
  misses: z.number().int().positive(),
  /** Times answered at all (wrong or right). */
  attempts: z.number().int().positive(),
  /** A current question row with this prompt, usable for a practice quiz. */
  questionId: z.string().uuid(),
  /** Choices for an mcq; null for true/false and short answers. */
  options: z.array(z.string()).nullable(),
  explanation: z.string().nullable(),
});
export type WeakSpot = z.infer<typeof weakSpotSchema>;

export const weakSpotsInputSchema = z.object({
  workspaceId: z.string().uuid(),
});

/** Copy existing questions from anywhere in a topic into a practice quiz. */
export const practiseQuestionsInputSchema = z.object({
  workspaceId: z.string().uuid(),
  questionIds: z.array(z.string().uuid()).min(1).max(20),
});
export type PractiseQuestionsInput = z.infer<
  typeof practiseQuestionsInputSchema
>;

/**
 * Check one multiple-choice or true/false question on its own.
 *
 * Answers stay server-side in `quiz.get`; a mixed practice session (cards +
 * weak-spot questions) still needs a verdict and the correct answer, so this is
 * the narrow endpoint for it. Short answers are excluded: grading them needs the
 * model, which is what submitting a whole quiz is for.
 */
export const checkQuestionInputSchema = z.object({
  questionId: z.string().uuid(),
  answer: z.string().trim().max(500),
});
export type CheckQuestionInput = z.infer<typeof checkQuestionInputSchema>;

export const checkQuestionResultSchema = z.object({
  correct: z.boolean(),
  correctAnswer: z.string(),
  explanation: z.string().nullable(),
});
export type CheckQuestionResult = z.infer<typeof checkQuestionResultSchema>;

export const retryMissedInputSchema = z.object({
  quizId: z.string().uuid(),
  questionIds: z.array(z.string().uuid()).min(1).max(20),
});
export type RetryMissedInput = z.infer<typeof retryMissedInputSchema>;

export const submitQuizInputSchema = z.object({
  quizId: z.string().uuid(),
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        answer: z.string().max(2000),
      }),
    )
    .max(20),
  createCardsForMistakes: z.boolean().default(true),
});

export const quizResultSchema = z.object({
  score: z.number().min(0).max(1),
  correct: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  cardsCreated: z.number().int().nonnegative(),
  results: z.array(
    z.object({
      questionId: z.string().uuid(),
      prompt: z.string(),
      kind: quizKindSchema,
      yourAnswer: z.string(),
      correctAnswer: z.string(),
      correct: z.boolean(),
      explanation: z.string().nullable(),
      feedback: z.string().nullable(),
    }),
  ),
});
export type QuizResult = z.infer<typeof quizResultSchema>;
