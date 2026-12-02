import { promptSlug } from '@nexus/contracts';

/**
 * The composer is a command surface, not just a text box.
 *
 * Typing `/` at the start of the current line opens a short, searchable list of
 * learning moves. Each one is a real instruction with a fixed shape - it
 * produces a prompt, not a magic action - so the learner still sees and can
 * edit what will be asked. Keeping this pure makes the matching rules testable
 * without a browser.
 */

export interface ChatCommand {
  id: string;
  /** Where the command came from: built in, or the learner's prompt library. */
  source?: 'builtin' | 'saved';
  /** What the learner types after the slash. */
  name: string;
  label: string;
  description: string;
  /** Text inserted into the composer. */
  template: string;
}

export const CHAT_COMMANDS: readonly ChatCommand[] = [
  {
    id: 'explain',
    name: 'explain',
    label: 'Explain simply',
    description: 'Plain words, one example, one counter-example.',
    template:
      'Explain this in plain words, then give one example and one counter-example.',
  },
  {
    id: 'quiz',
    name: 'quiz',
    label: 'Quiz me',
    description: 'Three questions, answers held back until you reply.',
    template:
      'Quiz me on this with 3 questions of increasing difficulty. Ask them one at a time and do not reveal the answers until I have answered.',
  },
  {
    id: 'cards',
    name: 'cards',
    label: 'Make flashcards',
    description: 'Five front/back pairs you can review later.',
    template:
      'Turn this into 5 flashcards. Give each as "Front:" and "Back:" on separate lines, and keep the wording of my sources.',
  },
  {
    id: 'summarise',
    name: 'summarise',
    label: 'Summarise to remember',
    description: 'Five bullets, then what is worth memorising.',
    template:
      'Summarise this in 5 bullets, then list the parts worth memorising and why.',
  },
  {
    id: 'socratic',
    name: 'socratic',
    label: 'Socratic tutor',
    description: 'Asks one question at a time and waits for you.',
    template:
      'Be a Socratic tutor for this topic. Ask me one question at a time, wait for my answer, then respond to what I actually said.',
  },
  {
    id: 'check',
    name: 'check',
    label: 'Check my understanding',
    description: 'Finds gaps in my explanation and points at sources.',
    template:
      'Here is my explanation. Point out what is wrong or missing, cite the sources that disagree, and ask one follow-up question.',
  },
];

/**
 * A saved prompt as a composer command. The slug keeps `/` names typeable; the
 * body is the template, so variables are parsed by the same rules the library
 * uses.
 */
export function promptCommand(prompt: {
  id: string;
  name: string;
  body: string;
  description?: string | null;
  variables: readonly string[];
}): ChatCommand {
  return {
    id: `prompt:${prompt.id}`,
    source: 'saved',
    name: promptSlug(prompt.name),
    label: prompt.name,
    description:
      prompt.description ??
      (prompt.variables.length > 0
        ? `Asks for ${prompt.variables.join(', ')}`
        : 'Your saved prompt'),
    template: prompt.body,
  };
}

/**
 * The active command query, when the caret sits in a `/word` token at the
 * start of a line. Returns the offset where the token starts so insertion can
 * replace exactly that text.
 */
export function commandQuery(
  input: string,
  caret: number,
): { query: string; start: number } | null {
  const before = input.slice(0, caret);
  const lineStart = before.lastIndexOf('\n') + 1;
  const line = before.slice(lineStart);
  const match = /(?:^|\s)\/([a-z]*)$/i.exec(line);
  if (!match) return null;
  const tokenStartInLine = line.length - match[1]!.length - 1;
  return { query: match[1] ?? '', start: lineStart + tokenStartInLine };
}

/** Commands matching a query by name, label or description. */
export function filterCommands(
  query: string,
  commands: readonly ChatCommand[] = CHAT_COMMANDS,
): ChatCommand[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [...commands];
  return commands.filter((command) =>
    `${command.name} ${command.label} ${command.description}`
      .toLowerCase()
      .includes(needle),
  );
}

/**
 * Replace the `/token` with the command's template. The command text is placed
 * before anything already typed after the token, so a half-written question is
 * not lost.
 */
export function applyCommand(
  input: string,
  start: number,
  caret: number,
  command: ChatCommand,
): { text: string; caret: number } {
  const before = input.slice(0, start);
  const after = input.slice(caret);
  const needsSpace = before !== '' && !before.endsWith(' ');
  const prefix = needsSpace ? ' ' : '';
  const suffix = after.startsWith(' ') || after === '' ? '' : ' ';
  const text = `${before}${prefix}${command.template}${suffix}${after}`;
  return {
    text,
    caret: before.length + prefix.length + command.template.length,
  };
}
