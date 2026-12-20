/**
 * "Open this source" handed from the palette to the topic page.
 *
 * The palette can be opened from any screen, so the topic page may not be
 * mounted when a source hit is chosen. Peeking (not consuming) in the state
 * initializer and clearing in an effect keeps it safe under StrictMode's double
 * invocation — the same rule as study-intent and members-intent.
 */
export interface SourceIntent {
  workspaceId: string;
  documentId: string;
  page: number | null;
}

let pending: SourceIntent | null = null;

export function requestSource(intent: SourceIntent): void {
  pending = intent;
}

export function peekSource(workspaceId: string): SourceIntent | null {
  return pending && pending.workspaceId === workspaceId ? pending : null;
}

export function clearSource(): void {
  pending = null;
}
