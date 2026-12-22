import { desc, eq } from 'drizzle-orm';

import type {
  ResearchCandidate,
  ResearchProposal,
  SourceLane,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { researchProposals } from '../../platform/db/schema/index.js';
import { ApiError } from '../../platform/errors.js';
import { ingestUrlForWorkspace } from '../ingestion/url-ingest.service.js';
import { consumeResearchBudget } from '../usage/budget.service.js';
import { assertWorkspaceAccess } from '../workspaces/access.service.js';
import {
  buildOutline,
  buildResearchNotes,
  candidateAccessAndLicence,
} from './outline.js';
import { searchWeb, type SearchAdapter } from './search-adapter.js';

const MAX_CANDIDATES = 6;
const UNSUPPORTED_EXT =
  /\.(pdf|docx?|pptx?|xlsx?|zip|tar|gz|rar|7z|png|jpe?g|gif|webp|svg|mp3|wav|ogg|flac|m4a|aac|webm|mp4|mov)$/i;

/** Strip `www.` for a compact label and stable dedupe. */
export function domainOf(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Only pages the SSRF-guarded pipeline can actually read are proposed:
 * http(s) without credentials, and not a binary download. YouTube links are
 * allowed because the pipeline fetches their transcripts.
 */
export function isUsableResearchUrl(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  const host = domainOf(rawUrl);
  const isYouTube = /(^|\.)(youtube\.com|youtu\.be)$/i.test(host);
  if (!isYouTube && UNSUPPORTED_EXT.test(url.pathname)) return false;
  return true;
}

function toProposalDTO(
  row: typeof researchProposals.$inferSelect,
): ResearchProposal {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    goal: row.goal,
    level: row.level ?? null,
    timeframe: row.timeframe ?? null,
    status: (row.status as ResearchProposal['status']) ?? 'proposed',
    candidates: row.candidates ?? [],
    outline: row.outline ?? [],
    notes: row.notes ?? [],
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return 'Could not add this source.';
}

/**
 * Ask the web search adapter for sources, turn them into a proposal, and
 * store it. Nothing is ingested here: approval is a separate step.
 */
export async function proposeResearch(params: {
  userId: string;
  workspaceId: string;
  goal: string;
  level?: string;
  timeframe?: string;
  adapter?: SearchAdapter;
}): Promise<ResearchProposal> {
  await assertWorkspaceAccess(params.userId, params.workspaceId, 'editor');
  const goal = params.goal.trim();
  const level = params.level?.trim() || null;
  const timeframe = params.timeframe?.trim() || null;
  // One proposal counts against the account's daily research budget, whether
  // or not the search later returns usable pages.
  await consumeResearchBudget(params.userId);

  const query = [goal, level, timeframe].filter(Boolean).join(' ');
  const results = await searchWeb(query, {
    limit: 8,
    ...(params.adapter ? { adapter: params.adapter } : {}),
  });

  const seen = new Set<string>();
  const candidates: ResearchCandidate[] = [];
  for (const result of results) {
    if (candidates.length >= MAX_CANDIDATES) break;
    if (!isUsableResearchUrl(result.url)) continue;
    const url = new URL(result.url);
    url.hash = '';
    const canonical = url.toString();
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    const { accessNote, licenceNote } = candidateAccessAndLicence(canonical);
    candidates.push({
      url: canonical,
      title: (result.title || canonical).slice(0, 300),
      domain: domainOf(canonical),
      snippet: (result.snippet || '').slice(0, 360),
      status: 'proposed',
      accessNote,
      licenceNote,
    });
  }

  if (candidates.length === 0) {
    throw new ApiError(
      'The web search returned no usable pages for that goal. Try a broader goal.',
      422,
    );
  }

  const [row] = await db
    .insert(researchProposals)
    .values({
      workspaceId: params.workspaceId,
      userId: params.userId,
      goal,
      level,
      timeframe,
      status: 'proposed',
      candidates,
      outline: buildOutline({ goal, level, timeframe }),
      notes: buildResearchNotes(candidates.length),
    })
    .returning();
  if (!row) throw new Error('Failed to save research proposal');
  return toProposalDTO(row);
}

export async function listResearch(
  userId: string,
  workspaceId: string,
): Promise<ResearchProposal[]> {
  await assertWorkspaceAccess(userId, workspaceId, 'reader');
  const rows = await db
    .select()
    .from(researchProposals)
    .where(eq(researchProposals.workspaceId, workspaceId))
    .orderBy(desc(researchProposals.createdAt))
    .limit(20);
  return rows.map(toProposalDTO);
}

/**
 * Ingest only the URLs the learner ticked. Each URL goes through the normal
 * SSRF-guarded import service and is stored in the `researched` lane. Failed
 * URLs stay visible on the proposal with their reason so the learner can
 * retry or drop them; no other candidate is touched.
 */
export async function approveResearch(params: {
  userId: string;
  proposalId: string;
  urls: string[];
}): Promise<ResearchProposal> {
  const [row] = await db
    .select()
    .from(researchProposals)
    .where(eq(researchProposals.id, params.proposalId))
    .limit(1);
  if (!row) throw new ApiError('Research proposal not found', 404);
  await assertWorkspaceAccess(params.userId, row.workspaceId, 'editor');
  if (row.status === 'dismissed') {
    throw new ApiError('This research proposal was dismissed.', 400);
  }

  const requested = new Set(params.urls.map((url) => url.trim()));
  const candidates: ResearchCandidate[] = (row.candidates ?? []).map(
    (candidate) => ({ ...candidate }),
  );
  const match = candidates.some(
    (candidate) => requested.has(candidate.url) && candidate.status !== 'added',
  );
  if (!match) {
    throw new ApiError(
      'Choose at least one proposed source that has not been added yet.',
      400,
    );
  }

  const lane: SourceLane = 'researched';
  for (const candidate of candidates) {
    if (!requested.has(candidate.url) || candidate.status === 'added') continue;
    try {
      const result = await ingestUrlForWorkspace({
        userId: params.userId,
        workspaceId: row.workspaceId,
        url: candidate.url,
        sourceLane: lane,
      });
      candidate.status = 'added';
      candidate.documentId = result.document.id;
      candidate.error = result.duplicate
        ? 'Already in this topic; linked to the existing copy.'
        : null;
    } catch (err) {
      candidate.status = 'failed';
      candidate.error = errorMessage(err);
    }
  }

  const approved = candidates.some((candidate) => candidate.status === 'added');
  const [updated] = await db
    .update(researchProposals)
    .set({
      candidates,
      status: approved ? 'approved' : row.status,
      updatedAt: new Date(),
    })
    .where(eq(researchProposals.id, row.id))
    .returning();
  if (!updated) throw new Error('Failed to update research proposal');
  return toProposalDTO(updated);
}

export async function dismissResearch(params: {
  userId: string;
  proposalId: string;
}): Promise<ResearchProposal> {
  const [row] = await db
    .select()
    .from(researchProposals)
    .where(eq(researchProposals.id, params.proposalId))
    .limit(1);
  if (!row) throw new ApiError('Research proposal not found', 404);
  await assertWorkspaceAccess(params.userId, row.workspaceId, 'editor');
  const candidates: ResearchCandidate[] = (row.candidates ?? []).map(
    (candidate) =>
      candidate.status === 'proposed'
        ? { ...candidate, status: 'dismissed' as const }
        : candidate,
  );
  const [updated] = await db
    .update(researchProposals)
    .set({
      candidates,
      status: 'dismissed',
      updatedAt: new Date(),
    })
    .where(eq(researchProposals.id, row.id))
    .returning();
  if (!updated) throw new Error('Failed to update research proposal');
  return toProposalDTO(updated);
}
