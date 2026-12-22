import { getSetting } from '../settings/settings.service.js';
import { getOpenAIClient, sessionHeaders } from './openai-client.js';
import { assertChatConfigured } from '../ingestion/embedding.service.js';

const FOLLOW_UPS_SYSTEM_PROMPT = [
  'You suggest short follow-up questions a learner might ask next.',
  'Reply ONLY with JSON of the shape {"follow_ups": ["…", "…", "…"]}.',
  'At most 3 questions, each a single sentence under 90 characters, no numbering, no quotes inside the strings.',
  'Base them strictly on the question and answer given; do not invent facts outside them.',
].join(' ');

/**
 * Read `follow_ups` out of a model reply, tolerating code fences and prose
 * around the JSON. Anything that is not a usable list comes back empty — a
 * suggestion the learner cannot trust is worse than no suggestion.
 */
export function parseFollowUps(raw: string): string[] {
  const text = raw.trim();
  if (!text) return [];
  let candidates: unknown[] = [];
  const unfenced = text.replace(/```(?:json)?/gi, '').trim();
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try {
      const parsed: unknown = JSON.parse(unfenced.slice(start, end + 1));
      if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        const list = record.follow_ups ?? record.followUps ?? record.items;
        if (Array.isArray(list)) candidates = list;
      }
    } catch {
      // fall through to the line parser
    }
  }
  if (candidates.length === 0) {
    // Plain lines: "1. ..." or "- ..." if present; otherwise a bare list only
    // when the reply is more than one line (a lone sentence is a refusal, not
    // a suggestion).
    const lines = unfenced.split(/\r?\n/);
    const listed = lines
      .filter((line) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(line))
      .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim());
    const bare = lines
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('{'));
    candidates = listed.length > 0 ? listed : bare.length >= 2 ? bare : [];
  }
  const seen = new Set<string>();
  const items: string[] = [];
  for (const value of candidates) {
    if (typeof value !== 'string') continue;
    const clean = value
      .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (clean.length < 3 || clean.length > 160) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(clean);
    if (items.length >= 3) break;
  }
  return items;
}

export async function generateFollowUps(params: {
  question: string;
  answer: string;
  sessionId?: string;
}): Promise<string[]> {
  if ((await getSetting('chat.followUps')) !== 'true') return [];
  try {
    await assertChatConfigured();
    const client = await getOpenAIClient('chat');
    const model = await getSetting('openai.model');
    const completion = await client.chat.completions.create(
      {
        model,
        temperature: 0.4,
        messages: [
          { role: 'system', content: FOLLOW_UPS_SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              `Question: ${params.question.slice(0, 1000)}`,
              `Answer: ${params.answer.slice(0, 4000)}`,
              'Suggest up to 3 follow-up questions. Reply with ONLY the JSON object.',
            ].join('\n\n'),
          },
        ],
      },
      params.sessionId ? sessionHeaders(params.sessionId) : undefined,
    );
    return parseFollowUps(completion.choices[0]?.message?.content ?? '');
  } catch {
    // Follow-ups are a nicety: an unconfigured or unhappy provider shows nothing.
    return [];
  }
}
