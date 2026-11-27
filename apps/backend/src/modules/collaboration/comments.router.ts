import { TRPCError } from '@trpc/server';

import type { CommentDTO } from '@nexus/contracts';
import {
  commentIdSchema,
  createCommentInputSchema,
  listCommentsInputSchema,
  updateCommentInputSchema,
} from '@nexus/contracts';

import { protectedProcedure, t } from '../../platform/auth/context.js';
import { ApiError } from '../../platform/errors.js';
import {
  createComment,
  deleteComment,
  listComments,
  updateComment,
} from '../collaboration/comment.service.js';

function asTrpcError(err: unknown): never {
  if (err instanceof ApiError) {
    throw new TRPCError({
      code:
        err.status === 404
          ? 'NOT_FOUND'
          : err.status === 403
            ? 'FORBIDDEN'
            : err.status === 401
              ? 'UNAUTHORIZED'
              : 'BAD_REQUEST',
      message: err.message,
    });
  }
  throw err;
}

/**
 * Comments on notes and highlights (issue #102). Any member with access to the
 * topic can read and write; only the author edits, and only the author or the
 * owner deletes (ADR 0007).
 */
export const commentsRouter = t.router({
  list: protectedProcedure
    .input(listCommentsInputSchema)
    .query(async ({ ctx, input }): Promise<CommentDTO[]> =>
      listComments(ctx.user.id, input).catch(asTrpcError),
    ),

  create: protectedProcedure
    .input(createCommentInputSchema)
    .mutation(async ({ ctx, input }): Promise<CommentDTO> =>
      createComment(ctx.user.id, input).catch(asTrpcError),
    ),

  update: protectedProcedure
    .input(updateCommentInputSchema)
    .mutation(async ({ ctx, input }): Promise<CommentDTO> =>
      updateComment(ctx.user.id, input.commentId, input.bodyMd).catch(
        asTrpcError,
      ),
    ),

  delete: protectedProcedure
    .input(commentIdSchema)
    .mutation(async ({ ctx, input }): Promise<{ deleted: boolean }> =>
      deleteComment(ctx.user.id, input.commentId).catch(asTrpcError),
    ),
});
