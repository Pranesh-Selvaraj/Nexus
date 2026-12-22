import { ApiError } from '../../platform/errors.js';

/**
 * Pluggable web search for the source scout (phase 15b).
 *
 * The rest of the pipeline (proposal, approval, SSRF-guarded fetch) does not
 * care where search results came from. A deployment configures either:
 *
 * - `RESEARCH_SEARCH_ENDPOINT` - a small JSON endpoint you host or subscribe to
 *   that accepts `POST { query, limit }` and returns
 *   `{ results: [{ url, title, snippet }] }` (an array is accepted too);
 * - `TAVILY_API_KEY` - Tavily's hosted search API.
 *
 * Tests and alternative providers can inject an adapter through
 * `setResearchSearchAdapter` (or pass one directly to `searchWeb`). When
 * neither is configured, proposing research fails with a clear 503 instead of
 * silently returning no sources.
 */
export interface SearchResult {
  url: string;
  title: string;
  snippet: string;
}

export interface SearchAdapter {
  /** Short identifier used in diagnostics and tests (`http`, `tavily`). */
  name: string;
  search(
    query: string,
    options: { limit: number; signal?: AbortSignal },
  ): Promise<SearchResult[]>;
}

const SEARCH_TIMEOUT_MS = 15_000;

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/**
 * Normalise the common search response shapes into SearchResult[].
 *
 * Accepting several field names keeps the HTTP adapter usable with SearXNG
 * (`results[].url/title/content`), Tavily (`results[].url/title/content`) and
 * hand-rolled JSON (`{ results: [{ url, title, snippet }] }` or a bare array).
 */
export function parseSearchApiResponse(payload: unknown): SearchResult[] {
  const list = Array.isArray(payload)
    ? payload
    : payload &&
        typeof payload === 'object' &&
        Array.isArray((payload as { results?: unknown }).results)
      ? ((payload as { results: unknown[] }).results ?? [])
      : [];

  const results: SearchResult[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const url =
      cleanText(record.url) || cleanText(record.link) || cleanText(record.href);
    if (!url) continue;
    const title = cleanText(record.title) || cleanText(record.name) || url;
    const snippet =
      cleanText(record.snippet) ||
      cleanText(record.content) ||
      cleanText(record.description) ||
      cleanText(record.excerpt);
    results.push({ url, title, snippet });
  }
  return results;
}

/** JSON endpoint adapter used by `RESEARCH_SEARCH_ENDPOINT` and tests. */
export function createHttpSearchAdapter(
  endpoint: string,
  apiKey?: string,
): SearchAdapter {
  return {
    name: 'http',
    async search(query, { limit, signal }) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
      const onAbort = () => controller.abort();
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json',
            ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
          },
          body: JSON.stringify({ query, limit }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new ApiError(
            `Web search failed (${response.status}). Check the search provider configuration.`,
            502,
          );
        }
        return parseSearchApiResponse(await response.json()).slice(0, limit);
      } catch (err) {
        if (err instanceof ApiError) throw err;
        if (controller.signal.aborted && !signal?.aborted) {
          throw new ApiError('Web search timed out. Try again.', 504);
        }
        throw new ApiError(
          'Web search is unreachable. Check the search provider configuration.',
          502,
        );
      } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', onAbort);
      }
    },
  };
}

/** Hosted Tavily adapter used when `TAVILY_API_KEY` is set. */
export function createTavilySearchAdapter(apiKey: string): SearchAdapter {
  return {
    name: 'tavily',
    async search(query, { limit, signal }) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
      const onAbort = () => controller.abort();
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        const response = await fetch('https://api.tavily.com/search', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            api_key: apiKey,
            query,
            max_results: limit,
            search_depth: 'basic',
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new ApiError(
            `Web search failed (${response.status}). Check TAVILY_API_KEY.`,
            502,
          );
        }
        return parseSearchApiResponse(await response.json()).slice(0, limit);
      } catch (err) {
        if (err instanceof ApiError) throw err;
        if (controller.signal.aborted && !signal?.aborted) {
          throw new ApiError('Web search timed out. Try again.', 504);
        }
        throw new ApiError(
          'Web search is unreachable. Check TAVILY_API_KEY.',
          502,
        );
      } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', onAbort);
      }
    },
  };
}

let overrideAdapter: SearchAdapter | null | undefined;

/** Test seam: pass an adapter to force it, or `undefined` to reset. */
export function setResearchSearchAdapter(
  adapter: SearchAdapter | null | undefined,
): void {
  overrideAdapter = adapter;
}

/** The configured adapter, or null when web search is not set up. */
export function getResearchSearchAdapter(): SearchAdapter | null {
  if (overrideAdapter !== undefined) return overrideAdapter;
  const endpoint = process.env.RESEARCH_SEARCH_ENDPOINT?.trim();
  if (endpoint) {
    return createHttpSearchAdapter(
      endpoint,
      process.env.RESEARCH_SEARCH_API_KEY?.trim() || undefined,
    );
  }
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  if (tavilyKey) return createTavilySearchAdapter(tavilyKey);
  return null;
}

export async function searchWeb(
  query: string,
  options: {
    limit?: number;
    signal?: AbortSignal;
    adapter?: SearchAdapter;
  } = {},
): Promise<SearchResult[]> {
  const adapter = options.adapter ?? getResearchSearchAdapter();
  if (!adapter) {
    throw new ApiError(
      'Web search is not configured. Set RESEARCH_SEARCH_ENDPOINT or TAVILY_API_KEY to let Nexus research the web.',
      503,
    );
  }
  const limit = Math.min(Math.max(options.limit ?? 5, 1), 8);
  return adapter.search(query, {
    limit,
    ...(options.signal ? { signal: options.signal } : {}),
  });
}
