import { z } from 'zod';

/** One box, every topic: sources, notes and the rest are matched across workspaces. */
export const globalSearchInputSchema = z.object({
  query: z.string().trim().min(2).max(120),
});

export interface GlobalSearchSource {
  workspaceId: string;
  workspaceName: string;
  documentId: string;
  chunkId: string;
  title: string;
  page: number | null;
  snippet: string;
}

export interface GlobalSearchNote {
  workspaceId: string;
  workspaceName: string;
  noteId: string;
  title: string;
  snippet: string;
}

export interface GlobalSearchResult {
  sources: GlobalSearchSource[];
  notes: GlobalSearchNote[];
}
