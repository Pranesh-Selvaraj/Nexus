import type { Source, SourceLane } from '@nexus/contracts';

import { streamAnswer } from './llm.service.js';
import { friendlyErrorMessage } from '../../platform/errors.js';
import { retrieveForChat, validateCitations } from '../retrieval/service.js';

/**
 * Compare models on the same grounded question.
 *
 * Retrieval runs once, so every column sees the same passages and the same
 * citation numbers: a difference between answers is a difference in the model,
 * not in the evidence. Answers are collected to strings rather than streamed —
 * a side-by-side view is only useful once all of them exist, and a slow model
 * must not block the others from appearing (each settles independently).
 */
export interface CompareColumn {
  model: string;
  content: string | null;
  error: string | null;
}

export async function compareAnswers(params: {
  workspaceId: string;
  userId?: string;
  question: string;
  models: readonly string[];
  persona?: string;
  sourceLanes?: readonly SourceLane[];
}): Promise<{ results: CompareColumn[]; sources: Source[]; query: string }> {
  const retrieval = await retrieveForChat({
    workspaceId: params.workspaceId,
    query: params.question,
    history: [],
    ...(params.sourceLanes ? { sourceLanes: params.sourceLanes } : {}),
  });

  const settled = await Promise.allSettled(
    params.models.map(async (model) => {
      const stream = await streamAnswer(
        {
          query: params.question,
          history: [],
          sources: retrieval.sources,
          userId: params.userId,
          persona: params.persona,
          model,
        },
        undefined,
      );
      let content = '';
      for await (const chunk of stream) {
        const token = chunk.choices[0]?.delta?.content;
        if (token) content += token;
      }
      return { model, content };
    }),
  );

  const results: CompareColumn[] = settled.map((outcome, index) => {
    const model = params.models[index] ?? '';
    if (outcome.status === 'fulfilled') {
      return { ...outcome.value, error: null };
    }
    // One failing model must not hide the others.
    return {
      model,
      content: null,
      error: friendlyErrorMessage(outcome.reason),
    };
  });

  return {
    results,
    sources: retrieval.sources.map((source) => ({ ...source, cited: false })),
    query: retrieval.searchQuery,
  };
}

/** Which citation numbers a compared answer actually used. */
export { validateCitations };
