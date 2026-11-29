import { createHmac } from 'node:crypto';

import { and, eq } from 'drizzle-orm';
import type {
  AutomationAction,
  AutomationDTO,
  AutomationTrigger,
} from '@nexus/contracts';

import { db } from '../../platform/db/index.js';
import {
  automationRuns,
  automations,
  notes,
} from '../../platform/db/schema/index.js';
import { assertWebhookTarget } from '../webhooks/webhook.service.js';

/**
 * Automation runner (issue #139).
 *
 * Called from the places that already know an event happened (the ingestion
 * worker, the notes router). Rules are evaluated per topic and per trigger;
 * every failure is recorded on the run row instead of thrown, because an
 * automation must never break the work that triggered it — indexing a document
 * matters more than appending a line to a note.
 */

const DELIVERY_TIMEOUT_MS = 10_000;

export interface AutomationEvent {
  trigger: AutomationTrigger;
  workspaceId: string;
  userId: string;
  /** Human-readable context, used for templating and the run detail. */
  data: Record<string, string | number | undefined>;
}

/** `{{title}}` style substitution, limited to the event's own fields. */
export function renderTemplate(
  template: string,
  data: Record<string, string | number | undefined>,
): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_match, key: string) => {
    const value = data[key];
    return value === undefined ? '' : String(value);
  });
}

/** Run one action. Throws on failure; the caller records it. */
async function executeAction(
  action: AutomationAction,
  event: AutomationEvent,
): Promise<string> {
  if (action.type === 'note.append') {
    const title = renderTemplate(action.noteTitle, event.data).trim();
    const text = renderTemplate(action.text, event.data).trim();
    const [existing] = await db
      .select({ id: notes.id, contentMd: notes.contentMd })
      .from(notes)
      .where(
        and(eq(notes.workspaceId, event.workspaceId), eq(notes.title, title)),
      )
      .limit(1);

    const line = `- ${new Date().toISOString().slice(0, 10)} ${text}`;
    if (existing) {
      await db
        .update(notes)
        .set({
          contentMd: existing.contentMd
            ? `${existing.contentMd}\n${line}`
            : line,
          updatedAt: new Date(),
        })
        .where(eq(notes.id, existing.id));
      return `appended to “${title}”`;
    }
    await db.insert(notes).values({
      workspaceId: event.workspaceId,
      title,
      contentMd: line,
      tags: ['automation'],
    });
    return `created “${title}”`;
  }

  // Outbound delivery: the same target guard the manual webhooks use, so a rule
  // cannot reach loopback/metadata addresses.
  const url = await assertWebhookTarget(renderTemplate(action.url, event.data));
  const body = JSON.stringify({
    event: event.trigger,
    workspaceId: event.workspaceId,
    data: event.data,
  });
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-nexus-event': event.trigger,
  };
  if (action.secret) {
    headers['x-nexus-signature'] =
      `sha256=${createHmac('sha256', action.secret).update(body).digest('hex')}`;
  }
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Delivery failed: HTTP ${response.status}`);
  }
  return `delivered to ${url.host}`;
}

/**
 * Fan one event out to every enabled rule for the topic. Sequential on purpose:
 * a topic has a handful of rules, and serial execution keeps the run log in the
 * order the rules fired.
 */
export async function runAutomations(event: AutomationEvent): Promise<void> {
  const rules = await db
    .select()
    .from(automations)
    .where(
      and(
        eq(automations.workspaceId, event.workspaceId),
        eq(automations.enabled, true),
        eq(automations.trigger, event.trigger),
      ),
    )
    .catch(() => []);

  for (const rule of rules) {
    // The row stores the parameters; the type lives in its own column. Rebuild
    // the discriminated action before executing it.
    const action = {
      ...(rule.actionConfig as unknown as Record<string, string>),
      type: rule.actionType,
    } as AutomationAction;
    try {
      const detail = await executeAction(action, event);
      await db.insert(automationRuns).values({
        automationId: rule.id,
        trigger: event.trigger,
        status: 'ok',
        detail,
      });
      await db
        .update(automations)
        .set({ lastRunAt: new Date() })
        .where(eq(automations.id, rule.id));
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : 'Unknown automation error';
      console.error(
        `[automations] rule ${rule.id} (${rule.name}) failed: ${detail}`,
      );
      await db
        .insert(automationRuns)
        .values({
          automationId: rule.id,
          trigger: event.trigger,
          status: 'failed',
          detail,
        })
        .catch(() => undefined);
      await db
        .update(automations)
        .set({ lastRunAt: new Date() })
        .where(eq(automations.id, rule.id))
        .catch(() => undefined);
    }
  }
}

/** Map a row to the wire shape (action config is stored flat). */
export function toAutomationDTO(row: {
  id: string;
  workspaceId: string;
  name: string;
  enabled: boolean;
  trigger: string;
  actionType: string;
  actionConfig: Record<string, string>;
  lastRunAt: Date | null;
  createdAt: Date;
}): AutomationDTO {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    enabled: row.enabled,
    trigger: row.trigger as AutomationDTO['trigger'],
    action: {
      ...(row.actionConfig as unknown as Record<string, string>),
      type: row.actionType,
    } as AutomationAction,
    lastRunAt: row.lastRunAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
