import { and, desc, eq, isNull, sql } from 'drizzle-orm';

import {
  SOURCE_LANES,
  type Source,
  type SourceLane,
  type TeachbackAttempt,
  type TeachbackGapsToCardsInput,
  type TeachbackGapsToCardsResult,
  type TeachbackSuggestion,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  documents,
  flashcards,
  teachbackAttempts,
} from '../../platform/db/schema/index.js';
import { ApiError } from '../../platform/errors.js';
import { getSetting } from '../settings/settings.service.js';
import { assertChatConfigured } from '../ingestion/embedding.service.js';
import { getOpenAIClient } from '../chat/openai-client.js';
import { consumeModelBudget } from '../usage/budget.service.js';
import { recordEvidenceBestEffort } from '../learner/evidence.service.js';
import { retrieveForChat } from '../retrieval/service.js';
import { assertWorkspaceAccess } from '../workspaces/access.service.js';
import { findDeck, getOrCreateDefaultDeck } from '../study/deck.service.js';
import { buildTeachbackMessages, parseTeachbackEvaluation } from './grading.js';
import type { SourceHit } from '../retrieval/service.js';

function normalizeLanes(lanes?: readonly SourceLane[]): SourceLane[] {
  const unique = [...new Set(lanes ?? [])].filter((lane) =>
    SOURCE_LANES.includes(lane),
  );
  if (unique.length === 0 || unique.length === SOURCE_LANES.length) {
    return [...SOURCE_LANES];
  }
  return unique;
}

function toSourceDTO(hit: SourceHit, index: number): Source {
  return {
    id: hit.id,
    documentId: hit.documentId,
    title: hit.title,
    content: hit.content,
    fileType: hit.fileType ?? null,
    ...(hit.attached ? { attached: true } : {}),
    lane: hit.lane ?? 'learner',
    page: hit.page,
    pageEnd: hit.pageEnd,
    headingPath: hit.headingPath,
    similarity: hit.similarity,
    vectorScore: hit.vectorScore,
    keywordScore: hit.keywordScore,
    fusedScore: hit.fusedScore,
    ...(hit.fullText ? { fullText: true } : {}),
    citationNumber: index + 1,
    cited: false,
  };
}

