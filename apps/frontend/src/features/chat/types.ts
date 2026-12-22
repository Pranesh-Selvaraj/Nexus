import type {
  ChatHistoryMessage,
  RetrievalDebug,
  Source,
  SourceLane,
  Usage,
  VisionMode,
} from '@nexus/contracts';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: Source[];
  /** Image documents attached to a user turn (vision chat). */
  attachments?: { imageDocumentIds: string[] } | null;
  usage?: Usage | null;
  feedback?: 'up' | 'down' | null;
  /** Optional reason stored with a 👎. */
  feedbackComment?: string | null;
  /** 1-based position of the answer shown, when a turn has several. */
  answerIndex?: number;
  /** How many answers this turn has produced (absent when it is just one). */
  answerCount?: number;
  retrieval?: RetrievalDebug | null;
  error?: boolean;
  stopped?: boolean;
}

export interface PendingQuestion {
  workspaceId: string;
  message: string;
  conversationId?: string;
  history: ChatHistoryMessage[];
  regenerate?: boolean;
  persona?: string;
  imageDocumentIds?: string[];
  visionMode?: VisionMode;
  /** Temporary chats persist nothing; the client owns the history it sends. */
  temporary?: boolean;
  model?: string;
  reasoningEffort?: string;
  /** Documents the question is restricted to (composer `@` mentions). */
  documentIds?: string[];
  /** Evidence lanes to search; absent means both, `['learner']` is My sources only. */
  sourceLanes?: SourceLane[];
}
