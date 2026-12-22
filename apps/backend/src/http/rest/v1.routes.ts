import { randomUUID } from 'node:crypto';

import { Router, type Request, type Response } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { AskResult, Source } from '@nexus/contracts';
import {
  resolveTopicFromRequest,
  splitChatRequest,
  openAiChatRequestSchema,
  askInputSchema,
  createNoteInputSchema,
  dueCardsInputSchema,
  ingestUrlInputSchema,
  reviewCardInputSchema,
  searchQuerySchema,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { workspaceAccessPredicate } from '../../modules/workspaces/access.service.js';
import {
  documents,
  notes,
  workspaces,
} from '../../platform/db/schema/index.js';
import {
  authenticateApiKey,
  requireApiKey,
} from '../../platform/auth/api-key.js';
import {
  answerQuestion,
  assertWorkspaceOwner,
  searchWorkspace,
} from '../../modules/chat/api.service.js';
import { ApiError, sendApiError } from '../../platform/errors.js';
import { assertWorkspaceAccess } from '../../modules/workspaces/access.service.js';
import { toDocumentDTO } from '../../shared/dto.js';
import { upload } from '../../shared/multer.js';
import { ingestUpload } from '../../modules/documents/upload.service.js';
import {
  listDueCards,
  submitCardReview,
} from '../../modules/study/review.service.js';
import { ingestUrlForWorkspace } from '../../modules/ingestion/url-ingest.service.js';
import { streamAnswer } from '../../modules/chat/llm.service.js';
import { recordApiUsage } from '../../modules/usage/api-usage.service.js';
import { consumeModelBudget } from '../../modules/usage/budget.service.js';
import {
  retrieveForChat,
  validateCitations,
} from '../../modules/retrieval/service.js';

const workspaceQuerySchema = z.object({ workspaceId: z.string().uuid() });

/** One SSE chunk in the OpenAI chat-completions streaming shape. */
function chunkOf(
  id: string,
  created: number,
  model: string,
  delta: Record<string, unknown>,
  finishReason: string | null = null,
) {
  return {
    id,
    object: 'chat.completion.chunk',
    created,
    model,
    choices: [{ index: 0, delta, finish_reason: finishReason }],
  };
}

/** Marks the sources the answer actually cited, for the `nexus` extension. */
function citedSources(answer: string, sources: readonly Source[]): Source[] {
  const cited = new Set(validateCitations(answer, sources.length));
  return sources.map((source, index) => ({
    ...source,
    cited: cited.has(index + 1),
  }));
}

const searchRequestSchema = searchQuerySchema.extend({
  workspaceId: z.string().uuid(),
});

/** The key middleware always sets `apiKey`; this narrows it without `!`. */
function identityOf(req: Request): { userId: string } {
  if (!req.apiKey) throw new ApiError('Missing API key', 401);
  return { userId: req.apiKey.userId };
}

/** Maps a service error onto the wire; unknown failures stay 500s. */
function sendError(res: Response, err: unknown): void {
  if (sendApiError(res, err)) return;
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: 'Invalid request', issues: err.issues });
    return;
  }
  // The provider refusing to answer is a gateway problem for the caller.
  if (err instanceof Error && /not configured|API key/i.test(err.message)) {
    res.status(502).json({ error: err.message });
    return;
  }
  res
    .status(500)
    .json({ error: err instanceof Error ? err.message : 'Request failed' });
}

/**
 * Public REST surface (P-5). Mounted under /api/v1 and authenticated by API
 * key only - a browser session cookie is deliberately not accepted here, so
 * an integration cannot be driven by a CSRF'd request.
 */
