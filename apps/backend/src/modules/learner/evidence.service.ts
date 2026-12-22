import { db } from '../../platform/db/index.js';
import { learningEvidence } from '../../platform/db/schema/index.js';

export type EvidenceKind =
  | 'card_review'
  | 'quiz_attempt'
  | 'weak_check'
  | 'session_feedback'
  | 'proactive_prompt'
  | 'plan_started'
  | 'teach_back';

export interface RecordEvidenceInput {
  userId: string;
  workspaceId: string;
  kind: EvidenceKind;
  /** The card review, quiz attempt or question this evidence came from. */
  sourceId?: string | null;
  /** Semantic outcome, e.g. a rating, `recalled` / `missed`, or a feeling. */
  outcome: string;
  detail?: Record<string, unknown> | null;
}

/**
 * Append one evidence row to the learner's history.
 *
 * Throws on failure so the caller can decide what to do; study actions record
 * evidence best-effort and never let a ledger failure fail the review or quiz
 * the learner just completed.
 */
export async function recordEvidence(
  input: RecordEvidenceInput,
): Promise<void> {
  await db.insert(learningEvidence).values({
    userId: input.userId,
    workspaceId: input.workspaceId,
    kind: input.kind,
    sourceId: input.sourceId ?? null,
    outcome: input.outcome,
    detail: input.detail ?? null,
  });
}

/** Record evidence without letting a ledger failure break the main action. */
export async function recordEvidenceBestEffort(
  input: RecordEvidenceInput,
): Promise<void> {
  try {
    await recordEvidence(input);
  } catch (error) {
    console.warn(
      '[learner] could not record evidence:',
      error instanceof Error ? error.message : 'unknown error',
    );
  }
}
