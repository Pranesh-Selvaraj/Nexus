import { z } from 'zod';

import { sourceSchema } from './chat.js';
import { sourceLaneSchema } from './research.js';

/**
 * Teach-back (Milestone 2, issue #111).
 *
 * The learner explains a concept in their own words; the tutor grades that
 * explanation ONLY against retrieved passages from the chosen evidence lane
 * and returns covered points, omissions, misconceptions, follow-up questions
 * and a clearly separated general-knowledge note.
 */
export const teachbackCitationNumbersSchema = z
  .array(z.number().int().positive())
  .max(12);

export const teachbackCoveredPointSchema = z.object({
  point: z.string(),
  evidence: z.string(),
  citationNumbers: teachbackCitationNumbersSchema,
});
export type TeachbackCoveredPoint = z.infer<typeof teachbackCoveredPointSchema>;

export const teachbackGapSchema = z.object({
  point: z.string(),
  whyItMatters: z.string(),
  hint: z.string(),
  citationNumbers: teachbackCitationNumbersSchema,
});
export type TeachbackGap = z.infer<typeof teachbackGapSchema>;

export const teachbackMisconceptionSchema = z.object({
  claim: z.string(),
  correction: z.string(),
  citationNumbers: teachbackCitationNumbersSchema,
});
export type TeachbackMisconception = z.infer<
  typeof teachbackMisconceptionSchema
>;

export const teachbackEvaluationSchema = z.object({
  summary: z.string(),
  covered: z.array(teachbackCoveredPointSchema).max(12),
  gaps: z.array(teachbackGapSchema).max(12),
  misconceptions: z.array(teachbackMisconceptionSchema).max(10),
  /** Questions that target the gaps; the learner can use one as the next concept. */
  followUpQuestions: z.array(z.string()).max(6),
  /**
   * Optional background the model knows beyond the sources. Kept explicitly
   * separate from source-supported feedback and always labelled as such in UI.
   */
  generalKnowledge: z.string().nullable(),
});
export type TeachbackEvaluation = z.infer<typeof teachbackEvaluationSchema>;

export const teachbackAttemptSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  concept: z.string(),
  explanation: z.string(),
  lanes: z.array(sourceLaneSchema),
  status: z.enum(['graded', 'insufficient']),
  evaluation: teachbackEvaluationSchema.nullable(),
  /** The retrieved passages the explanation was graded against. */
  sources: z.array(sourceSchema),
  /** Friendly explanation when status is `insufficient`. */
  message: z.string().nullable(),
  createdAt: z.string(),
});
export type TeachbackAttempt = z.infer<typeof teachbackAttemptSchema>;

export const teachbackGradeInputSchema = z.object({
  workspaceId: z.string().uuid(),
  concept: z.string().trim().min(3).max(500),
  explanation: z.string().trim().min(10).max(12000),
  /** Restrict grading to a lane; absent means both lanes. */
  sourceLanes: z.array(sourceLaneSchema).min(1).max(2).optional(),
});
export type TeachbackGradeInput = z.infer<typeof teachbackGradeInputSchema>;

export const teachbackSuggestionSchema = z.object({
  prompt: z.string(),
  sourceTitle: z.string().nullable(),
  kind: z.enum(['document', 'chapter', 'weak_spot']),
});
export type TeachbackSuggestion = z.infer<typeof teachbackSuggestionSchema>;

export const teachbackSuggestionsResultSchema = z.object({
  prompts: z.array(teachbackSuggestionSchema).max(8),
});
export type TeachbackSuggestionsResult = z.infer<
  typeof teachbackSuggestionsResultSchema
>;

export const teachbackHistoryResultSchema = z.object({
  attempts: z.array(teachbackAttemptSchema).max(20),
});
export type TeachbackHistoryResult = z.infer<
  typeof teachbackHistoryResultSchema
>;

export const teachbackGapsToCardsInputSchema = z.object({
  attemptId: z.string().uuid(),
  /** Optional target deck; defaults to the workspace's Study deck. */
  deckId: z.string().uuid().optional(),
});
export type TeachbackGapsToCardsInput = z.infer<
  typeof teachbackGapsToCardsInputSchema
>;

export const teachbackGapsToCardsResultSchema = z.object({
  deckId: z.string().uuid(),
  created: z.number().int().nonnegative(),
});
export type TeachbackGapsToCardsResult = z.infer<
  typeof teachbackGapsToCardsResultSchema
>;
