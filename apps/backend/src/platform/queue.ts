import { Redis } from 'ioredis';
import { Queue } from 'bullmq';

import type { WebhookPayload } from '@nexus/contracts';

export interface EmbeddingJobData {
  documentId: string;
}

export interface WebhookJobData {
  webhookId: string;
  payload: WebhookPayload;
}

/** Repeatable maintenance job names (same queue, branched in the worker). */
export const MAINTENANCE_JOB = 'purge-expired-sessions';
export const DIGEST_JOB = 'notification-digests';
export const PROACTIVE_JOB = 'proactive-tutor';

const MAINTENANCE_CRON = '0 3 * * *'; // daily at 03:00 server time
// Hourly, early in the hour: the cadence decision (daily/weekly) lives in the
// digest itself, so a user's "daily" means 24 hours after the last delivery,
// not "whenever the server happened to boot".
const DIGEST_CRON = '5 * * * *';
// Proactive checks run hourly; each learner's quiet hours, daily cap, cooldown
// and snoozes decide whether a suggestion is actually delivered. Operators can
// override the cron, and `PROACTIVE_SCHEDULE=false` turns the schedule off
// (the e2e stack uses that so tests drive the same check explicitly).
const PROACTIVE_CRON = process.env.PROACTIVE_CRON?.trim() || '10 * * * *';

export const redisConnection = new Redis(
  process.env.REDIS_URL ?? 'redis://localhost:6379',
  { maxRetriesPerRequest: null },
);

export const embeddingQueue = new Queue<EmbeddingJobData>('embedding', {
  connection: redisConnection,
});

/**
 * Queue a document for async embedding generation. Retried up to 3 times
 * (exponential backoff) before the document is marked as failed.
 *
 * The job id is the document id, so a document can never have two indexing
 * jobs at once (repeated retries cannot duplicate provider work). BullMQ
 * ignores `add` when a job with the same id still exists, so any retained
 * terminal job is dropped first.
 */
export async function enqueueDocumentEmbedding(
  documentId: string,
): Promise<void> {
  await embeddingQueue.remove(documentId).catch(() => 0);
  await embeddingQueue.add(
    'embed',
    { documentId },
    {
      jobId: documentId,
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 1000,
      removeOnFail: 1000,
    },
  );
}

/**
 * Drop any waiting/delayed/terminal indexing job for a document. Called when
 * the document is deleted so a queued job cannot embed (and pay for) content
 * that no longer exists. Active jobs cannot be removed and will simply no-op
 * when they find the row gone.
 */
export async function cancelDocumentEmbedding(
  documentId: string,
): Promise<void> {
  await embeddingQueue.remove(documentId).catch(() => 0);
}

/**
 * Register the daily housekeeping job (idempotent - fixed jobId). Sessions
 * are deleted lazily on lookup, so without this the sessions table would
 * grow forever on long-running instances. Call once at worker boot.
 */
export async function scheduleMaintenance(): Promise<void> {
  await embeddingQueue.add(MAINTENANCE_JOB, {} as EmbeddingJobData, {
    repeat: { pattern: MAINTENANCE_CRON },
    jobId: MAINTENANCE_JOB,
    removeOnComplete: true,
    removeOnFail: true,
  });
  // Digest runs are hourly and cheap: with mail disabled or nobody opted in,
  // the job returns immediately.
  await embeddingQueue.add(DIGEST_JOB, {} as EmbeddingJobData, {
    repeat: { pattern: DIGEST_CRON },
    jobId: DIGEST_JOB,
    removeOnComplete: true,
    removeOnFail: true,
  });
  if (process.env.PROACTIVE_SCHEDULE !== 'false') {
    await embeddingQueue.add(PROACTIVE_JOB, {} as EmbeddingJobData, {
      repeat: { pattern: PROACTIVE_CRON },
      jobId: PROACTIVE_JOB,
      removeOnComplete: true,
      removeOnFail: true,
    });
  }
}

export const webhookQueue = new Queue<WebhookJobData>('webhook', {
  connection: redisConnection,
});

/**
 * Queue one signed webhook delivery. Retried with exponential backoff (5
 * attempts) so a briefly down receiver still gets the event; the endpoint row
 * records the last status/error for the settings list.
 */
export async function enqueueWebhookDelivery(
  data: WebhookJobData,
): Promise<void> {
  await webhookQueue.add('deliver', data, {
    attempts: 5,
    backoff: { type: 'exponential', delay: 5_000 },
    removeOnComplete: 500,
    removeOnFail: 500,
  });
}
