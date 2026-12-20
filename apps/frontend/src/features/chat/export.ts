/**
 * A conversation as Markdown: the questions, the answers, and the sources each
 * answer drew on. Built from the same message rows the chat renders, so an
 * export is the transcript — no hidden re-generation, no lost citations.
 */
export interface ExportableSource {
  number?: number;
  title?: string;
  page?: number | null;
  cited?: boolean;
}

export interface ExportableMessage {
  role: 'user' | 'assistant';
  kind?: string | null;
  content: string;
  sources?: unknown[] | null;
}

function sourcesOf(message: ExportableMessage): ExportableSource[] {
  if (!Array.isArray(message.sources)) return [];
  return message.sources.filter(
    (source): source is ExportableSource =>
      typeof source === 'object' &&
      source !== null &&
      typeof (source as { title?: unknown }).title === 'string',
  );
}

export function conversationMarkdown(input: {
  title: string;
  workspaceName?: string | null;
  exportedAt?: Date;
  messages: readonly ExportableMessage[];
}): string {
  const lines: string[] = [`# ${input.title}`, ''];
  const meta: string[] = [];
  if (input.workspaceName) meta.push(`Topic: ${input.workspaceName}`);
  meta.push(
    `Exported ${(input.exportedAt ?? new Date()).toISOString().slice(0, 10)}`,
  );
  lines.push(`_${meta.join(' · ')}_`, '');

  for (const message of input.messages) {
    // Error turns are failed requests, not part of the conversation's content.
    if (message.kind === 'error') continue;
    lines.push(message.role === 'user' ? '## You' : '## Nexus', '');
    lines.push(message.content.trim(), '');
    if (message.role === 'assistant') {
      const sources = sourcesOf(message);
      const listed = sources.some((source) => source.cited === false)
        ? sources.filter((source) => source.cited !== false)
        : sources;
      if (listed.length > 0) {
        lines.push('Sources:', '');
        listed.forEach((source, index) => {
          const page =
            typeof source.page === 'number' ? ` (p. ${source.page})` : '';
          lines.push(
            `${source.number ?? index + 1}. ${source.title ?? 'Source'}${page}`,
          );
        });
        lines.push('');
      }
    }
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

/** A safe filename for the export: the title, trimmed, with an .md suffix. */
export function conversationFileName(title: string): string {
  const slug = title
    .trim()
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 80)
    .trim();
  return `${slug || 'conversation'}.md`;
}
