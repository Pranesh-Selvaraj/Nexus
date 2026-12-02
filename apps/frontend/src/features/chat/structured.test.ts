import { describe, expect, it } from 'vitest';

import { parseStructuredAnswers } from './structured';

const fence = (value: unknown) =>
  'Here you go...\n\n```json\n' + JSON.stringify(value) + '\n```\n';

describe('parseStructuredAnswers', () => {
  it('reads a bare array of cards', () => {
    expect(
      parseStructuredAnswers(
        fence([
          { front: 'What is entropy?', back: 'Disorder.' },
          { term: 'Enthalpy', definition: 'Heat content.' },
        ]),
      ),
    ).toEqual([
      {
        kind: 'cards',
        items: [
          { front: 'What is entropy?', back: 'Disorder.' },
          { front: 'Enthalpy', back: 'Heat content.' },
        ],
      },
    ]);
  });

  it('reads a wrapped cards object', () => {
    const [answer] = parseStructuredAnswers(
      fence({ cards: [{ front: 'Q', back: 'A' }] }),
    );
    expect(answer?.kind).toBe('cards');
  });

  it('reads quiz questions with an index or the answer text', () => {
    const [answer] = parseStructuredAnswers(
      fence({
        questions: [
          { question: 'Which gas?', options: ['O2', 'CO2'], answer: 1 },
          {
            question: 'Which unit?',
            options: ['Joule', 'Watt'],
            answer: 'Watt',
          },
        ],
      }),
    );
    expect(answer).toEqual({
      kind: 'quiz',
      items: [
        { question: 'Which gas?', options: ['O2', 'CO2'], answer: 1 },
        {
          question: 'Which unit?',
          options: ['Joule', 'Watt'],
          answer: 1,
        },
      ],
    });
  });

  it('does not mistake a quiz for cards', () => {
    const answers = parseStructuredAnswers(
      fence([{ question: 'Why?', options: ['a', 'b'], answer: 0 }]),
    );
    expect(answers.map((answer) => answer.kind)).toEqual(['quiz']);
  });

  it('ignores malformed, empty and unrelated blocks', () => {
    expect(parseStructuredAnswers('```json\nnot json\n```')).toEqual([]);
    expect(parseStructuredAnswers(fence({ something: 'else' }))).toEqual([]);
    expect(parseStructuredAnswers(fence([{ front: 'only a front' }]))).toEqual(
      [],
    );
    expect(parseStructuredAnswers('plain answer, no fences')).toEqual([]);
  });

  it('caps the number of items', () => {
    const many = Array.from({ length: 40 }, (_, index) => ({
      front: `Q${index}`,
      back: `A${index}`,
    }));
    const [answer] = parseStructuredAnswers(fence(many));
    expect(answer?.kind).toBe('cards');
    if (answer?.kind === 'cards') expect(answer.items).toHaveLength(20);
  });
});
