import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';

import type { ArtifactDTO } from '@nexus/contracts';
import {
  artifactIdSchema,
  generateArtifactInputSchema,
  workspaceIdSchema,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import { workspaceAccessPredicate } from '../workspaces/access.service.js';
import { artifacts, workspaces } from '../../platform/db/schema/index.js';
import { protectedProcedure, t } from '../../platform/auth/context.js';
import { assertWorkspaceAccessTrpc } from '../workspaces/access.trpc.js';
import { ARTIFACT_META, generateArtifact } from './artifact.service.js';
import { consumeModelBudgetTrpc } from '../usage/budget.service.js';
import { loadDocumentText } from '../documents/source-text.service.js';

async function assertWorkspaceOwnership(
  userId: string,
  workspaceId: string,
  minRole: 'reader' | 'editor' | 'owner' = 'reader',
): Promise<void> {
  await assertWorkspaceAccessTrpc(userId, workspaceId, minRole);
}

function toArtifactDTO(row: typeof artifacts.$inferSelect): ArtifactDTO {
  const kind = (
    ['summary', 'study_guide', 'glossary', 'mindmap'] as const
  ).includes(row.kind as never)
    ? (row.kind as ArtifactDTO['kind'])
    : 'summary';
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    kind,
    title: row.title,
    contentMd: row.contentMd,
    sourceDocumentId: row.sourceDocumentId,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

export const artifactsRouter = t.router({
  list: protectedProcedure
    .input(workspaceIdSchema)
    .query(async ({ ctx, input }): Promise<ArtifactDTO[]> => {
      await assertWorkspaceOwnership(ctx.user.id, input.workspaceId);
      const rows = await db
        .select()
        .from(artifacts)
        .where(eq(artifacts.workspaceId, input.workspaceId))
        .orderBy(desc(artifacts.createdAt))
        .limit(200);
      return rows.map(toArtifactDTO);
    }),

  generate: protectedProcedure
    .input(generateArtifactInputSchema)
    .mutation(async ({ ctx, input }): Promise<ArtifactDTO> => {
      await assertWorkspaceOwnership(ctx.user.id, input.workspaceId, 'editor');
      const sourceText = input.documentId
        ? await loadDocumentText(input.workspaceId, input.documentId)
        : (input.text ?? '');
      await consumeModelBudgetTrpc(ctx.user.id, 1);

      const contentMd = await generateArtifact(input.kind, sourceText);
      if (!contentMd) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            'Could not generate this artifact. Try again or pick another document.',
        });
      }

      const meta = ARTIFACT_META[input.kind];
      const [created] = await db
        .insert(artifacts)
        .values({
          workspaceId: input.workspaceId,
          kind: input.kind,
          title: `${meta.title} · ${new Date().toISOString().slice(0, 10)}`,
          contentMd,
          sourceDocumentId: input.documentId ?? null,
        })
        .returning();
      if (!created) {
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      }
      return toArtifactDTO(created);
    }),

  delete: protectedProcedure
    .input(artifactIdSchema)
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> => {
      const [row] = await db
        .select({ id: artifacts.id, workspaceId: artifacts.workspaceId })
        .from(artifacts)
        .innerJoin(workspaces, eq(workspaces.id, artifacts.workspaceId))
        .where(
          and(
            eq(artifacts.id, input.artifactId),
            workspaceAccessPredicate(ctx.user.id),
          ),
        )
        .limit(1);
      if (!row) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Artifact not found',
        });
      }
      await assertWorkspaceOwnership(ctx.user.id, row.workspaceId, 'editor');
      await db.delete(artifacts).where(eq(artifacts.id, row.id));
      return { deleted: true };
    }),
});
