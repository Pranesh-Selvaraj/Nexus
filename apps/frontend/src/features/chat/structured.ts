/**
 * Structured answers.
 *
 * Models are good at producing flashcards and quiz questions as JSON, and the
 * Markdown renderer can only show that as a code block — text you have to read
 * instead of cards you can flip or options you can pick. This recognises the two
 * shapes Nexus already produces elsewhere (cards and quiz questions) and hands
 * them to a widget, while the original block stays in the transcript.
 *
 * Pure and conservative: an unrecognised or malformed block is left alone, so a
 * model that wanders off-format loses a widget, not the answer.
 */

export interface CardItem {
  front: string;
  back: string;
}

export interface QuizItem {
  question: string;
  options: string[];
  /** Index into `options`, when the model provided one. */
  answer: number | null;
  explanation?: string;
}

export type StructuredAnswer =
  { kind: 'cards'; items: CardItem[] } | { kind: 'quiz'; items: QuizItem[] };

const FENCE = /```(?:json)?\s*\n([\s\S]*?)```/g;
const MAX_ITEMS = 20;
const MAX_TEXT = 2000;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === '' || trimmed.length > MAX_TEXT) return null;
  return trimmed;
}

function parseCards(value: unknown): CardItem[] | null {
  const record = asRecord(value);
  const list = Array.isArray(value)
    ? value
    : record && Array.isArray(record.cards)
      ? record.cards
      : null;
  if (!list) return null;
  const items: CardItem[] = [];
  for (const entry of list.slice(0, MAX_ITEMS)) {
    const item = asRecord(entry);
    if (!item) continue;
    const front = text(item.front ?? item.question ?? item.term);
    const back = text(item.back ?? item.answer ?? item.definition);
    if (front && back) items.push({ front, back });
  }
  return items.length > 0 ? items : null;
}

function parseQuiz(value: unknown): QuizItem[] | null {
  const record = asRecord(value);
  const list = Array.isArray(value)
    ? value
    : record && Array.isArray(record.questions)
      ? record.questions
      : null;
  if (!list) return null;
  const items: QuizItem[] = [];
  for (const entry of list.slice(0, MAX_ITEMS)) {
    const item = asRecord(entry);
    if (!item) continue;
    const question = text(item.question ?? item.front);
    const options = Array.isArray(item.options)
      ? item.options
          .map((option) => text(option))
          .filter((o): o is string => o !== null)
      : [];
    if (!question || options.length < 2) continue;
    const rawAnswer = item.answer ?? item.correct ?? item.answerIndex;
    let answer: number | null = null;
    if (typeof rawAnswer === 'number' && Number.isInteger(rawAnswer)) {
      if (rawAnswer >= 0 && rawAnswer < options.length) answer = rawAnswer;
    } else if (typeof rawAnswer === 'string') {
      // A model may give the answer text rather than its index.
      const index = options.findIndex(
        (option) => option.toLowerCase() === rawAnswer.trim().toLowerCase(),
      );
      if (index !== -1) answer = index;
    }
    items.push({
      question,
      options,
      answer,
      ...(text(item.explanation)
        ? { explanation: text(item.explanation)! }
        : {}),
    });
  }
  return items.length > 0 ? items : null;
}

/** Every structured answer a message contains, in order of appearance. */
export function parseStructuredAnswers(markdown: string): StructuredAnswer[] {
  const answers: StructuredAnswer[] = [];
  for (const match of markdown.matchAll(FENCE)) {
    const body = match[1]?.trim();
    if (!body) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      continue;
    }
    // Quiz first: a question object also has text fields that look like a card.
    const quiz = parseQuiz(parsed);
    if (quiz) {
      answers.push({ kind: 'quiz', items: quiz });
      continue;
    }
    const cards = parseCards(parsed);
    if (cards) answers.push({ kind: 'cards', items: cards });
  }
  return answers;
}
