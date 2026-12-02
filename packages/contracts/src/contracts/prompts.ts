import { z } from 'zod';

/**
 * Saved prompts with `{{variables}}`.
 *
 * A repeated study instruction ("explain this as if I were twelve, then quiz me
 * on the three hardest terms") should be one keystroke, not a retyped paragraph.
 * A prompt is personal, has a name, and may declare variables the composer asks
 * for before inserting.
 *
 * The parsing and filling rules live here, next to the schema, because the
 * server validates a body and the client renders the form from the same rules.
 */

export const PROMPT_NAME_MAX = 80;
export const PROMPT_BODY_MAX = 8000;
export const PROMPT_VARIABLE_MAX = 40;

/** `{{name}}` where name is a short identifier; anything else is left alone. */
const VARIABLE_RE = /\{\{\s*([a-zA-Z0-9_]{1,32})\s*\}\}/g;

/** Variable names in the order they first appear, without duplicates. */
export function parsePromptVariables(body: string): string[] {
  const names: string[] = [];
  for (const match of body.matchAll(VARIABLE_RE)) {
    const name = match[1];
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/**
 * Fill a prompt's variables. Missing or blank values are left as the literal
 * `{{name}}`, so a half-filled prompt is obviously incomplete rather than
 * silently containing an empty instruction.
 */
export function fillPromptTemplate(
  body: string,
  values: Readonly<Record<string, string>>,
): string {
  return body.replace(VARIABLE_RE, (match, name: string) => {
    const value = values[name]?.trim();
    return value ? value : match;
  });
}

/** A name usable as a `/command`: lowercase, single dashes, no punctuation. */
export function promptSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'prompt'
  );
}

export const promptSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  body: z.string(),
  description: z.string().nullable().optional(),
  /** Variable names the composer must ask for, in order. */
  variables: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Prompt = z.infer<typeof promptSchema>;

export const promptInputSchema = z.object({
  name: z.string().trim().min(1).max(PROMPT_NAME_MAX),
  body: z.string().trim().min(1).max(PROMPT_BODY_MAX),
  description: z.string().trim().max(280).optional(),
  variables: z.array(z.string().max(PROMPT_VARIABLE_MAX)).max(20).optional(),
});
export type PromptInput = z.infer<typeof promptInputSchema>;

export const promptUpdateSchema = promptInputSchema.partial().extend({
  id: z.string().uuid(),
});
export type PromptUpdate = z.infer<typeof promptUpdateSchema>;