function toAttemptDTO(
  row: typeof teachbackAttempts.$inferSelect,
): TeachbackAttempt {
  const rawStatus = row.status === 'insufficient' ? 'insufficient' : 'graded';
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    concept: row.concept,
    explanation: row.explanation,
    lanes: (row.lanes ?? [...SOURCE_LANES]).filter((lane) =>
      SOURCE_LANES.includes(lane),
    ),
    status: rawStatus,
    evaluation: row.evaluation ?? null,
    sources: row.sources ?? [],
    message: row.message ?? null,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

function insufficientMessage(lanes: readonly SourceLane[]): string {
  if (lanes.length === 1) {
    return lanes[0] === 'learner'
      ? 'No sources in My sources matched that concept. Add a source that covers it, or try another evidence lane.'
      : 'No Researched sources matched that concept. Approve a relevant source in Research sources, or try another evidence lane.';
  }
  return 'No matching sources were found in this topic for that concept. Add a source that covers it, or try a different concept.';
}

/**
 * Grade one teach-back explanation against retrieved sources in the chosen
 * evidence lane. With no matching evidence the attempt is recorded as
 * `insufficient` and no model call is made — the tutor says so honestly rather
 * than grading against thin air.
 */
export async function gradeTeachback(params: {
  userId: string;
  workspaceId: string;
  concept: string;
  explanation: string;
  sourceLanes?: readonly SourceLane[];
}): Promise<TeachbackAttempt> {
  const lanes = normalizeLanes(params.sourceLanes);
  const retrieval = await retrieveForChat({
    workspaceId: params.workspaceId,
    query: `${params.concept}\n\n${params.explanation.slice(0, 2000)}`,
    history: [],
    sourceLanes: lanes,
  });
  const sources = retrieval.sources.map(toSourceDTO);

  if (sources.length === 0) {
    const [row] = await db
      .insert(teachbackAttempts)
      .values({
        workspaceId: params.workspaceId,
        userId: params.userId,
        concept: params.concept,
        explanation: params.explanation,
        lanes,
        status: 'insufficient',
        evaluation: null,
        sources: [],
        message: insufficientMessage(lanes),
      })
      .returning();
    if (!row) throw new Error('Failed to save teach-back attempt');
    return toAttemptDTO(row);
  }

  await assertChatConfigured();
  await consumeModelBudget(params.userId, 1);
  const client = await getOpenAIClient('chat');
  const model = await getSetting('openai.model');
  const messages = buildTeachbackMessages({
    concept: params.concept,
    explanation: params.explanation,
    sources: retrieval.sources,
  });
  const completion = await client.chat.completions.create({
    model,
    temperature: 0.1,
    messages,
  });
  const raw = completion.choices[0]?.message?.content ?? '';
  const evaluation = parseTeachbackEvaluation(raw, sources.length);
  if (!evaluation) {
    throw new ApiError(
      'The model could not produce teach-back feedback. Try again.',
      502,
    );
  }

  const [row] = await db
    .insert(teachbackAttempts)
    .values({
      workspaceId: params.workspaceId,
      userId: params.userId,
      concept: params.concept,
      explanation: params.explanation,
      lanes,
      status: 'graded',
      evaluation,
      sources,
      message: null,
    })
    .returning();
  if (!row) throw new Error('Failed to save teach-back attempt');

  const outcome =
    evaluation.gaps.length === 0 && evaluation.misconceptions.length === 0
      ? 'strong'
      : evaluation.covered.length > 0
        ? 'partial'
        : 'weak';
  await recordEvidenceBestEffort({
    userId: params.userId,
    workspaceId: params.workspaceId,
    kind: 'teach_back',
    sourceId: row.id,
    outcome,
    detail: {
      concept: params.concept,
      lanes,
      covered: evaluation.covered.length,
      gaps: evaluation.gaps.length,
      misconceptions: evaluation.misconceptions.length,
      followUpQuestions: evaluation.followUpQuestions.length,
    },
  });
  return toAttemptDTO(row);
}

function cleanDocumentTitle(title: string): string {
  return title.replace(/\.[a-z0-9]{1,5}$/i, '').trim() || title;
}

/** Suggested concepts from ready sources, chapters and weak-spot questions. */
export async function getTeachableSuggestions(
  userId: string,
  workspaceId: string,
): Promise<TeachbackSuggestion[]> {
  const docs = await db
    .select({
      title: documents.title,
      metadata: documents.metadata,
    })
    .from(documents)
    .where(
      and(
        eq(documents.workspaceId, workspaceId),
        eq(documents.status, 'ready'),
        isNull(documents.deletedAt),
      ),
    )
    .orderBy(desc(documents.updatedAt))
    .limit(5);

  const prompts: TeachbackSuggestion[] = [];
  const seen = new Set<string>();
  const add = (suggestion: TeachbackSuggestion) => {
    const key = suggestion.prompt.toLowerCase();
    if (seen.has(key) || prompts.length >= 8) return;
    seen.add(key);
    prompts.push(suggestion);
  };

  for (const doc of docs) {
    const title = cleanDocumentTitle(doc.title);
    add({
      prompt: `Explain the main idea of “${title}” in your own words.`,
      sourceTitle: doc.title,
      kind: 'document',
    });
    for (const chapter of (doc.metadata?.chapters ?? []).slice(0, 2)) {
      const chapterTitle = chapter.title.trim();
      if (
        !chapterTitle ||
        /^(transcript|slide|page)\s+\d+$/i.test(chapterTitle)
      ) {
        continue;
      }
      add({
        prompt: `Explain “${chapterTitle}” from “${title}” in your own words.`,
        sourceTitle: doc.title,
        kind: 'chapter',
      });
    }
  }

  const weak = await db.execute(sql`
    SELECT r->>'prompt' AS prompt
    FROM quiz_attempts a
    JOIN quizzes q ON q.id = a.quiz_id
    CROSS JOIN LATERAL jsonb_array_elements(a.results) AS r
    WHERE q.workspace_id = ${workspaceId}
      AND a.user_id = ${userId}
      AND a.results IS NOT NULL
    GROUP BY r->>'prompt'
    HAVING COUNT(*) FILTER (WHERE (r->>'correct')::boolean = false) > 0
    ORDER BY COUNT(*) DESC
    LIMIT 3
  `);
  const weakRows = (
    weak as unknown as { rows: Array<{ prompt: string | null }> }
  ).rows;
  for (const row of weakRows) {
    const prompt = row.prompt?.trim();
    if (!prompt) continue;
    add({ prompt, sourceTitle: null, kind: 'weak_spot' });
  }

  return prompts.slice(0, 8);
}

export async function listTeachbackAttempts(
  userId: string,
  workspaceId: string,
): Promise<TeachbackAttempt[]> {
  const rows = await db
    .select()
    .from(teachbackAttempts)
    .where(
      and(
        eq(teachbackAttempts.workspaceId, workspaceId),
        eq(teachbackAttempts.userId, userId),
      ),
    )
    .orderBy(desc(teachbackAttempts.createdAt))
    .limit(20);
  return rows.map(toAttemptDTO);
}

/**
 * Turn the gaps and misconceptions from a graded attempt into ordinary
 * flashcards in the workspace's deck (or a named deck). No extra model call is
 * made: the grounded evaluation already contains the correction and hint.
 */
export async function teachbackGapsToCards(
  userId: string,
  input: TeachbackGapsToCardsInput,
): Promise<TeachbackGapsToCardsResult> {
  const [attempt] = await db
    .select()
    .from(teachbackAttempts)
    .where(
      and(
        eq(teachbackAttempts.id, input.attemptId),
        eq(teachbackAttempts.userId, userId),
      ),
    )
    .limit(1);
  if (!attempt) {
    throw new ApiError('Teach-back attempt not found', 404);
  }
  await assertWorkspaceAccess(userId, attempt.workspaceId, 'editor');
  const evaluation = attempt.evaluation;
  if (
    !evaluation ||
    attempt.status !== 'graded' ||
    (evaluation.gaps.length === 0 && evaluation.misconceptions.length === 0)
  ) {
    throw new ApiError(
      'There are no gaps or misconceptions to turn into cards.',
      400,
    );
  }

  let deckId = input.deckId ?? null;
  if (deckId) {
    const deck = await findDeck(attempt.workspaceId, deckId);
    if (!deck) throw new ApiError('Deck not found', 404);
  } else {
    deckId = await getOrCreateDefaultDeck(attempt.workspaceId);
  }

  const cards = [
    ...evaluation.gaps.map((gap) => ({
      front: `Teach-back gap — ${gap.point}`.slice(0, 2000),
      back: [gap.whyItMatters, gap.hint]
        .filter(Boolean)
        .join(' ')
        .slice(0, 4000),
    })),
    ...evaluation.misconceptions.map((misconception) => ({
      front: `Correct this misconception: ${misconception.claim}`.slice(
        0,
        2000,
      ),
      back: `No — ${misconception.correction}`.slice(0, 4000),
    })),
  ]
    .filter((card) => card.front.trim() && card.back.trim())
    .slice(0, 12);
  if (cards.length === 0) {
    throw new ApiError(
      'There are no gaps or misconceptions to turn into cards.',
      400,
    );
  }

  const inserted = await db
    .insert(flashcards)
    .values(
      cards.map((card) => ({
        deckId,
        kind: 'qa',
        front: card.front,
        back: card.back,
      })),
    )
    .returning({ id: flashcards.id });

  await recordEvidenceBestEffort({
    userId,
    workspaceId: attempt.workspaceId,
    kind: 'teach_back',
    sourceId: attempt.id,
    outcome: 'cards_created',
    detail: { cards: inserted.length, deckId },
  });
  return { deckId, created: inserted.length };
}
