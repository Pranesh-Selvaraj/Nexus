import type { DocumentDTO } from '@nexus/contracts';

import type { documents } from '../platform/db/schema/index.js';

export function toDocumentDTO(
  doc: typeof documents.$inferSelect,
  needsReindex = false,
): DocumentDTO {
  return {
    id: doc.id,
    workspaceId: doc.workspaceId,
    title: doc.title,
    fileType: doc.fileType,
    status: doc.status,
    chunkCount: doc.chunkCount,
    errorMessage: doc.errorMessage,
    attempts: doc.attempts,
    needsReindex,
    metadata: doc.metadata ?? null,
    sourceUrl: doc.sourceUrl ?? null,
    sourceLane: doc.sourceLane ?? 'learner',
    contentHash: doc.contentHash ?? null,
    createdAt: new Date(doc.createdAt).toISOString(),
    sizeBytes: doc.sizeBytes ?? 0,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt).toISOString() : null,
  };
}
