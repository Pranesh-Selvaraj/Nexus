/**
 * Per-conversation view state.
 *
 * Switching conversations used to throw away a half-written question and the
 * place you were reading. Nexus keeps both per conversation for the lifetime of
 * the tab: the draft you were typing, and how far down the transcript you were.
 * Nothing is sent to the server and nothing survives a closed tab, which is the
 * point - it is a convenience, not a record.
 */

export interface ChatViewState {
  /** Unsent text in the composer. */
  draft: string;
  /** Distance from the top of the transcript. */
  scrollTop: number;
}

export const EMPTY_VIEW_STATE: ChatViewState = { draft: '', scrollTop: 0 };

/** Keys are namespaced per topic; `new` covers an unsaved conversation. */
export function viewStateKey(
  workspaceId: string,
  conversationId: string | null,
): string {
  return `nexus.chatView.${workspaceId}.${conversationId ?? 'new'}`;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Session storage when the browser allows it, an in-memory map otherwise. */
function fallbackStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

let memory: StorageLike | null = null;

function storage(): StorageLike {
  if (typeof sessionStorage !== 'undefined') {
    try {
      // Touch it: Safari in private mode throws on access, not on write.
      sessionStorage.getItem('nexus.probe');
      return sessionStorage;
    } catch {
      /* fall through to memory */
    }
  }
  memory ??= fallbackStorage();
  return memory;
}

/** Read a saved state; malformed entries degrade to empty instead of throwing. */
export function readViewState(store: StorageLike, key: string): ChatViewState {
  const raw = store.getItem(key);
  if (!raw) return EMPTY_VIEW_STATE;
  try {
    const parsed = JSON.parse(raw) as Partial<ChatViewState>;
    return {
      draft: typeof parsed.draft === 'string' ? parsed.draft : '',
      scrollTop:
        typeof parsed.scrollTop === 'number' &&
        Number.isFinite(parsed.scrollTop)
          ? Math.max(0, parsed.scrollTop)
          : 0,
    };
  } catch {
    return EMPTY_VIEW_STATE;
  }
}

export function writeViewState(
  store: StorageLike,
  key: string,
  state: ChatViewState,
): void {
  const empty = state.draft === '' && state.scrollTop === 0;
  if (empty) {
    store.removeItem(key);
    return;
  }
  store.setItem(key, JSON.stringify(state));
}

export interface ViewStateHandle {
  /** Switch to a conversation and return what was saved for it. */
  use: (workspaceId: string, conversationId: string | null) => ChatViewState;
  /** State saved for the conversation that is open now. */
  current: () => ChatViewState;
  setDraft: (draft: string) => void;
  setScroll: (scrollTop: number) => void;
  clear: () => void;
}

/**
 * A tiny controller (not a React hook) so the panel can read state exactly when
 * a conversation opens, rather than on every render. Writes are synchronous;
 * they are cheap because the payload is two scalars.
 */
export function createViewStateStore(): ViewStateHandle {
  let key: string | null = null;
  let state: ChatViewState = { ...EMPTY_VIEW_STATE };

  const flush = () => {
    if (key) writeViewState(storage(), key, state);
  };

  return {
    current: () => ({ ...state }),
    use(workspaceId: string, conversationId: string | null) {
      flush();
      key = viewStateKey(workspaceId, conversationId);
      state = readViewState(storage(), key);
      return { ...state };
    },
    setDraft(draft: string) {
      state = { ...state, draft };
      flush();
    },
    setScroll(scrollTop: number) {
      state = { ...state, scrollTop };
      flush();
    },
    clear() {
      state = { ...EMPTY_VIEW_STATE };
      if (key) storage().removeItem(key);
    },
  };
}
