/**
 * A user-facing sentence for a failed ingestion, without the raw error.
 *
 * Node's error text carries absolute server paths (`ENOENT: ... open
 * '/tmp/nexus-dev-uploads/...'`), which is both noise in a notification and an
 * unnecessary disclosure of the server's layout. The webhook and the document's
 * error column keep the technical message; the notification gets a sentence a
 * learner can act on.
 */
export function describeFailure(
  error: unknown,
  fileName?: string | null,
): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const name = fileName ? `“${fileName}”` : 'A source';
  if (/ENOENT|no such file/i.test(raw)) {
    return `${name} is no longer on the server. Upload it again to index it.`;
  }
  if (/EACCES|permission denied/i.test(raw)) {
    return `${name} could not be read by the server.`;
  }
  if (/password|encrypted/i.test(raw)) {
    return `${name} is password-protected and could not be read.`;
  }
  if (/not supported|unsupported|mime/i.test(raw)) {
    return `${name} is not a supported file type.`;
  }
  if (/timed? ?out|ETIMEDOUT/i.test(raw)) {
    return `${name} took too long to index. Try again or use a smaller file.`;
  }
  // Keep the first sentence, minus absolute paths and quoted file locations.
  const cleaned = raw
    .replace(/'\/[^']*'/g, '')
    // A path stops before a sentence-ending period; interior dots stay.
    .replace(/\/[^\s:'"]*[^\s:'".]|\/[^\s:'"]/g, '')
    .replace(/\s+([.,;!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const firstSentence = cleaned.split(/(?<=[.!?])\s/)[0] ?? cleaned;
  if (!firstSentence) return `${name} could not be indexed.`;
  return `${name} could not be indexed: ${firstSentence.slice(0, 120)}`;
}
