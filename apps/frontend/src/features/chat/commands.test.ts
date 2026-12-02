import { describe, expect, it } from 'vitest';

import {
  applyCommand,
  CHAT_COMMANDS,
  commandQuery,
  filterCommands,
  promptCommand,
  type ChatCommand,
} from './commands';

const explain = CHAT_COMMANDS.find((command) => command.id === 'explain')!;

describe('commandQuery', () => {
  it('opens on a slash at the start of the line', () => {
    expect(commandQuery('/', 1)).toEqual({ query: '', start: 0 });
    expect(commandQuery('/qui', 4)).toEqual({ query: 'qui', start: 0 });
  });

  it('opens after a space, mid-line', () => {
    expect(commandQuery('Explain this /su', 16)).toEqual({
      query: 'su',
      start: 13,
    });
  });

  it('stays closed inside a word or a URL', () => {
    expect(commandQuery('and/or', 7)).toBeNull();
    expect(commandQuery('https://example.com/quiz', 24)).toBeNull();
  });

  it('is per line: a slash on a previous line does not count', () => {
    expect(commandQuery('/quiz\nsecond line', 18)).toBeNull();
    expect(commandQuery('/quiz\n/two words', 16)).toBeNull();
  });

  it('ignores typed spaces after the command name', () => {
    expect(commandQuery('/quiz me', 8)).toBeNull();
  });
});

describe('filterCommands', () => {
  it('lists everything for an empty query', () => {
    expect(filterCommands('')).toHaveLength(CHAT_COMMANDS.length);
  });

  it('matches name, label and description', () => {
    expect(filterCommands('quiz').map((command) => command.id)).toContain(
      'quiz',
    );
    expect(filterCommands('flashcards').map((command) => command.id)).toContain(
      'cards',
    );
    expect(filterCommands('socratic').map((command) => command.id)).toEqual([
      'socratic',
    ]);
  });

  it('returns nothing when nothing matches', () => {
    expect(filterCommands('zzz')).toEqual([]);
  });
});

describe('applyCommand', () => {
  const command: ChatCommand = explain;

  it('replaces the token with the template', () => {
    const result = applyCommand('/exp', 0, 4, command);
    expect(result.text).toBe(command.template);
    expect(result.caret).toBe(command.template.length);
  });

  it('keeps text typed after the token', () => {
    const result = applyCommand('/exp about cells', 0, 4, command);
    expect(result.text).toBe(`${command.template} about cells`);
  });

  it('keeps text before a mid-line command and separates it', () => {
    const result = applyCommand('Chapter 3 /su', 10, 13, command);
    expect(result.text).toBe(`Chapter 3 ${command.template}`);
  });

  it('places the caret at the end of the inserted template', () => {
    const result = applyCommand('/exp', 0, 4, command);
    expect(result.text.slice(0, result.caret)).toBe(command.template);
  });
});

describe('promptCommand', () => {
  it('turns a saved prompt into a / command with its body as the template', () => {
    const command = promptCommand({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Explain like I am 12',
      body: 'Explain {{topic}} for a beginner.',
      variables: ['topic'],
    });
    expect(command).toMatchObject({
      source: 'saved',
      name: 'explain-like-i-am-12',
      label: 'Explain like I am 12',
      template: 'Explain {{topic}} for a beginner.',
    });
    expect(command.description).toBe('Asks for topic');
  });

  it('describes a variable-free prompt as a saved prompt', () => {
    const command = promptCommand({
      id: 'p1',
      name: 'Quiz me',
      body: 'Quiz me on this.',
      variables: [],
    });
    expect(command.description).toBe('Your saved prompt');
  });
});
