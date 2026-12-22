import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'nexus.chatPreferences';
const listeners = new Set<() => void>();

export interface ChatPreferences {
  /** Empty means follow the instance's configured chat model. */
  model: string;
  /** Empty means the provider/model default; only sent when supported. */
  reasoningEffort: string;
}

const EMPTY: ChatPreferences = { model: '', reasoningEffort: '' };

function clean(value: unknown): ChatPreferences {
  if (!value || typeof value !== 'object') return EMPTY;
  const record = value as Record<string, unknown>;
  return {
    model: typeof record.model === 'string' ? record.model.slice(0, 120) : '',
    reasoningEffort:
      typeof record.reasoningEffort === 'string'
        ? record.reasoningEffort.slice(0, 24)
        : '',
  };
}

function read(): ChatPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === null ? EMPTY : clean(JSON.parse(raw));
  } catch {
    return EMPTY;
  }
}

let prefs: ChatPreferences = read();

function emit(): void {
  for (const listener of listeners) listener();
}

/**
 * The model and thinking effort chosen for the next question. One per-device
 * preference shared by Home, every topic composer and the Settings picker, so
 * switching model anywhere switches it everywhere. A saved conversation keeps
 * its own stored override when it is reopened.
 */
export function useChatPreferences(): [
  ChatPreferences,
  (patch: Partial<ChatPreferences>) => void,
] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => prefs,
    () => EMPTY,
  );

  const update = useCallback((patch: Partial<ChatPreferences>) => {
    const next = clean({ ...prefs, ...patch });
    if (
      next.model === prefs.model &&
      next.reasoningEffort === prefs.reasoningEffort
    ) {
      return;
    }
    prefs = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Private mode: the choice still applies for this session.
    }
    emit();
  }, []);

  return [value, update];
}
