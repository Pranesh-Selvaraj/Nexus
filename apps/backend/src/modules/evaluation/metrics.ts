/**
 * Retrieval metrics.
 *
 * Golden questions with known relevant documents turn "retrieval feels better"
 * into a number that can regress. Three metrics, each answering a different
 * question a change can break:
 *
 *  - **Recall@k** — did the right document appear at all in the top k?
 *  - **MRR** — how high was the first hit? (rank of the first relevant result)
 *  - **nDCG@k** — were the relevant documents ordered well, not just present?
 *
 * Pure: the arithmetic is what must be right, not the SQL around it.
 */

export interface QuestionMetrics {
  /** 1 when at least one expected document was retrieved within k. */
  recall: number;
  /** 1 / rank of the first expected document (0 when none appeared). */
  reciprocalRank: number;
  /** Graded relevance against the ideal ordering. */
  ndcg: number;
  /** Expected documents that appeared, in rank order. */
  hits: Array<{ documentId: string; rank: number }>;
  /** Expected documents that did not appear within k. */
  misses: string[];
}

export interface RetrievalMetricsSummary {
  questions: number;
  recall: number;
  mrr: number;
  ndcg: number;
}

/**
 * The rank (1-based) of the first retrieved document that is expected, or 0.
 * Duplicates in `retrieved` do not help: the first occurrence wins.
 */
export function firstRelevantRank(
  expected: readonly string[],
  retrieved: readonly string[],
): number {
  const wanted = new Set(expected);
  const index = retrieved.findIndex((documentId) => wanted.has(documentId));
  return index === -1 ? 0 : index + 1;
}

/** Every expected document that appears within the cut, with its rank. */
export function hitsWithin(
  expected: readonly string[],
  retrieved: readonly string[],
  k: number,
): Array<{ documentId: string; rank: number }> {
  const wanted = new Set(expected);
  const seen = new Set<string>();
  const hits: Array<{ documentId: string; rank: number }> = [];
  retrieved.slice(0, k).forEach((documentId, index) => {
    if (!wanted.has(documentId) || seen.has(documentId)) return;
    seen.add(documentId);
    hits.push({ documentId, rank: index + 1 });
  });
  return hits;
}

/** Discounted cumulative gain with a binary relevance judgement. */
function dcg(relevances: readonly number[]): number {
  return relevances.reduce(
    (total, relevance, index) => total + relevance / Math.log2(index + 2),
    0,
  );
}

/**
 * nDCG@k with binary relevance: the ideal ranking puts every expected document
 * first. Returns 0 when nothing expected was retrieved and 1 when the ranking is
 * as good as it can be.
 */
export function ndcgAtK(
  expected: readonly string[],
  retrieved: readonly string[],
  k: number,
): number {
  if (expected.length === 0) return 0;
  const wanted = new Set(expected);
  const actual = retrieved
    .slice(0, k)
    .map((documentId) => (wanted.has(documentId) ? 1 : 0));
  const ideal = Array.from({ length: Math.min(expected.length, k) }, () => 1);
  const idealScore = dcg(ideal);
  return idealScore === 0 ? 0 : dcg(actual) / idealScore;
}

/** Metrics for one golden question against one retrieval result. */
export function scoreQuestion(
  expected: readonly string[],
  retrieved: readonly string[],
  k: number,
): QuestionMetrics {
  const hits = hitsWithin(expected, retrieved, k);
  const first = firstRelevantRank(expected, retrieved.slice(0, k));
  const hitIds = new Set(hits.map((hit) => hit.documentId));
  return {
    recall: hits.length > 0 ? 1 : 0,
    reciprocalRank: first === 0 ? 0 : 1 / first,
    ndcg: ndcgAtK(expected, retrieved, k),
    hits,
    misses: expected.filter((documentId) => !hitIds.has(documentId)),
  };
}

/** Mean of each metric across the questions that ran. */
export function summarise(
  scores: readonly QuestionMetrics[],
): RetrievalMetricsSummary {
  if (scores.length === 0) {
    return { questions: 0, recall: 0, mrr: 0, ndcg: 0 };
  }
  const mean = (pick: (score: QuestionMetrics) => number) =>
    scores.reduce((total, score) => total + pick(score), 0) / scores.length;
  return {
    questions: scores.length,
    recall: mean((score) => score.recall),
    mrr: mean((score) => score.reciprocalRank),
    ndcg: mean((score) => score.ndcg),
  };
}
