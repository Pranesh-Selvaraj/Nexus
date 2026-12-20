/** A short window around the first match, flattened to one line for a result list. */
export function snippetAround(content: string, query: string): string {
  const flat = content.replace(/\s+/g, ' ').trim();
  const index = flat.toLowerCase().indexOf(query.toLowerCase());
  if (index === -1) return flat.slice(0, 160);
  const start = Math.max(0, index - 60);
  const end = Math.min(flat.length, index + query.length + 100);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
}
