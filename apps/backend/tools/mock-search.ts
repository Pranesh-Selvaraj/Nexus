/**
 * Deterministic web-search stub for the e2e stack (phase 15b).
 *
 * Implements the `RESEARCH_SEARCH_ENDPOINT` contract:
 *   POST /search  { query, limit } -> { results: [{ url, title, snippet }] }
 * and also serves two readable articles at the returned local URLs, so the
 * whole propose -> approve -> SSRF-guarded ingest -> evidence-lane flow runs
 * without touching the internet.
 *
 * Usage: pnpm --filter @nexus/backend exec tsx tools/mock-search.ts
 */
import { createServer } from 'node:http';

const PORT = Number(process.env.MOCK_SEARCH_PORT ?? 3311);

const ARTICLES: Record<string, { title: string; body: string[] }> = {
  'photosynthesis-primer': {
    title: 'Researched Photosynthesis Primer',
    body: [
      'Photosynthesis converts light energy into chemical energy stored in sugars.',
      'Chlorophyll inside chloroplasts absorbs light, and the light-dependent reactions split water while releasing oxygen.',
      'The Calvin cycle then fixes carbon dioxide into glucose using the energy carriers made in the light reactions.',
      'A learner can test understanding by tracing where the oxygen, carbon and electrons end up.',
    ],
  },
  'attention-guide': {
    title: 'Researched Attention Guide',
    body: [
      'Attention lets a transformer weigh every token against every other token in a sequence.',
      'Queries, keys and values are projections of the input, and scaled dot-product attention compares queries with keys.',
      'Multi-head attention runs several attention maps in parallel so each head can focus on different relationships.',
      'Positional encodings preserve order because attention itself is permutation-invariant.',
    ],
  },
};

function htmlFor(slug: string): string {
  const article = ARTICLES[slug] ??
    ARTICLES['photosynthesis-primer'] ?? {
      title: 'Fallback article',
      body: ['Photosynthesis and attention are both worth studying in detail.'],
    };
  const paragraphs = Array.from(
    { length: 10 },
    (_unused, index) =>
      `<p>Section ${index + 1}: ${article.body[index % article.body.length]}</p>`,
  ).join('\n');
  return `<!doctype html><html><head><title>${article.title}</title></head>
<body><article><h1>${article.title}</h1>${paragraphs}</article></body></html>`;
}

function json(
  res: import('node:http').ServerResponse,
  body: unknown,
  status = 200,
): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
  if (req.method === 'GET' && url.pathname === '/health') {
    return json(res, { ok: true });
  }
  if (req.method === 'GET' && url.pathname.startsWith('/articles/')) {
    const slug = url.pathname.slice('/articles/'.length);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(htmlFor(slug));
    return;
  }
  if (req.method === 'POST' && url.pathname === '/search') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      // The query is accepted but not used: the suite needs stable candidates
      // for its photosynthesis topic. A non-article PDF is included so the
      // candidate filter is exercised too.
      const base = `http://127.0.0.1:${PORT}`;
      json(res, {
        results: [
          {
            url: `${base}/articles/photosynthesis-primer`,
            title: 'Researched Photosynthesis Primer',
            snippet:
              'Chlorophyll captures light energy and the Calvin cycle fixes carbon dioxide.',
          },
          {
            url: `${base}/articles/attention-guide`,
            title: 'Researched Attention Guide',
            snippet:
              'Queries, keys and values explain how transformer attention works.',
          },
          {
            url: `${base}/articles/whitepaper.pdf`,
            title: 'A PDF that should not be proposed',
            snippet: 'Binary download; the SSRF pipeline only reads pages.',
          },
        ],
      });
    });
    return;
  }
  json(res, { error: 'not found' }, 404);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[mock-search] listening on http://127.0.0.1:${PORT}`);
});
