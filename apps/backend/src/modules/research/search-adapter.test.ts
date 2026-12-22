import { afterEach, describe, expect, it } from 'vitest';

import { createServer, type Server } from 'node:http';

import {
  createHttpSearchAdapter,
  parseSearchApiResponse,
  searchWeb,
  setResearchSearchAdapter,
} from './search-adapter.js';

const servers: Server[] = [];

afterEach(async () => {
  setResearchSearchAdapter(undefined);
  await Promise.all(
    servers
      .splice(0)
      .map(
        (server) =>
          new Promise<void>((resolve) => server.close(() => resolve())),
      ),
  );
});

describe('search adapter', () => {
  it('normalises the common result shapes', () => {
    expect(
      parseSearchApiResponse({
        results: [
          {
            url: 'https://example.org/a',
            title: '  A   title ',
            content: 'A snippet',
          },
          { link: 'https://example.org/b', name: 'B', description: 'B desc' },
          { url: '' },
        ],
      }),
    ).toEqual([
      {
        url: 'https://example.org/a',
        title: 'A title',
        snippet: 'A snippet',
      },
      {
        url: 'https://example.org/b',
        title: 'B',
        snippet: 'B desc',
      },
    ]);
  });

  it('calls a configured HTTP endpoint and truncates to the limit', async () => {
    const server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        const parsed = JSON.parse(body) as { query: string; limit: number };
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            results: [
              { url: `https://example.org/${parsed.query}`, title: 'One' },
              { url: 'https://example.org/two', title: 'Two' },
            ],
          }),
        );
      });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    servers.push(server);
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const adapter = createHttpSearchAdapter(`http://127.0.0.1:${port}/search`);
    const results = await searchWeb('hybrid retrieval', {
      limit: 1,
      adapter,
    });
    expect(results).toEqual([
      {
        url: 'https://example.org/hybrid retrieval',
        title: 'One',
        snippet: '',
      },
    ]);
  });

  it('fails clearly when no adapter is configured', async () => {
    setResearchSearchAdapter(null);
    const originalEndpoint = process.env.RESEARCH_SEARCH_ENDPOINT;
    const originalTavily = process.env.TAVILY_API_KEY;
    delete process.env.RESEARCH_SEARCH_ENDPOINT;
    delete process.env.TAVILY_API_KEY;
    try {
      await expect(searchWeb('anything')).rejects.toThrow(
        /Web search is not configured/,
      );
    } finally {
      if (originalEndpoint !== undefined) {
        process.env.RESEARCH_SEARCH_ENDPOINT = originalEndpoint;
      }
      if (originalTavily !== undefined) {
        process.env.TAVILY_API_KEY = originalTavily;
      }
    }
  });
});