export function apiV1Router(): Router {
  const router = Router();

  // Any live key may inspect itself and its granted scopes.
  router.get('/me', authenticateApiKey, (req, res) => {
    const identity = req.apiKey;
    res.json({
      userId: identity?.userId,
      apiKeyId: identity?.apiKeyId,
      scopes: identity?.scopes ?? [],
    });
  });

  router.get(
    '/workspaces',
    requireApiKey('documents:read'),
    async (req, res) => {
      try {
        const { userId } = identityOf(req);
        const rows = await db
          .select({
            id: workspaces.id,
            name: workspaces.name,
            description: workspaces.description,
            metadata: workspaces.metadata,
            createdAt: workspaces.createdAt,
            // Fully qualify the outer column: an interpolated `${workspaces.id}`
            // renders as a bare `"id"` inside the subquery, which resolves to
            // `documents.id` and always counts zero.
            documentCount: sql<number>`(
            SELECT count(*)::int FROM documents d
            WHERE d.workspace_id = "workspaces"."id"
              AND d.status <> 'deleted'
          )`,
          })
          .from(workspaces)
          .where(workspaceAccessPredicate(userId))
          .orderBy(desc(workspaces.createdAt));
        res.json({
          workspaces: rows.map((row) => ({
            id: row.id,
            name: row.name,
            description: row.description,
            documentCount: Number(row.documentCount),
            createdAt: row.createdAt.toISOString(),
            metadata: row.metadata ?? null,
          })),
        });
      } catch (err) {
        sendError(res, err);
      }
    },
  );

  router.get(
    '/documents',
    requireApiKey('documents:read'),
    async (req, res) => {
      try {
        const parsed = workspaceQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          res.status(400).json({ error: 'workspaceId is required' });
          return;
        }
        const { userId } = identityOf(req);
        const [workspace] = await db
          .select({ id: workspaces.id })
          .from(workspaces)
          .where(
            and(
              eq(workspaces.id, parsed.data.workspaceId),
              workspaceAccessPredicate(userId),
            ),
          )
          .limit(1);
        if (!workspace) {
          res.status(404).json({ error: 'Workspace not found' });
          return;
        }
        const rows = await db
          .select()
          .from(documents)
          .where(eq(documents.workspaceId, workspace.id))
          .orderBy(desc(documents.createdAt));
        res.json({ documents: rows.map((row) => toDocumentDTO(row)) });
      } catch (err) {
        sendError(res, err);
      }
    },
  );

  /**
   * Multipart upload. The bytes go through exactly the same admission as the
   * UI (`ingestUpload`): magic-byte format, zip/vision limits, duplicate hash,
   * server-generated path, queue. A duplicate is a 200 with `duplicate: true`.
   */
  router.post(
    '/documents',
    requireApiKey('documents:write'),
    upload.single('file'),
    async (req, res) => {
      try {
        const workspaceId =
          (req.body as { workspaceId?: unknown } | undefined)?.workspaceId ??
          req.query.workspaceId;
        const result = await ingestUpload({
          workspaceId,
          userId: identityOf(req).userId,
          file: req.file
            ? { buffer: req.file.buffer, originalname: req.file.originalname }
            : undefined,
        });
        res.status(result.duplicate ? 200 : 201).json(result);
      } catch (err) {
        sendError(res, err);
      }
    },
  );

  /**
   * Import a web article or YouTube transcript (the "share target" for
   * scripts/extensions). Same SSRF guard, dedupe and queue as the UI route.
   */
  router.post('/urls', requireApiKey('documents:write'), async (req, res) => {
    try {
      const parsed = ingestUrlInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'workspaceId and an http(s) URL are required' });
        return;
      }
      const result = await ingestUrlForWorkspace({
        userId: identityOf(req).userId,
        workspaceId: parsed.data.workspaceId,
        url: parsed.data.url,
      });
      res.status(result.duplicate ? 200 : 201).json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  /** Create a note, e.g. from an MCP client or a capture script. */
  router.post('/notes', requireApiKey('notes:write'), async (req, res) => {
    try {
      const parsed = createNoteInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'Invalid request', issues: parsed.error.issues });
        return;
      }
      await assertWorkspaceAccess(
        identityOf(req).userId,
        parsed.data.workspaceId,
        'editor',
      );
      const [created] = await db
        .insert(notes)
        .values({
          workspaceId: parsed.data.workspaceId,
          title: parsed.data.title,
          contentMd: parsed.data.contentMd,
          tags: parsed.data.tags,
        })
        .returning();
      if (!created) throw new ApiError('Could not create the note', 500);
      res.status(201).json({
        note: {
          id: created.id,
          workspaceId: created.workspaceId,
          title: created.title,
          contentMd: created.contentMd,
          tags: created.tags,
          createdAt: created.createdAt.toISOString(),
          updatedAt: created.updatedAt.toISOString(),
        },
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get(
    '/reviews/due',
    requireApiKey('reviews:read'),
    async (req, res) => {
      try {
        const parsed = dueCardsInputSchema.safeParse({
          workspaceId: req.query.workspaceId,
          deckId: req.query.deckId,
          limit: req.query.limit ? Number(req.query.limit) : undefined,
        });
        if (!parsed.success) {
          res.status(400).json({
            error: 'workspaceId is required',
            issues: parsed.error.issues,
          });
          return;
        }
        const cards = await listDueCards({
          userId: identityOf(req).userId,
          workspaceId: parsed.data.workspaceId,
          deckId: parsed.data.deckId,
          limit: parsed.data.limit,
        });
        res.json({ cards });
      } catch (err) {
        sendError(res, err);
      }
    },
  );

  router.post('/reviews', requireApiKey('reviews:write'), async (req, res) => {
    try {
      const parsed = reviewCardInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'Invalid request', issues: parsed.error.issues });
        return;
      }
      const result = await submitCardReview({
        userId: identityOf(req).userId,
        cardId: parsed.data.cardId,
        rating: parsed.data.rating,
        durationMs: parsed.data.durationMs,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/search', requireApiKey('search'), async (req, res) => {
    try {
      const parsed = searchRequestSchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ error: 'workspaceId and q are required' });
        return;
      }
      const result = await searchWorkspace({
        workspaceId: parsed.data.workspaceId,
        userId: identityOf(req).userId,
        query: parsed.data.q,
        limit: parsed.data.limit,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/ask', requireApiKey('ask'), async (req, res) => {
    try {
      const parsed = askInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'Invalid request', issues: parsed.error.issues });
        return;
      }
      const userId = identityOf(req).userId;
      const result = await answerQuestion({
        workspaceId: parsed.data.workspaceId,
        userId,
        question: parsed.data.question,
        persona: parsed.data.persona,
      });
      await recordApiUsage({
        userId,
        workspaceId: parsed.data.workspaceId,
        endpoint: 'ask',
        usage: result.usage,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  /**
   * OpenAI-compatible chat completions.
   *
   * Existing clients point their base URL at Nexus and get *grounded* answers:
   * the question is retrieved against the topic named by `X-Nexus-Topic` (or a
   * `topic:<id>` model), and the answer carries its citations in a `nexus`
   * object that standard clients ignore. Nothing is persisted: this is an
   * integration surface, not a second chat history.
   */
  router.post('/chat/completions', requireApiKey('ask'), async (req, res) => {
    try {
      const parsed = openAiChatRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'Invalid request', issues: parsed.error.issues });
        return;
      }
      const header = req.header('x-nexus-topic');
      const { topicId, model } = resolveTopicFromRequest(
        parsed.data.model,
        header,
      );
      if (!topicId) {
        res.status(400).json({
          error:
            'Name a topic: send X-Nexus-Topic: <workspaceId>, or use model "topic:<workspaceId>".',
        });
        return;
      }
      const { question, history, systemPrompt } = splitChatRequest(
        parsed.data.messages,
      );
      if (question.trim() === '') {
        res.status(400).json({ error: 'The last turn must be a user message' });
        return;
      }
      const userId = identityOf(req).userId;
      await assertWorkspaceOwner(topicId, userId);
      await consumeModelBudget(userId, 1);

      const retrieval = await retrieveForChat({
        workspaceId: topicId,
        query: question,
        history,
      });
      const stream = await streamAnswer(
        {
          query: question,
          history,
          sources: retrieval.sources,
          userId,
          ...(model ? { model } : {}),
          ...(systemPrompt ? { systemPrompt } : {}),
        },
        `${topicId}:api`,
      );
      const id = `chatcmpl-${randomUUID()}`;
      const created = Math.floor(Date.now() / 1000);

      if (parsed.data.stream === true) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();
        const send = (payload: unknown) =>
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        send(
          chunkOf(id, created, model ?? 'nexus', {
            role: 'assistant',
            content: '',
          }),
        );
        let answer = '';
        let usage: AskResult['usage'] = null;
        for await (const part of stream) {
          const token = part.choices[0]?.delta?.content;
          if (token) {
            answer += token;
            send(chunkOf(id, created, model ?? 'nexus', { content: token }));
          }
          if (part.usage) {
            usage = {
              promptTokens: part.usage.prompt_tokens,
              completionTokens: part.usage.completion_tokens,
              totalTokens: part.usage.total_tokens,
            };
          }
        }
        send({
          ...chunkOf(id, created, model ?? 'nexus', {}, 'stop'),
          usage: usage
            ? {
                prompt_tokens: usage.promptTokens,
                completion_tokens: usage.completionTokens,
                total_tokens: usage.totalTokens,
              }
            : undefined,
          nexus: {
            searchQuery: retrieval.searchQuery,
            sources: citedSources(answer, retrieval.sources),
          },
        });
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }

      let answer = '';
      let usage: AskResult['usage'] = null;
      for await (const part of stream) {
        const token = part.choices[0]?.delta?.content;
        if (token) answer += token;
        if (part.usage) {
          usage = {
            promptTokens: part.usage.prompt_tokens,
            completionTokens: part.usage.completion_tokens,
            totalTokens: part.usage.total_tokens,
          };
        }
      }
      await recordApiUsage({
        userId,
        workspaceId: topicId,
        endpoint: 'chat.completions',
        model: model ?? null,
        usage,
      });
      res.json({
        id,
        object: 'chat.completion',
        created,
        model: model ?? 'nexus',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: answer },
            finish_reason: 'stop',
          },
        ],
        usage: usage
          ? {
              prompt_tokens: usage.promptTokens,
              completion_tokens: usage.completionTokens,
              total_tokens: usage.totalTokens,
            }
          : undefined,
        nexus: {
          searchQuery: retrieval.searchQuery,
          sources: citedSources(answer, retrieval.sources),
        },
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  return router;
}
