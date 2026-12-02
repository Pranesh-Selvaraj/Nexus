import { z } from 'zod';

/**
 * Retrieval evaluation: golden questions with the documents a correct answer
 * must cite, and the runs that score them.
 */
export const evaluationQuestionSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  question: z.string(),
  /** Documents a correct answer must cite. */
  expectedDocumentIds: z.array(z.string().uuid()),
  notes: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type EvaluationQuestion = z.infer<typeof evaluationQuestionSchema>;

export const evaluationQuestionInputSchema = z.object({
  workspaceId: z.string().uuid(),
  question: z.string().trim().min(3).max(500),
  expectedDocumentIds: z.array(z.string().uuid()).min(1).max(20),
  notes: z.string().trim().max(500).optional(),
});
export type EvaluationQuestionInput = z.infer<
  typeof evaluationQuestionInputSchema
>;

export const evaluationRunInputSchema = z.object({
  workspaceId: z.string().uuid(),
  /** Retrieval cut; defaults to the configured sources-per-answer. */
  k: z.number().int().min(1).max(50).optional(),
});

export const evaluationMetricsSchema = z.object({
  questions: z.number().int().nonnegative(),
  recall: z.number(),
  mrr: z.number(),
  ndcg: z.number(),
});

export const evaluationDetailSchema = z.object({
  questionId: z.string().uuid(),
  question: z.string(),
  expected: z.array(z.string().uuid()),
  /** Document ids in the order retrieval returned them, deduplicated. */
  retrieved: z.array(z.string().uuid()),
  hits: z.array(z.object({ documentId: z.string().uuid(), rank: z.number() })),
  misses: z.array(z.string().uuid()),
  recall: z.number(),
  reciprocalRank: z.number(),
  ndcg: z.number(),
});
export type EvaluationDetail = z.infer<typeof evaluationDetailSchema>;

export const evaluationRunSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  k: z.number().int().positive(),
  summary: evaluationMetricsSchema,
  details: z.array(evaluationDetailSchema),
  createdAt: z.string(),
});
export type EvaluationRun = z.infer<typeof evaluationRunSchema>;
