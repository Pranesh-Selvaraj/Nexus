/**
 * Questions typed while an answer is still streaming.
 *
 * A learner often thinks of the next question while reading the current answer.
 * Dropping that text (or blocking the composer) is a small, repeated loss, so a
 * question is kept and sent when the stream ends. The rules are pure: a bounded
 * queue, first-in first-out, and a visible count.
 */

export interface QueuedQuestion {
  id: string;
  text: string;
}

/** Three is enough to cover "ask, then think of two follow-ups". */
export const MAX_QUEUED_QUESTIONS = 3;

export interface QueueResult {
  queue: QueuedQuestion[];
  /** True when the question was kept; false when the queue was full. */
  accepted: boolean;
}

/** Append a question, ignoring empty text and refusing past the limit. */
export function enqueue(
  queue: readonly QueuedQuestion[],
  text: string,
  id: string,
): QueueResult {
  const trimmed = text.trim();
  if (trimmed === '') return { queue: [...queue], accepted: false };
  if (queue.length >= MAX_QUEUED_QUESTIONS) {
    return { queue: [...queue], accepted: false };
  }
  return { queue: [...queue, { id, text: trimmed }], accepted: true };
}

/** Take the next question to send, leaving the rest in order. */
export function dequeue(queue: readonly QueuedQuestion[]): {
  next: QueuedQuestion | null;
  rest: QueuedQuestion[];
} {
  const [next, ...rest] = queue;
  return { next: next ?? null, rest };
}

/** Drop one queued question by id (the chip's × button). */
export function removeQueued(
  queue: readonly QueuedQuestion[],
  id: string,
): QueuedQuestion[] {
  return queue.filter((item) => item.id !== id);
}

/** Short label for the composer chip row. */
export function queueLabel(count: number): string {
  if (count <= 0) return '';
  return count === 1 ? 'Queued (1)' : `Queued (${count})`;
}
