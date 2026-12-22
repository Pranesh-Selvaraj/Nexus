import { z } from 'zod';

/**
 * Evidence lanes (phase 15b).
 *
 * `learner` is anything the learner uploaded or imported themselves.
 * `researched` is a web source Nexus proposed and the learner explicitly
 * approved. The lane lives on the document so retrieval and citations can
 * filter and label it; it is never inferred from the chat request.
 */
export const sourceLaneSchema = z.enum(['learner', 'researched']);
export type SourceLane = z.infer<typeof sourceLaneSchema>;

export const SOURCE_LANES: readonly SourceLane[] = ['learner', 'researched'];

export const researchCandidateStatusSchema = z.enum([
  'proposed',
  'added',
  'failed',
  'dismissed',
]);
export type ResearchCandidateStatus = z.infer<
  typeof researchCandidateStatusSchema
>;

export const researchCandidateSchema = z.object({
  url: z.string().url(),
  title: z.string(),
  domain: z.string(),
  snippet: z.string(),
  status: researchCandidateStatusSchema,
  /** Set once the learner approves and ingestion succeeds. */
  documentId: z.string().uuid().nullable().optional(),
  /** Sanitised failure reason when an approved URL could not be ingested. */
  error: z.string().nullable().optional(),
  /** How the page can be reached (open web page, video transcript, ...). */
  accessNote: z.string(),
  /** What the learner must check before reusing the material. */
  licenceNote: z.string(),
});
export type ResearchCandidate = z.infer<typeof researchCandidateSchema>;

export const researchOutlineItemSchema = z.object({
  title: z.string(),
  summary: z.string(),
  minutes: z.number().int().positive(),
});
export type ResearchOutlineItem = z.infer<typeof researchOutlineItemSchema>;

export const researchProposalSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  goal: z.string(),
  level: z.string().nullable(),
  timeframe: z.string().nullable(),
  status: z.enum(['proposed', 'approved', 'dismissed']),
  candidates: z.array(researchCandidateSchema),
  outline: z.array(researchOutlineItemSchema),
  /** Access, licensing and lane notes shown with the proposal. */
  notes: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ResearchProposal = z.infer<typeof researchProposalSchema>;

export const proposeResearchInputSchema = z.object({
  workspaceId: z.string().uuid(),
  goal: z.string().trim().min(3).max(500),
  level: z.string().trim().max(80).optional(),
  timeframe: z.string().trim().max(80).optional(),
});
export type ProposeResearchInput = z.infer<typeof proposeResearchInputSchema>;

export const researchListInputSchema = z.object({
  workspaceId: z.string().uuid(),
});

export const approveResearchInputSchema = z.object({
  proposalId: z.string().uuid(),
  /** Only proposed candidate URLs; the server ingests nothing else. */
  urls: z.array(z.string().url()).min(1).max(8),
});
export type ApproveResearchInput = z.infer<typeof approveResearchInputSchema>;

export const dismissResearchInputSchema = z.object({
  proposalId: z.string().uuid(),
});
export type DismissResearchInput = z.infer<typeof dismissResearchInputSchema>;
