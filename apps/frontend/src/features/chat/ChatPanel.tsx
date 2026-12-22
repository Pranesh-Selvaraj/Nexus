import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { KeyboardEvent } from 'react';

import {
  normalizeTags,
  VISION_MODES,
  type RetrievalDebug,
  type Source,
  type SourceLane,
  type VisionMode,
} from '@nexus/contracts';

import { Markdown, MarkdownFallback } from '../../components/LazyMarkdown';
import { useToast } from '../../components/Toast';
import { documentImageUrl } from '../../lib/document-format';
import { useDocumentTitle } from '../../platform/document-title';
import {
  addChatTab,
  closeChatTab as removeChatTab,
  readChatTabs,
  writeChatTabs,
} from './chat-tabs';
import {
  notifyAnswerReady,
  playAnswerChime,
} from '../../platform/answer-alerts';
import { trpc } from '../../platform/trpc';
import { useChatPreferences } from '../../platform/chat-preferences';
import { ReadAloudPlayer } from '../voice/ReadAloudPlayer';
import { MicControl } from '../voice/MicControl';

import {
  IconCheck,
  IconChevronDown,
  IconCpu,
  IconEyeOff,
  ImageIcon,
  PlusIcon,
  SendIcon,
  StopIcon,
} from './icons';
import { CommandMenu } from './CommandMenu';
import { PromptVariables } from './PromptVariables';
import { ComposerSources } from './ComposerSources';
import { MentionMenu } from './MentionMenu';
import {
  filterMentions,
  mentionQuery,
  removeMentionToken,
  scopeLabel,
  type MentionDocument,
} from './mentions';
import {
  applyCommand,
  CHAT_COMMANDS,
  commandQuery,
  filterCommands,
  promptCommand,
} from './commands';
import { EvidenceDock } from './EvidenceDock';
import { ConversationActionsMenu } from './ConversationActionsMenu';
import { StructuredAnswer } from './StructuredAnswer';
import { ComparePanel, type CompareColumn } from './ComparePanel';
import { parseStructuredAnswers } from './structured';
import {
  dequeue,
  enqueue,
  queueLabel,
  removeQueued,
  type QueuedQuestion,
} from './queue';
import { createViewStateStore } from './view-state';
import { fillPromptTemplate, parsePromptVariables } from '@nexus/contracts';
import { RetrievalInspector } from './RetrievalInspector';
import { IconBook } from '../../components/Icons';
import { SourcesPanel } from './SourcesPanel';
import { formatRelative, toLocalMessage } from './utils';
import type { Message, PendingQuestion } from './types';

interface Props {
  workspaceId: string;
  /** Deep link (`/conversations/:id`): open this conversation on mount. */
  initialConversationId?: string | null;
  /** A question handed over from Home: fill the composer, never auto-send. */
  initialDraft?: string | null;
  /** Ask the shell to put a conversation in the URL. */
  onOpenConversation?: (conversationId: string) => void;
  /** Lets the topic hide its sources column for a plain chat (#158). */
  onGroundedChange?: (grounded: boolean) => void;
}

/** Tokens are flushed to state at most this often while streaming. */
const TOKEN_FLUSH_MS = 50;

export function ChatPanel({
  workspaceId,
  initialConversationId = null,
  initialDraft = null,
  onOpenConversation,
  onGroundedChange,
}: Props) {
  const utils = trpc.useUtils();
  const toast = useToast();
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(initialConversationId);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState<PendingQuestion | null>(null);
  // Temporary chat (issue #134): nothing is stored, so the mode is a property of
  // the composer until it is switched off.
  const [temporary, setTemporary] = useState(false);
  // Plain chat (#158): retrieval off, no source list, no citations. Remembered
  // per conversation so a reopened plain chat stays plain.
  const [grounded, setGrounded] = useState(true);
  // Evidence lanes (phase 15b): all sources, My sources only, or Researched
  // only. The server enforces the filter in retrieval, not just the prompt.
  const [laneMode, setLaneMode] = useState<'all' | 'learner' | 'researched'>(
    'all',
  );
  const laneFilter: { sourceLanes?: SourceLane[] } =
    grounded && laneMode !== 'all' ? { sourceLanes: [laneMode] } : {};
  useEffect(() => {
    onGroundedChange?.(grounded);
  }, [grounded, onGroundedChange]);
  // Per-conversation model overrides (issue #135). Empty means "follow the
  // instance default", which is what the server does when the field is absent.
  const [chatPrefs, setChatPreferences] = useChatPreferences();
  const [model, setModel] = useState(chatPrefs.model);
  // Comparing models: two or more, chosen from the same list the model picker
  // uses. The comparison is transient — see `ComparePanel`.
  const [compareModels, setCompareModels] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  // The composer toolbar is a horizontal scroll container, which clips an
  // absolutely positioned listbox inside it. So the compare picker is portalled
  // and placed from the button's rectangle instead.
  const compareButtonRef = useRef<HTMLButtonElement>(null);
  const [comparePosition, setComparePosition] = useState<{
    bottom: number;
    right: number;
  }>({ bottom: 0, right: 0 });
  useEffect(() => {
    if (!compareOpen) return;
    const place = () => {
      const rect = compareButtonRef.current?.getBoundingClientRect();
      if (!rect) return;
      setComparePosition({
        bottom: window.innerHeight - rect.top + 6,
        right: Math.max(8, window.innerWidth - rect.right),
      });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [compareOpen]);
  const [comparison, setComparison] = useState<{
    question: string;
    columns: CompareColumn[];
    sources: Source[];
    pending: boolean;
    /** Sent through the normal path after "Keep this answer". */
    keepModel: string | null;
  } | null>(null);
  const [reasoningEffort, setReasoningEffort] = useState(
    chatPrefs.reasoningEffort,
  );
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const modelOptions = trpc.chat.modelOptions.useQuery(undefined, {
    staleTime: 60_000,
  });
  const saveConversationSettings = trpc.chat.conversationSettings.useMutation();
  const [status, setStatus] = useState('');

  // Streaming accumulation lives in refs (written/read only inside the
  // subscription's event handlers), while liveText/liveSources are the
  // render-safe mirrors (state) for the streaming bubble. Token updates are
  // batched so a fast stream does not re-render markdown per token.
  const streamMessageId = useRef<string | null>(null);
  const streamText = useRef('');
  const streamSources = useRef<Source[]>([]);
  const flushTimer = useRef<number | null>(null);
  const streamRetrieval = useRef<RetrievalDebug | null>(null);
  const [liveText, setLiveText] = useState('');
  const [liveSources, setLiveSources] = useState<Source[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [inspector, setInspector] = useState<RetrievalDebug | null>(null);
  // Text selection inside the message log, for the Ask/Highlight/Cards bar.
  const [selection, setSelection] = useState<{
    text: string;
    x: number;
    y: number;
  } | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  // Drafts and reading position are kept per conversation for this tab, so
  // switching away and back does not lose either (see view-state.ts).
  const viewState = useRef(createViewStateStore());
  // `/` command palette state: which token is open and which command is active.
  const [commandMenu, setCommandMenu] = useState<{
    start: number;
    caret: number;
    items: ReturnType<typeof filterCommands>;
    activeIndex: number;
  } | null>(null);
  const pendingCaret = useRef<number | null>(null);
  // Escape dismisses the palette for the current text only; typing again
  // reopens it. Without this the keyup handler would immediately reopen it.
  const commandDismissed = useRef<string | null>(null);
  // Sources the question is scoped to (`@` mentions). Empty means the topic.
  const [scope, setScope] = useState<MentionDocument[]>([]);
  const [mentionMenu, setMentionMenu] = useState<{
    start: number;
    caret: number;
    items: MentionDocument[];
    activeIndex: number;
  } | null>(null);
  const mentionDismissed = useRef<string | null>(null);
  // Evidence the learner asked to see: the sources of one answer, and - when
  // they clicked a `[n]` - the document to bring into view.
  // Editing a question rewrites it in place and drops the turns after it.
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(
    null,
  );
  // Questions typed while an answer streams; the first one sends on completion.
  const [queued, setQueued] = useState<QueuedQuestion[]>([]);
  // Stream callbacks are created on an earlier render, so they read the live
  // values through refs: whether a stream is running, and what is waiting.
  const pendingRef = useRef<PendingQuestion | null>(null);
  const queuedRef = useRef<QueuedQuestion[]>([]);
  // The document behind a citation, opened at the page it was cited from.
  const [evidence, setEvidence] = useState<{
    sources: Source[];
    number: number | null;
  } | null>(null);
  // Voice capabilities/defaults (dictation engine, TTS provider, speech).
  const voiceConfig = trpc.voice.config.useQuery(undefined);
  // Selection text being read aloud from the floating toolbar.
  const [speakSelection, setSpeakSelection] = useState<string | null>(null);

  // Tutor persona for new answers: seeded from the stored default, then a
  // per-chat choice the user can change at any time.
  const personas = trpc.chat.personas.useQuery(undefined);
  const [persona, setPersona] = useState<string | null>(null);
  if (persona === null && personas.data && personas.data.length > 0) {
    setPersona(
      personas.data.find((item) => item.isDefault)?.id ??
        personas.data[0]?.id ??
        null,
    );
  }

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [pinnedToBottom, setPinnedToBottom] = useState(true);

  // Vision: images attached to the next turn, plus the analysis mode used
  // when images are present. The picker only lists ready images from this
  // workspace (the server re-checks ownership and readiness per turn).
  const visionConfig = trpc.vision.config.useQuery(undefined);
  // Follow-up suggestions under the last answer, keyed to that answer so a new
  // turn (or another conversation) never shows stale suggestions.
  const [followUps, setFollowUps] = useState<{
    key: string;
    items: string[];
  } | null>(null);
  const followUpRequested = useRef<string | null>(null);
  // Conversations open as tabs in this topic, persisted on this device.
  const [openTabs, setOpenTabs] = useState<string[]>(() =>
    readChatTabs(workspaceId),
  );
  const [tabsWorkspace, setTabsWorkspace] = useState(workspaceId);
  if (tabsWorkspace !== workspaceId) {
    setTabsWorkspace(workspaceId);
    setOpenTabs(readChatTabs(workspaceId));
  }
  const [attachedImages, setAttachedImages] = useState<
    { id: string; title: string }[]
  >([]);
  const [visionMode, setVisionMode] = useState<VisionMode>('general');
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const imagesQuery = trpc.document.images.useQuery(
    { workspaceId },
    { enabled: imagePickerOpen },
  );
  const visionReady = Boolean(
    visionConfig.data?.enabled && visionConfig.data?.available,
  );

  function toggleAttachment(image: { id: string; title: string }): void {
    setAttachedImages((current) => {
      if (current.some((item) => item.id === image.id)) {
        return current.filter((item) => item.id !== image.id);
      }
      // Four images is the server-side cap; keep the UI in step with it.
      if (current.length >= 4) return current;
      return [...current, image];
    });
  }

  const workspace = trpc.workspace.list.useQuery(undefined);
  const workspaceName =
    workspace.data?.find((w) => w.id === workspaceId)?.name ?? 'workspace';

  const conversations = trpc.chat.listByWorkspace.useQuery({ workspaceId });
  // The open conversation names the browser tab; closing it falls back to the
  // topic's title (priority 1) because the claim is keyed and removed on unmount.
  useDocumentTitle(
    'conversation',
    activeConversationId
      ? (conversations.data?.find((c) => c.id === activeConversationId)
          ?.title ?? 'Conversation')
      : null,
    2,
  );

  const historyMessages = trpc.chat.messages.useQuery(
    { conversationId: activeConversationId ?? '' },
    { enabled: activeConversationId !== null },
  );

  // A saved conversation remembers its own model and effort; opening it must
  // show them, and a new chat must start from the instance default again.
  // Render-phase adjustment (the documented alternative to setState-in-effect):
  // the key changes only when the selection or its saved overrides change.
  const savedConversation = conversations.data?.find(
    (conversation) => conversation.id === activeConversationId,
  );
  const selectionKey = [
    activeConversationId ?? '',
    savedConversation?.model ?? '',
    savedConversation?.reasoningEffort ?? '',
    String(savedConversation?.grounded ?? true),
  ].join('|');
  const [prevSelectionKey, setPrevSelectionKey] = useState(selectionKey);
  if (prevSelectionKey !== selectionKey) {
    setPrevSelectionKey(selectionKey);
    // A conversation's own override wins; otherwise the per-device preference
    // chosen on Home, in another chat or in Settings applies here too.
    setModel(savedConversation?.model ?? chatPrefs.model);
    setReasoningEffort(
      savedConversation?.reasoningEffort ?? chatPrefs.reasoningEffort,
    );
    setGrounded(savedConversation?.grounded ?? true);
  }

  // Hydrate the view from persisted history whenever a conversation is
  // (re)opened. Mid-stream refetches are ignored so they can't clobber
  // the streaming bubble.
  const streamingRef = useRef(false);
  // The assistant message id the finished stream persisted. A history refetch
  // that started mid-stream (when only the question was stored) can resolve
  // after the answer arrives; applying it would wipe the bubble. So hydration
  // waits until the fetched history actually contains that answer.
  const awaitingMessage = useRef<{
    conversationId: string;
    messageId: string;
  } | null>(null);
  useEffect(() => {
    if (!activeConversationId || !historyMessages.data || streamingRef.current)
      return;
    const awaited = awaitingMessage.current;
    if (awaited) {
      // Only the conversation the answer belongs to waits; another
      // conversation's history hydrates normally.
      if (awaited.conversationId === activeConversationId) {
        if (
          !historyMessages.data.some(
            (message) => message.id === awaited.messageId,
          )
        ) {
          return;
        }
        awaitingMessage.current = null;
      } else {
        awaitingMessage.current = null;
      }
    }
    setMessages(historyMessages.data.map(toLocalMessage));
  }, [activeConversationId, historyMessages.data]);
  useEffect(() => {
    streamingRef.current = pending !== null;
    pendingRef.current = pending;
  }, [pending]);

  useEffect(() => {
    queuedRef.current = queued;
  }, [queued]);

  // A question handed over from Home wins over a saved draft and takes focus,
  // once. It is placed in the composer for editing; nothing is sent here.
  const handedOverDraft = useRef<string | null>(initialDraft);

  // Restore what this browser was doing in the conversation being opened:
  // the unsent draft and the reading position. A stream in flight is left
  // alone because its own effect owns the scroll.
  const restoredRef = useRef<string | null>(null);
  useEffect(() => {
    const selection = `${workspaceId}:${activeConversationId ?? 'new'}`;
    if (restoredRef.current === selection) return;
    restoredRef.current = selection;
    const saved = viewState.current.use(workspaceId, activeConversationId);
    const handed = handedOverDraft.current;
    if (!streamingRef.current) setInput(handed ?? saved.draft);
    if (handed !== null) {
      handedOverDraft.current = null;
      viewState.current.setDraft(handed);
      requestAnimationFrame(() => composerRef.current?.focus());
    }
    if (saved.scrollTop > 0) {
      requestAnimationFrame(() => {
        const el = scrollContainerRef.current;
        if (el) el.scrollTop = saved.scrollTop;
      });
    }
  }, [activeConversationId, workspaceId]);

  useEffect(
    () => () => {
      if (flushTimer.current !== null) window.clearTimeout(flushTimer.current);
    },
    [],
  );

  const savedPrompts = trpc.prompts.list.useQuery(undefined);
  const savedCommands = useMemo(
    () => (savedPrompts.data ?? []).map((prompt) => promptCommand(prompt)),
    [savedPrompts.data],
  );

  const documents = trpc.document.listByWorkspace.useQuery(
    { workspaceId },
    { enabled: grounded },
  );
  const mentionCandidates = useMemo<MentionDocument[]>(
    () =>
      (documents.data ?? [])
        .filter((document) => document.status === 'ready')
        .map((document) => ({
          id: document.id,
          title: document.title,
          fileType: document.fileType,
        })),
    [documents.data],
  );

  const editMessage = trpc.chat.editMessage.useMutation();
  const selectAnswer = trpc.chat.selectAnswer.useMutation({
    onSuccess: () => {
      const conversationId = activeConversationId;
      if (conversationId) {
        void utils.chat.messages.invalidate({ conversationId });
      }
    },
  });
  // "Quiz me on this answer": the reply becomes the quiz's source text, so a
  // question you just read about can be practised immediately.
  const quizFromAnswer = trpc.quiz.generate.useMutation({
    onSuccess: (quiz) => {
      toast.push({
        kind: 'success',
        message: `Quiz ready with ${quiz.questionCount} question${quiz.questionCount === 1 ? '' : 's'}.`,
      });
      void utils.quiz.list.invalidate();
      window.dispatchEvent(
        new CustomEvent('nexus:open-quiz', { detail: { quizId: quiz.id } }),
      );
    },
    onError: (error) =>
      toast.push({ kind: 'error', message: `Quiz failed: ${error.message}` }),
  });

  const compareAnswers = trpc.chat.compareAnswers.useMutation({
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });

  /**
   * Ask the same grounded question of every chosen model. Nothing is stored:
   * the panel's "Keep this answer" re-asks through the normal path, which is the
   * only way an answer becomes a turn.
   */
  function runComparison(question: string): void {
    const models = compareModels;
    setComparison({
      question,
      columns: models.map((each) => ({
        model: each,
        content: null,
        error: null,
      })),
      sources: [],
      pending: true,
      keepModel: null,
    });
    setInput('');
    viewState.current.setDraft('');
    compareAnswers.mutate(
      {
        workspaceId,
        question,
        models,
        persona: persona ?? undefined,
        ...laneFilter,
      },
      {
        onSuccess: (result) =>
          setComparison({
            question,
            columns: result.results,
            sources: result.sources,
            pending: false,
            keepModel: null,
          }),
        onError: (error) =>
          setComparison({
            question,
            columns: models.map((each) => ({
              model: each,
              content: null,
              error: error.message,
            })),
            sources: [],
            pending: false,
            keepModel: null,
          }),
      },
    );
  }

  const setTags = trpc.chat.setTags.useMutation({
    onSuccess: () => {
      void utils.chat.listByWorkspace.invalidate({ workspaceId });
      void utils.chat.recent.invalidate();
    },
  });
  const [tagDraft, setTagDraft] = useState('');
  // Which history row's actions menu is open (button or right-click).
  const [menuFor, setMenuFor] = useState<string | null>(null);
  // Right-click opens the menu at the pointer, not beside the `…` button.
  const [menuAnchor, setMenuAnchor] = useState<{ x: number; y: number } | null>(
    null,
  );
  const archiveConversation = trpc.chat.archive.useMutation({
    onSuccess: () => {
      void utils.chat.listByWorkspace.invalidate({ workspaceId });
      void utils.chat.recent.invalidate();
    },
  });
  // The reason attached to a 👎; null when the comment box is closed.
  const [feedbackDraft, setFeedbackDraft] = useState<{
    messageId: string;
    text: string;
  } | null>(null);

  const feedbackMutation = trpc.chat.feedback.useMutation({
    onError: (err) =>
      toast.push({ kind: 'error', message: `Feedback failed: ${err.message}` }),
  });

  const createHighlight = trpc.notes.highlights.create.useMutation({
    onSuccess: () => {
      toast.push({ kind: 'success', message: 'Highlight saved to Notes' });
      void utils.notes.highlights.list.invalidate();
    },
    onError: (err) =>
      toast.push({
        kind: 'error',
        message: `Highlight failed: ${err.message}`,
      }),
  });
  const generateCards = trpc.study.cards.generate.useMutation({
    onSuccess: (data) => {
      toast.push({
        kind: 'success',
        message: `Created ${data.created.length} flashcard${data.created.length === 1 ? '' : 's'} — open Practice to review.`,
      });
      void utils.study.progress.invalidate({ workspaceId });
      void utils.study.decks.list.invalidate({ workspaceId });
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Cards failed: ${err.message}` }),
  });

  /**
   * Show the Ask/Highlight/Cards toolbar for any selection inside the
   * message log. Listens to selectionchange so keyboard selection works too
   * (mouseup alone missed programmatic and shift+arrow selections).
   */
  useEffect(() => {
    function onSelectionChange(): void {
      const sel = window.getSelection();
      const container = scrollContainerRef.current;
      const text = sel?.toString().trim() ?? '';
      if (!sel || !container || sel.rangeCount === 0 || text.length < 3) {
        setSelection(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer)) {
        setSelection(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setSelection(null);
        return;
      }
      setSelection({
        text: text.slice(0, 4000),
        x: rect.left + rect.width / 2,
        y: rect.top,
      });
    }
    document.addEventListener('selectionchange', onSelectionChange);
    return () =>
      document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  function clearSelection(): void {
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  }

  /** Toggle thumbs up/down on an assistant answer. */
  function setFeedback(message: Message, value: 'up' | 'down'): void {
    const next = message.feedback === value ? null : value;
    setMessages((prev) =>
      prev.map((m) => (m.id === message.id ? { ...m, feedback: next } : m)),
    );
    feedbackMutation.mutate({ messageId: message.id, feedback: next });
    // A 👎 is worth one line of context; a 👍 needs none.
    setFeedbackDraft(
      next === 'down' ? { messageId: message.id, text: '' } : null,
    );
  }

  /** Store the reason typed for a 👎 (Enter or blur). */
  function saveFeedbackReason(): void {
    if (!feedbackDraft) return;
    const comment = feedbackDraft.text.trim();
    setFeedbackDraft(null);
    if (comment === '') return;
    feedbackMutation.mutate({
      messageId: feedbackDraft.messageId,
      feedback: 'down',
      comment,
    });
    setMessages((prev) =>
      prev.map((m) =>
        m.id === feedbackDraft.messageId
          ? { ...m, feedbackComment: comment }
          : m,
      ),
    );
  }

  // Watch for the persisted conversation id when starting a fresh chat.
  const streamStartedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!pending) return;
    streamStartedFor.current = null;
  }, [pending]);

  function resetStreamState(): void {
    if (flushTimer.current !== null) {
      window.clearTimeout(flushTimer.current);
      flushTimer.current = null;
    }
    streamMessageId.current = null;
    streamText.current = '';
    streamSources.current = [];
    streamRetrieval.current = null;
    setLiveText('');
    setLiveSources([]);
    setSearchQuery('');
  }

  function scheduleLiveTextFlush(): void {
    if (flushTimer.current !== null) return;
    flushTimer.current = window.setTimeout(() => {
      flushTimer.current = null;
      setLiveText(streamText.current);
    }, TOKEN_FLUSH_MS);
  }

  // Which model this turn will use, and what its provider says it supports.
  // `undefined` capabilities mean "the provider told us nothing" — no effort
  // control is offered, because sending the parameter would be a guess.
  const selectedCapability = useMemo(() => {
    const options = modelOptions.data?.models ?? [];
    if (model) return options.find((option) => option.id === model);
    return options[0];
  }, [model, modelOptions.data]);
  const effortValues = selectedCapability?.reasoning?.values ?? [];
  const effectiveEffort =
    reasoningEffort || selectedCapability?.reasoning?.default || '';

  function chooseModel(nextModel: string, nextEffort?: string) {
    setModel(nextModel);
    setReasoningEffort(nextEffort ?? '');
    setChatPreferences({
      model: nextModel,
      reasoningEffort: nextEffort ?? '',
    });
    setModelPickerOpen(false);
    // An existing conversation remembers the choice; a new or temporary one
    // carries it in the next request.
    if (activeConversationId && !temporary) {
      saveConversationSettings.mutate({
        conversationId: activeConversationId,
        model: nextModel || null,
        reasoningEffort: nextEffort ?? null,
      });
    }
  }

  const subInput: PendingQuestion | undefined = pending ?? {
    workspaceId,
    message: '',
    history: [],
    persona: persona ?? undefined,
    temporary: temporary || undefined,
    model: model || undefined,
    reasoningEffort: reasoningEffort || undefined,
    ...(grounded ? {} : { grounded: false }),
  };

  trpc.chat.stream.useSubscription(subInput, {
    enabled: pending !== null,
    onData: (event) => {
      switch (event.type) {
        case 'conversation':
          // A temporary chat emits an empty id: nothing was stored, so the
          // transcript stays in memory and History is left alone.
          if (event.conversationId) {
            streamStartedFor.current = event.conversationId;
            setActiveConversationId(event.conversationId);
            if (!temporary) {
              void conversations.refetch();
              // The rail lists chats across topics; a new conversation (or a
              // new title) must show up there without a page reload.
              void utils.chat.recent.invalidate();
            }
          }
          break;
        case 'sources':
          streamSources.current = event.sources;
          streamRetrieval.current = event.retrieval ?? null;
          setLiveSources(event.sources);
          setSearchQuery(event.query);
          setStatus(
            event.sources.length > 0
              ? `Found ${event.sources.length} source${event.sources.length === 1 ? '' : 's'}. Writing answer...`
              : 'No matching sources found. Writing answer...',
          );
          break;
        case 'token': {
          streamText.current += event.token;
          scheduleLiveTextFlush();
          break;
        }
        case 'done': {
          const id = streamMessageId.current;
          const content = streamText.current;
          const sources = streamSources.current;
          const retrieval = streamRetrieval.current;
          const asked = pendingRef.current?.message ?? '';
          resetStreamState();
          pendingRef.current = null;
          setPending(null);
          setStatus('Answer complete');
          awaitingMessage.current =
            event.messageId &&
            (streamStartedFor.current ?? activeConversationId)
              ? {
                  conversationId:
                    streamStartedFor.current ?? activeConversationId ?? '',
                  messageId: event.messageId,
                }
              : null;
          if (id) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === id && m.role === 'assistant'
                  ? {
                      ...m,
                      // A temporary chat stored nothing: keep the optimistic id.
                      id: event.messageId ?? m.id,
                      content,
                      sources,
                      retrieval,
                    }
                  : m,
              ),
            );
          }
          const convId = streamStartedFor.current ?? activeConversationId;
          if (convId) {
            void utils.chat.messages.invalidate({ conversationId: convId });
          }
          void utils.document.listByWorkspace.invalidate({ workspaceId });
          void conversations.refetch();
          // Alerts (per device, off by default): a chime when an answer
          // finishes, and a browser notification if the tab is in the
          // background. Both no-op silently when disabled or unsupported.
          const alertTitle =
            conversations.data?.find((c) => c.id === convId)?.title ??
            workspaceName;
          notifyAnswerReady({
            title: `${alertTitle} — answer ready`,
            body: content || asked,
          });
          playAnswerChime();
          drainQueue();
          break;
        }
        case 'error': {
          const id = streamMessageId.current;
          const convId = streamStartedFor.current ?? activeConversationId;
          resetStreamState();
          pendingRef.current = null;
          setPending(null);
          setStatus('Answer failed');
          if (id) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === id && m.role === 'assistant'
                  ? { ...m, content: event.message, error: true }
                  : m,
              ),
            );
          }
          if (convId)
            void utils.chat.messages.invalidate({ conversationId: convId });
          drainQueue();
          break;
        }
      }
    },
  });

  useEffect(() => {
    if (!pinnedToBottom) return;
    scrollRef.current?.scrollIntoView({
      behavior: pending ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages, liveText, pending, pinnedToBottom]);

  function handleScroll(): void {
    const el = scrollContainerRef.current;
    if (!el) return;
    setPinnedToBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 120);
    // Pinned-to-bottom is not worth restoring: it re-pins by itself.
    viewState.current.setScroll(
      el.scrollHeight - el.scrollTop - el.clientHeight < 120 ? 0 : el.scrollTop,
    );
  }

  /**
   * What the composer's send does: route to a comparison when models are chosen,
   * otherwise send the turn. Kept separate from `handleSend` so "Keep this
   * answer" can send directly without re-entering the comparison.
   */
  function submit(override?: string): void {
    const message = (override ?? input).trim();
    if (!message) return;
    if (compareModels.length >= 2) {
      runComparison(message);
      return;
    }
    handleSend(override);
  }

  function handleSend(
    override?: string,
    conversationOverride?: string | null,
    modelOverride?: string,
  ) {
    const message = (override ?? input).trim();
    if (!message) return;
    // An answer is already streaming: keep the question instead of dropping it.
    if (pendingRef.current) {
      const result = enqueue(queuedRef.current, message, crypto.randomUUID());
      if (!result.accepted) {
        toast.push({
          kind: 'info',
          message:
            'Three questions are already waiting — this one was not kept.',
        });
      }
      queuedRef.current = result.queue;
      setQueued(result.queue);
      setInput('');
      viewState.current.setDraft('');
      setCommandMenu(null);
      setMentionMenu(null);
      return;
    }
    // Attaching images needs a vision-capable provider; the server rejects
    // the turn anyway, so block it before streaming starts.
    if (attachedImages.length > 0 && !visionReady) {
      toast.push({
        kind: 'error',
        message:
          'Vision is not configured. Enable vision and set a vision-capable model in Settings.',
      });
      return;
    }

    const id = crypto.randomUUID();
    const imageDocumentIds = attachedImages.map((image) => image.id);
    awaitingMessage.current = null;
    streamMessageId.current = id;
    streamText.current = '';
    streamSources.current = [];
    setLiveText('');
    setLiveSources([]);
    setStatus(grounded ? 'Searching your documents...' : 'Thinking...');
    setPinnedToBottom(true);
    setPending({
      workspaceId,
      message,
      conversationId:
        conversationOverride === undefined
          ? (activeConversationId ?? undefined)
          : (conversationOverride ?? undefined),
      // The server builds history from persisted messages; the field is kept
      // for wire compatibility only.
      history: [],
      persona: persona ?? undefined,
      imageDocumentIds:
        imageDocumentIds.length > 0 ? imageDocumentIds : undefined,
      visionMode: imageDocumentIds.length > 0 ? visionMode : undefined,
      temporary: temporary || undefined,
      model: (modelOverride ?? model) || undefined,
      reasoningEffort: reasoningEffort || undefined,
      // Omitted when grounded, so the wire stays unchanged for the common case.
      ...(grounded ? {} : { grounded: false }),
      ...(grounded && scope.length > 0
        ? { documentIds: scope.map((document) => document.id) }
        : {}),
      ...laneFilter,
    });
    setInput('');
    // The draft was sent, so this conversation has nothing to restore.
    viewState.current.setDraft('');
    setCommandMenu(null);
    setMentionMenu(null);
    setAttachedImages([]);
    setImagePickerOpen(false);
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: 'user',
        content: message,
        attachments:
          imageDocumentIds.length > 0 ? { imageDocumentIds } : undefined,
      },
      { id, role: 'assistant', content: '' },
    ]);
  }

  function stopGeneration() {
    if (!pending) return;
    const id = streamMessageId.current;
    const content = streamText.current;
    const sources = streamSources.current;
    resetStreamState();
    // Disabling the subscription unsubscribes over the WebSocket, which sets
    // the server's `cancelled` flag and stops generation.
    setPending(null);
    setStatus('Generation stopped');
    if (id) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === id && m.role === 'assistant'
            ? {
                ...m,
                content: content || '_Generation stopped._',
                sources,
                stopped: true,
              }
            : m,
        ),
      );
    }
  }

  /**
   * Ask the last question again. `force` skips the "already streaming" guard for
   * the edit path: the edit removes the old answer first, and `pending` can still
   * be set for a moment after the previous stream finished, which made Save & ask
   * silently do nothing.
   */
  function regenerate(overrideText?: string, force = false) {
    if ((pending && !force) || !activeConversationId) return;
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    const question = overrideText ?? lastUser?.content;
    if (!question) return;

    const id = crypto.randomUUID();
    streamMessageId.current = id;
    streamText.current = '';
    streamSources.current = [];
    setLiveText('');
    setLiveSources([]);
    setStatus(grounded ? 'Searching your documents...' : 'Thinking...');
    setPending({
      workspaceId,
      message: question,
      conversationId: activeConversationId,
      history: [],
      regenerate: true,
      persona: persona ?? undefined,
      ...(grounded ? {} : { grounded: false }),
      ...(grounded && scope.length > 0
        ? { documentIds: scope.map((document) => document.id) }
        : {}),
      ...laneFilter,
    });
    setMessages((prev) => {
      // Drop trailing assistant rows; the server replaces its stored answer.
      const next = [...prev];
      while (next.length > 0 && next[next.length - 1]?.role === 'assistant') {
        next.pop();
      }
      return [...next, { id, role: 'assistant', content: '' }];
    });
  }

  function copyMessage(message: Message) {
    void navigator.clipboard.writeText(message.content).then(() => {
      toast.push({ kind: 'success', message: 'Copied to clipboard' });
    });
  }

  const mineVocabulary = trpc.language.vocabulary.mine.useMutation({
    onSuccess: (data) => {
      toast.push({
        kind: 'success',
        message: `Mined ${data.items.length} term${data.items.length === 1 ? '' : 's'} into your vocabulary.`,
      });
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Mining failed: ${err.message}` }),
  });

  // ⌘K can send the learner here from any screen; the composer is the target.
  useEffect(() => {
    function onFocusComposer() {
      composerRef.current?.focus();
    }
    window.addEventListener('nexus:focus-composer', onFocusComposer);
    return () =>
      window.removeEventListener('nexus:focus-composer', onFocusComposer);
  }, []);

  /** Send the next queued question, if any, once the stream has stopped. */
  function drainQueue(): void {
    const { next, rest } = dequeue(queuedRef.current);
    if (!next) return;
    queuedRef.current = rest;
    setQueued(rest);
    handleSend(next.text);
  }

  function updateMentionMenu(value: string, caret: number): void {
    if (!grounded) {
      setMentionMenu(null);
      return;
    }
    if (mentionDismissed.current === value) {
      setMentionMenu(null);
      return;
    }
    const query = mentionQuery(value, caret);
    if (!query) {
      setMentionMenu(null);
      return;
    }
    const items = filterMentions(
      mentionCandidates,
      query.query,
      scope.map((document) => document.id),
    );
    if (items.length === 0) {
      setMentionMenu(null);
      return;
    }
    setMentionMenu((previous) => ({
      start: query.start,
      caret,
      items,
      activeIndex: Math.min(previous?.activeIndex ?? 0, items.length - 1),
    }));
  }

  function scopeToDocument(document: MentionDocument): void {
    if (!mentionMenu) return;
    // The mention token is scaffolding: the chip carries the scope, so the
    // question text stays clean.
    const cleaned = removeMentionToken(
      input,
      mentionMenu.start,
      mentionMenu.caret,
    );
    setInput(cleaned.text);
    viewState.current.setDraft(cleaned.text);
    pendingCaret.current = cleaned.caret;
    setScope((previous) => [...previous, document]);
    setMentionMenu(null);
  }

  function updateCommandMenu(value: string, caret: number): void {
    if (commandDismissed.current === value) {
      setCommandMenu(null);
      return;
    }
    const query = commandQuery(value, caret);
    if (!query) {
      setCommandMenu(null);
      return;
    }
    const items = filterCommands(query.query, [
      ...CHAT_COMMANDS,
      ...savedCommands,
    ]);
    if (items.length === 0) {
      setCommandMenu(null);
      return;
    }
    setCommandMenu((previous) => ({
      start: query.start,
      caret,
      items,
      activeIndex: Math.min(previous?.activeIndex ?? 0, items.length - 1),
    }));
  }

  const [promptVariables, setPromptVariables] = useState<{
    command: (typeof CHAT_COMMANDS)[number];
    start: number;
    caret: number;
    names: string[];
  } | null>(null);

  function runCommand(command: (typeof CHAT_COMMANDS)[number]): void {
    if (!commandMenu) return;
    const names = parsePromptVariables(command.template);
    if (names.length > 0) {
      // Ask for the values first: a prompt with an unfilled {{variable}} is an
      // instruction the model cannot follow.
      setPromptVariables({
        command,
        start: commandMenu.start,
        caret: commandMenu.caret,
        names,
      });
      setCommandMenu(null);
      return;
    }
    const result = applyCommand(
      input,
      commandMenu.start,
      commandMenu.caret,
      command,
    );
    setInput(result.text);
    viewState.current.setDraft(result.text);
    pendingCaret.current = result.caret;
    setCommandMenu(null);
  }

  useEffect(() => {
    if (pendingCaret.current == null) return;
    const caret = pendingCaret.current;
    pendingCaret.current = null;
    const el = composerRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(caret, caret);
  }, [input]);

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (mentionMenu) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionMenu({
          ...mentionMenu,
          activeIndex:
            (mentionMenu.activeIndex +
              (e.key === 'ArrowDown' ? 1 : mentionMenu.items.length - 1)) %
            mentionMenu.items.length,
        });
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        const document = mentionMenu.items[mentionMenu.activeIndex];
        if (document) {
          e.preventDefault();
          scopeToDocument(document);
          return;
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        mentionDismissed.current = input;
        setMentionMenu(null);
        return;
      }
    }
    if (commandMenu) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setCommandMenu({
          ...commandMenu,
          activeIndex:
            (commandMenu.activeIndex +
              (e.key === 'ArrowDown' ? 1 : commandMenu.items.length - 1)) %
            commandMenu.items.length,
        });
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        const command = commandMenu.items[commandMenu.activeIndex];
        if (command) {
          e.preventDefault();
          runCommand(command);
          return;
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        commandDismissed.current = input;
        setCommandMenu(null);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  function askAboutSelection(): void {
    if (!selection) return;
    setInput((current) =>
      `${current}About this passage: “${selection.text}”\n\n`.trimStart(),
    );
    clearSelection();
    composerRef.current?.focus();
  }

  async function submitEdit(): Promise<void> {
    if (!editing || !activeConversationId) return;
    const text = editing.text.trim();
    if (!text) return;
    const editedId = editing.id;
    try {
      // Edit in place: same conversation, rewritten question, later turns gone.
      // Creating a second conversation for a correction made the chat list
      // collect "(edited)" twins and hid where the answer went.
      await editMessage.mutateAsync({ messageId: editedId, content: text });
      setEditing(null);
      setMessages((prev) => {
        const index = prev.findIndex((m) => m.id === editedId);
        const kept = index === -1 ? prev : prev.slice(0, index + 1);
        return kept.map((m) =>
          m.id === editedId ? { ...m, content: text } : m,
        );
      });
      void utils.chat.messages.invalidate({
        conversationId: activeConversationId,
      });
      void utils.chat.recent.invalidate();
      // Answer the edited question again, in the same conversation.
      regenerate(text, true);
    } catch (err) {
      toast.push({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Could not save the edit',
      });
    }
  }

  function newChat() {
    setActiveConversationId(null);
    setMessages([]);
    setPending(null);
    resetStreamState();
    setStatus('');
  }

  const archived = useMemo(
    () =>
      (conversations.data ?? []).filter(
        (conversation) => conversation.archived,
      ),
    [conversations.data],
  );

  const activeConversations = useMemo(
    () =>
      (conversations.data ?? []).filter(
        (conversation) => !conversation.archived,
      ),
    [conversations.data],
  );

  // Keep the active conversation open as a tab (render-phase adjustment), and
  // remember the tab list per topic on this device.
  if (activeConversationId && !openTabs.includes(activeConversationId)) {
    setOpenTabs(addChatTab(openTabs, activeConversationId));
  }
  useEffect(() => {
    writeChatTabs(workspaceId, openTabs);
  }, [openTabs, workspaceId]);
  const openTabConversations = openTabs
    .map((id) =>
      (conversations.data ?? []).find((conversation) => conversation.id === id),
    )
    .filter(
      (conversation): conversation is NonNullable<typeof conversation> =>
        conversation !== undefined,
    );

  function switchTab(id: string): void {
    // Switching mid-stream would show the live answer in the wrong conversation.
    if (streaming || id === activeConversationId) return;
    setActiveConversationId(id);
    onOpenConversation?.(id);
  }

  function closeTab(id: string): void {
    if (streaming) return;
    const remaining = removeChatTab(openTabs, id);
    setOpenTabs(remaining);
    if (id !== activeConversationId) return;
    const next = remaining[remaining.length - 1] ?? null;
    if (next) {
      setActiveConversationId(next);
      onOpenConversation?.(next);
    } else {
      newChat();
    }
  }

  const activeConversation = conversations.data?.find(
    (conversation) => conversation.id === activeConversationId,
  );
  const activeTitle = activeConversation?.title;
  const activeTags = activeConversation?.tags ?? [];

  function addTag(): void {
    const tag = tagDraft.trim();
    if (!activeConversationId || tag === '') return;
    const next = normalizeTags([...activeTags, tag]);
    setTagDraft('');
    setTags.mutate({ conversationId: activeConversationId, tags: next });
  }

  function removeTag(tag: string): void {
    if (!activeConversationId) return;
    setTags.mutate({
      conversationId: activeConversationId,
      tags: activeTags.filter((existing) => existing !== tag),
    });
  }

  const streaming = pending !== null;

  // The last finished answer, when it is the newest message: follow-up
  // suggestions belong under it and nowhere else.
  const lastAnswer = messages[messages.length - 1];
  const followUpKey =
    !streaming &&
    activeConversationId &&
    lastAnswer &&
    lastAnswer.role === 'assistant' &&
    !lastAnswer.error &&
    lastAnswer.content.trim().length >= 8
      ? `${activeConversationId}:${lastAnswer.id}`
      : null;
  const followUpsMutation = trpc.chat.followUps.useMutation();
  useEffect(() => {
    if (!followUpKey || followUpRequested.current === followUpKey) return;
    followUpRequested.current = followUpKey;
    const [conversationId, messageId] = followUpKey.split(':') as [
      string,
      string,
    ];
    followUpsMutation.mutate(
      { conversationId, messageId },
      {
        onSuccess: (data) => {
          if (followUpRequested.current === followUpKey) {
            setFollowUps({ key: followUpKey, items: data.items });
          }
        },
        onError: () => {
          if (followUpRequested.current === followUpKey) {
            setFollowUps({ key: followUpKey, items: [] });
          }
        },
      },
    );
    // The mutation object is stable enough for this one-shot request keyed by
    // the answer; re-running on every render would re-ask the model.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followUpKey]);
  // Suggestions arrive after the answer is already at the bottom; keep the
  // view pinned so the list is not half-hidden behind the composer.
  useEffect(() => {
    if (!followUpKey || followUps?.key !== followUpKey) return;
    if (followUps.items.length === 0 || !pinnedToBottom) return;
    scrollRef.current?.scrollIntoView({ block: 'end' });
  }, [followUps, followUpKey, pinnedToBottom]);

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1">
        {/* Conversation history (desktop); on smaller screens the header
            exposes a conversation picker instead. */}
        <aside
          aria-label="Conversation history"
          className="hidden w-60 shrink-0 flex-col border-e border-line bg-rail lg:flex"
        >
          <div className="border-b border-line p-3">
            <button
              onClick={newChat}
              disabled={streaming}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface py-2 text-xs font-medium text-zinc-200 shadow-sm transition-colors hover:bg-surface-hover disabled:opacity-50"
            >
              <PlusIcon className="h-3.5 w-3.5" /> New chat
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2.5">
            <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              History
            </p>
            {activeConversations.length === 0 && (
              <p className="px-2.5 py-2 text-xs leading-relaxed text-zinc-500">
                No past chats yet. Conversations are saved automatically.
              </p>
            )}
            <div className="space-y-1">
              {activeConversations.map((conversation) => (
                <div
                  key={conversation.id}
                  className="group relative flex items-center"
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setMenuAnchor({ x: event.clientX, y: event.clientY });
                    setMenuFor(conversation.id);
                  }}
                >
                  <button
                    onClick={() => {
                      setActiveConversationId(conversation.id);
                      // Give the conversation its own URL (ADR 0009) so it can
                      // be bookmarked without disturbing the mounted stream.
                      onOpenConversation?.(conversation.id);
                    }}
                    // Switching mid-stream would show the live answer in the
                    // wrong conversation and invalidate the wrong query.
                    disabled={streaming}
                    className={`flex min-w-0 flex-1 flex-col gap-0.5 rounded-xl px-3 py-2 text-left transition-colors disabled:opacity-60 ${
                      activeConversationId === conversation.id
                        ? 'bg-surface text-zinc-100 shadow-sm ring-1 ring-line'
                        : 'text-zinc-400 hover:bg-surface-hover hover:text-zinc-100'
                    }`}
                  >
                    <span
                      dir="auto"
                      className="block truncate text-[13px] font-medium"
                    >
                      {conversation.title}
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      {formatRelative(conversation.updatedAt)}
                      {' · '}
                      {conversation.messageCount} message
                      {conversation.messageCount === 1 ? '' : 's'}
                      {conversation.tags && conversation.tags.length > 0
                        ? ` · #${conversation.tags.join(' #')}`
                        : ''}
                    </span>
                  </button>
                  <ConversationActionsMenu
                    conversation={{
                      id: conversation.id,
                      title: conversation.title,
                    }}
                    open={menuFor === conversation.id}
                    anchor={menuFor === conversation.id ? menuAnchor : null}
                    onOpenChange={(open) => {
                      setMenuFor(open ? conversation.id : null);
                      if (!open) setMenuAnchor(null);
                    }}
                    onDeleted={(id) => {
                      setOpenTabs((tabs) => removeChatTab(tabs, id));
                      if (id === activeConversationId) {
                        setActiveConversationId(null);
                        setMessages([]);
                      }
                    }}
                  />
                </div>
              ))}
            </div>

            {archived.length > 0 && (
              <details open className="mt-3 border-t border-zinc-800 px-1 pt-2">
                <summary className="cursor-pointer list-none text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Archived ({archived.length})
                </summary>
                <div className="mt-1 space-y-1">
                  {archived.map((conversation) => (
                    <div
                      key={conversation.id}
                      className="group flex items-center gap-1 rounded-lg px-2 py-1"
                      onContextMenu={(event) => {
                        event.preventDefault();
                        setMenuAnchor({ x: event.clientX, y: event.clientY });
                        setMenuFor(conversation.id);
                      }}
                    >
                      <span className="min-w-0 flex-1 truncate text-[12px] text-zinc-500">
                        {conversation.title}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          archiveConversation.mutate({
                            conversationId: conversation.id,
                            archived: false,
                          })
                        }
                        aria-label={`Restore conversation: ${conversation.title}`}
                        className="shrink-0 rounded px-1.5 py-0.5 text-[10px] text-nexus-300 hover:bg-zinc-800"
                      >
                        Restore
                      </button>
                      <ConversationActionsMenu
                        conversation={{
                          id: conversation.id,
                          title: conversation.title,
                          archived: true,
                        }}
                        open={menuFor === conversation.id}
                        anchor={menuFor === conversation.id ? menuAnchor : null}
                        onOpenChange={(open) => {
                          setMenuFor(open ? conversation.id : null);
                          if (!open) setMenuAnchor(null);
                        }}
                        onDeleted={(id) => {
                          setOpenTabs((tabs) => removeChatTab(tabs, id));
                          if (id === activeConversationId) {
                            setActiveConversationId(null);
                            setMessages([]);
                          }
                        }}
                      />
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        </aside>

        {/* Chat */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* Open conversation tabs: the few chats being moved between in this
              topic; History still lists every chat. Closing a tab is not
              deleting the conversation. */}
          {openTabConversations.length > 0 && (
            <nav
              aria-label="Open chats"
              className="flex items-center gap-1 overflow-x-auto border-b border-line bg-rail/60 px-2 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {openTabConversations.map((tab) => {
                const isActive = tab.id === activeConversationId;
                return (
                  <div
                    key={tab.id}
                    className={`flex max-w-[210px] shrink-0 items-center rounded-lg border text-[11px] transition-colors ${
                      isActive
                        ? 'border-nexus-600/50 bg-nexus-600/15 text-zinc-100'
                        : 'border-transparent text-zinc-400 hover:bg-surface-hover hover:text-zinc-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => switchTab(tab.id)}
                      disabled={streaming}
                      aria-current={isActive ? 'page' : undefined}
                      title={tab.title}
                      className="min-w-0 flex-1 truncate px-2 py-1 text-start disabled:opacity-50"
                    >
                      {tab.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => closeTab(tab.id)}
                      disabled={streaming}
                      aria-label={`Close tab: ${tab.title}`}
                      title="Close tab"
                      className="shrink-0 rounded p-1 pe-1.5 text-zinc-500 transition-colors hover:text-zinc-100 focus-visible:text-zinc-100 disabled:opacity-40"
                    >
                      <span aria-hidden>×</span>
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  if (!streaming) newChat();
                }}
                disabled={streaming}
                aria-label="New chat tab"
                title="New chat"
                className={`shrink-0 rounded-lg px-2 py-1 text-[13px] leading-none transition-colors disabled:opacity-40 ${
                  activeConversationId === null
                    ? 'bg-surface-hover text-zinc-100'
                    : 'text-zinc-500 hover:bg-surface-hover hover:text-zinc-100'
                }`}
              >
                +
              </button>
            </nav>
          )}
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-zinc-800 px-4 py-3 md:px-6 md:py-4">
            <div className="min-w-0 flex-1">
              {/* h2: the topic page owns the h1. */}
              <h2
                dir="auto"
                className="truncate text-base font-bold md:text-lg"
                title={activeTitle ?? workspaceName}
              >
                {activeTitle ?? workspaceName}
              </h2>
              <p className="text-xs text-zinc-500">
                {!grounded
                  ? 'Plain chat · answers come from the model, not your documents'
                  : activeConversationId
                    ? 'Saved conversation · grounded in your documents'
                    : 'Answers are grounded in your uploaded documents'}
              </p>
              {activeConversationId && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  {activeTags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-hover px-2 py-0.5 text-[10px] text-zinc-300"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                        className="text-zinc-500 hover:text-red-300"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <input
                    value={tagDraft}
                    onChange={(event) => setTagDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        addTag();
                      }
                      if (event.key === 'Escape') setTagDraft('');
                    }}
                    onBlur={() => addTag()}
                    aria-label="Add tag"
                    placeholder={activeTags.length === 0 ? 'Add tag…' : '+'}
                    maxLength={24}
                    className="w-20 rounded-full border border-dashed border-line bg-transparent px-2 py-0.5 text-[10px] text-zinc-300 outline-none placeholder:text-zinc-600 focus:border-nexus-500 focus:w-32"
                  />
                </div>
              )}
              {conversations.data && conversations.data.length > 0 && (
                <select
                  value={activeConversationId ?? ''}
                  disabled={streaming}
                  onChange={(event) => {
                    setActiveConversationId(event.target.value || null);
                    if (event.target.value) {
                      onOpenConversation?.(event.target.value);
                    }
                  }}
                  aria-label="Conversation"
                  className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-300 outline-none focus:border-nexus-500 disabled:opacity-50 lg:hidden"
                >
                  <option value="">New chat</option>
                  {conversations.data.map((conversation) => (
                    <option key={conversation.id} value={conversation.id}>
                      {conversation.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {activeConversationId && !temporary && (
                <button
                  onClick={() => {
                    archiveConversation.mutate({
                      conversationId: activeConversationId,
                      archived: true,
                    });
                    newChat();
                  }}
                  disabled={streaming}
                  className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-400 transition-colors hover:bg-zinc-800 disabled:opacity-40"
                >
                  Archive
                </button>
              )}
              {messages.length > 0 && (
                <button
                  onClick={newChat}
                  disabled={streaming}
                  className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-400 transition-colors hover:bg-zinc-800 disabled:opacity-40"
                >
                  Clear chat
                </button>
              )}
            </div>
          </div>

          {/* Screen-reader status for stream phases (not per token). */}
          <p className="sr-only" aria-live="polite">
            {status}
          </p>

          {/* Messages */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            role="log"
            className="flex-1 overflow-y-auto"
          >
            <div className="chat-reading mx-auto px-3 py-4 md:px-6 md:py-6">
              {messages.length === 0 && !streaming && (
                <div className="mt-16 text-center text-zinc-500" dir="auto">
                  <p className="text-sm">
                    {activeConversationId
                      ? 'This conversation is empty.'
                      : grounded
                        ? 'Ask anything about the documents in this workspace.'
                        : 'A plain chat: the model answers from what it knows, and nothing is retrieved.'}
                  </p>
                  {!activeConversationId && (
                    <p className="mt-1 text-xs text-zinc-600">
                      {grounded
                        ? 'Try: "Summarize the key points" or "What does the report say about X?"'
                        : 'Turn sources back on any time to ask about your documents.'}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-4">
                {messages.map((message, index) => {
                  // While streaming, the live bubble below represents the
                  // pending assistant turn; skip its empty placeholder so it
                  // does not render as a second "Thinking..." bubble.
                  if (
                    streaming &&
                    message.role === 'assistant' &&
                    message.content === ''
                  ) {
                    return null;
                  }
                  return (
                    <div key={message.id}>
                      <div
                        className={`chat-message flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                            message.role === 'user'
                              ? 'bg-nexus-600 text-white'
                              : message.error
                                ? 'border border-red-900/60 bg-red-950/30 text-red-300'
                                : 'border border-zinc-800 bg-zinc-900'
                          }`}
                        >
                          {message.role === 'assistant' ? (
                            <>
                              <div className="markdown-body">
                                {message.content ? (
                                  <Suspense
                                    fallback={
                                      <MarkdownFallback
                                        content={message.content}
                                      />
                                    }
                                  >
                                    <Markdown
                                      content={message.content}
                                      onCitationClick={
                                        message.sources &&
                                        message.sources.length > 0
                                          ? (number) =>
                                              setEvidence({
                                                sources: message.sources ?? [],
                                                number,
                                              })
                                          : undefined
                                      }
                                    />
                                  </Suspense>
                                ) : (
                                  <span className="text-zinc-500">
                                    Thinking...
                                  </span>
                                )}
                              </div>
                              {message.content &&
                                !message.error &&
                                parseStructuredAnswers(message.content).map(
                                  (answer, index) => (
                                    <StructuredAnswer
                                      key={index}
                                      workspaceId={workspaceId}
                                      answer={answer}
                                    />
                                  ),
                                )}
                              {message.stopped && (
                                <p className="mt-1.5 text-[10px] uppercase tracking-wide text-zinc-500">
                                  Stopped
                                </p>
                              )}
                              {message.sources &&
                                message.sources.length > 0 && (
                                  <SourcesPanel
                                    sources={message.sources}
                                    onOpenEvidence={() =>
                                      setEvidence({
                                        sources: message.sources ?? [],
                                        number: null,
                                      })
                                    }
                                    onInspect={
                                      message.retrieval
                                        ? () =>
                                            setInspector(
                                              message.retrieval ?? null,
                                            )
                                        : undefined
                                    }
                                  />
                                )}
                              {message.usage && (
                                <p className="mt-1.5 text-[10px] text-zinc-600">
                                  {message.usage.totalTokens} tokens (
                                  {message.usage.promptTokens} in ·{' '}
                                  {message.usage.completionTokens} out)
                                </p>
                              )}
                              {!streaming && (
                                <div className="mt-2 border-t border-zinc-800 pt-1.5 text-[11px] text-zinc-500">
                                  <div className="flex items-center gap-3">
                                    <button
                                      onClick={() => copyMessage(message)}
                                      className="hover:text-zinc-300"
                                    >
                                      Copy
                                    </button>
                                    {(message.answerCount ?? 1) > 1 && (
                                      <span
                                        className="flex items-center gap-1"
                                        aria-label="Answer versions"
                                      >
                                        <button
                                          type="button"
                                          onClick={() =>
                                            selectAnswer.mutate({
                                              messageId: message.id,
                                              index:
                                                (message.answerIndex ?? 1) - 2,
                                            })
                                          }
                                          disabled={
                                            (message.answerIndex ?? 1) <= 1 ||
                                            selectAnswer.isPending
                                          }
                                          aria-label="Previous answer"
                                          title="Previous answer"
                                          className="rounded px-1 hover:text-zinc-300 disabled:opacity-30"
                                        >
                                          ‹
                                        </button>
                                        <span className="tabular-nums text-[10px] text-zinc-500">
                                          {message.answerIndex ?? 1}/
                                          {message.answerCount}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            selectAnswer.mutate({
                                              messageId: message.id,
                                              index: message.answerIndex ?? 0,
                                            })
                                          }
                                          disabled={
                                            (message.answerIndex ?? 1) >=
                                              (message.answerCount ?? 1) ||
                                            selectAnswer.isPending
                                          }
                                          aria-label="Next answer"
                                          title="Next answer"
                                          className="rounded px-1 hover:text-zinc-300 disabled:opacity-30"
                                        >
                                          ›
                                        </button>
                                      </span>
                                    )}
                                    {message.error && (
                                      <button
                                        onClick={() => regenerate()}
                                        className="hover:text-zinc-300"
                                      >
                                        Retry
                                      </button>
                                    )}
                                    {!message.error &&
                                      activeConversationId !== null &&
                                      index === messages.length - 1 && (
                                        <button
                                          onClick={() => regenerate()}
                                          className="hover:text-zinc-300"
                                        >
                                          Regenerate
                                        </button>
                                      )}
                                    {message.retrieval && (
                                      <button
                                        onClick={() =>
                                          setInspector(
                                            message.retrieval ?? null,
                                          )
                                        }
                                        className="hover:text-zinc-300"
                                      >
                                        Why?
                                      </button>
                                    )}
                                    {!message.error &&
                                      message.content.length >= 20 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            quizFromAnswer.mutate({
                                              workspaceId,
                                              text: message.content.slice(
                                                0,
                                                8000,
                                              ),
                                              count: 5,
                                              kinds: ['mcq', 'truefalse'],
                                            })
                                          }
                                          disabled={quizFromAnswer.isPending}
                                          title="Generate a quiz from this answer"
                                          className="hover:text-zinc-300 disabled:opacity-40"
                                        >
                                          {quizFromAnswer.isPending
                                            ? 'Quizzing…'
                                            : 'Quiz me'}
                                        </button>
                                      )}
                                    {!message.error &&
                                      activeConversationId !== null && (
                                        <span className="ml-auto flex items-center gap-2">
                                          <button
                                            onClick={() =>
                                              setFeedback(message, 'up')
                                            }
                                            aria-label="Helpful answer"
                                            title="Helpful"
                                            className={
                                              message.feedback === 'up'
                                                ? 'text-emerald-400'
                                                : 'hover:text-zinc-300'
                                            }
                                          >
                                            👍
                                          </button>
                                          <button
                                            onClick={() =>
                                              setFeedback(message, 'down')
                                            }
                                            aria-label="Not helpful"
                                            title="Not helpful"
                                            className={
                                              message.feedback === 'down'
                                                ? 'text-red-400'
                                                : 'hover:text-zinc-300'
                                            }
                                          >
                                            👎
                                          </button>
                                        </span>
                                      )}
                                  </div>
                                  {feedbackDraft?.messageId === message.id && (
                                    <input
                                      value={feedbackDraft.text}
                                      onChange={(event) =>
                                        setFeedbackDraft({
                                          messageId: message.id,
                                          text: event.target.value,
                                        })
                                      }
                                      onKeyDown={(event) => {
                                        if (event.key === 'Enter') {
                                          event.preventDefault();
                                          saveFeedbackReason();
                                        }
                                        if (event.key === 'Escape') {
                                          setFeedbackDraft(null);
                                        }
                                      }}
                                      onBlur={() => saveFeedbackReason()}
                                      aria-label="What was wrong with this answer"
                                      placeholder="What was wrong? (optional)"
                                      maxLength={280}
                                      className="mt-1.5 w-full rounded-lg border border-line bg-surface-hover px-2 py-1 text-[11px] text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
                                    />
                                  )}
                                  {message.feedbackComment && (
                                    <p className="mt-1 text-[10px] italic text-zinc-500">
                                      “{message.feedbackComment}”
                                    </p>
                                  )}
                                  {message.content && !message.error && (
                                    <ReadAloudPlayer
                                      text={message.content}
                                      workspaceId={workspaceId}
                                      config={voiceConfig.data}
                                    />
                                  )}
                                </div>
                              )}
                            </>
                          ) : (
                            <>
                              {message.attachments?.imageDocumentIds.length ? (
                                <div className="mb-2 flex flex-wrap gap-1.5">
                                  {message.attachments.imageDocumentIds.map(
                                    (imageId: string) => (
                                      <a
                                        key={imageId}
                                        href={documentImageUrl(imageId)}
                                        target="_blank"
                                        rel="noreferrer noopener"
                                        className="block"
                                      >
                                        <img
                                          src={documentImageUrl(imageId)}
                                          alt="Attached image"
                                          className="max-h-40 rounded-lg border border-white/20 object-contain"
                                        />
                                      </a>
                                    ),
                                  )}
                                </div>
                              ) : null}
                              <p className="whitespace-pre-wrap">
                                {message.content}
                              </p>
                              {activeConversationId && !streaming && (
                                <div className="mt-1.5 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditing({
                                        id: message.id,
                                        text: message.content,
                                      })
                                    }
                                    aria-label="Edit question"
                                    className="rounded px-1.5 py-0.5 text-[10px] text-white/85 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white/70"
                                  >
                                    Edit
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {editing?.id === message.id && (
                        <div className="mt-2 rounded-xl border border-line bg-popover p-3">
                          <label
                            htmlFor={`edit-${message.id}`}
                            className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500"
                          >
                            Edit your question
                          </label>
                          <textarea
                            id={`edit-${message.id}`}
                            value={editing.text}
                            onChange={(event) =>
                              setEditing({
                                id: message.id,
                                text: event.target.value,
                              })
                            }
                            aria-label="Edit question"
                            rows={3}
                            dir="auto"
                            className="mt-1.5 w-full resize-none rounded-lg border border-line bg-surface-hover px-2.5 py-2 text-sm text-zinc-100 outline-none focus:border-nexus-500"
                          />
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[10px] leading-relaxed text-zinc-500">
                              {(() => {
                                // Everything after this question was an answer
                                // to the old wording, so it goes with it.
                                const index = messages.findIndex(
                                  (m) => m.id === message.id,
                                );
                                const later =
                                  index === -1
                                    ? 0
                                    : messages.length - index - 1;
                                return later > 0
                                  ? `Saving re-asks this question here and removes ${later} later message${later === 1 ? '' : 's'}.`
                                  : 'Saving re-asks this question here.';
                              })()}
                            </p>
                            <span className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditing(null)}
                                className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void submitEdit()}
                                disabled={
                                  editMessage.isPending ||
                                  editing.text.trim() === ''
                                }
                                className="rounded-lg bg-nexus-600 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-50"
                              >
                                {editMessage.isPending
                                  ? 'Saving…'
                                  : 'Save & ask'}
                              </button>
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Live streaming bubble */}
                {streaming && (
                  <div className="flex justify-start">
                    <div className="max-w-[85%] rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm leading-relaxed">
                      {liveSources.length > 0 && (
                        <p className="mb-1 text-xs text-emerald-400">
                          Found {liveSources.length} relevant source
                          {liveSources.length === 1 ? '' : 's'}
                        </p>
                      )}
                      {searchQuery && searchQuery !== pending?.message && (
                        <p className="mb-2 text-[10px] text-zinc-500">
                          Searched for: “{searchQuery}”
                        </p>
                      )}
                      <div className="markdown-body">
                        {liveText ? (
                          <>
                            <Suspense
                              fallback={<MarkdownFallback content={liveText} />}
                            >
                              <Markdown content={liveText} />
                            </Suspense>
                            <span className="streaming-caret" />
                          </>
                        ) : (
                          <span className="animate-pulse text-zinc-500">
                            Searching your documents...
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              {followUpKey &&
                followUps?.key === followUpKey &&
                followUps.items.length > 0 && (
                  <section aria-label="Suggested follow-ups" className="mt-4">
                    <h3 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Follow up
                    </h3>
                    <div className="mt-1.5 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                      {followUps.items.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => {
                            // Prefill, do not send: the learner can edit first.
                            setInput(suggestion);
                            // Persist the draft too, so a late view-state
                            // restore (conversation/history settling) cannot
                            // wipe the prefilled question back to empty.
                            viewState.current.setDraft(suggestion);
                            composerRef.current?.focus();
                          }}
                          className="block w-full px-3.5 py-2.5 text-start text-[13px] leading-relaxed text-zinc-300 transition-colors hover:bg-surface-hover hover:text-zinc-100"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              <div ref={scrollRef} />
            </div>

            {!pinnedToBottom && (
              <button
                onClick={() => {
                  setPinnedToBottom(true);
                  scrollRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'end',
                  });
                }}
                className="sticky bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-zinc-700 bg-zinc-900/95 px-3 py-1.5 text-xs text-zinc-300 shadow-lg hover:bg-zinc-800"
              >
                ↓ Jump to latest
              </button>
            )}
          </div>

          {/* Composer */}
          <div className="border-t border-zinc-800 p-3 md:p-4">
            <div className="mx-auto max-w-3xl">
              {comparison && (
                <ComparePanel
                  question={comparison.question}
                  columns={comparison.columns}
                  sources={comparison.sources}
                  pending={comparison.pending}
                  onKeep={(kept) => {
                    const question = comparison.question;
                    setComparison(null);
                    setCompareModels([]);
                    // Asking through the normal path is what makes the kept
                    // answer a real, persisted turn.
                    setModel(kept);
                    handleSend(question, undefined, kept);
                  }}
                  onDismiss={() => {
                    setComparison(null);
                    setCompareModels([]);
                  }}
                />
              )}
              {personas.data && personas.data.length > 0 && (
                <div className="mb-2 flex items-center gap-2">
                  <label
                    htmlFor="persona-select"
                    className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500"
                  >
                    Mode
                  </label>
                  <select
                    id="persona-select"
                    value={persona ?? 'default'}
                    disabled={streaming}
                    onChange={(event) => setPersona(event.target.value)}
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-300 outline-none focus:border-nexus-500 disabled:opacity-50"
                  >
                    {personas.data.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <span className="truncate text-[10px] text-zinc-600">
                    {!grounded
                      ? 'Persona applied, without your sources.'
                      : (personas.data.find((item) => item.id === persona)
                          ?.description ?? '')}
                  </span>
                </div>
              )}

              {/* Vision attachments: chips for the images on this turn plus
                  the analysis mode the answer should use. */}
              {attachedImages.length > 0 && (
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  {attachedImages.map((image) => (
                    <span
                      key={image.id}
                      className="relative flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 py-0.5 pl-0.5 pr-1.5"
                    >
                      <img
                        src={documentImageUrl(image.id)}
                        alt=""
                        className="h-8 w-8 rounded object-cover"
                      />
                      <span
                        className="max-w-28 truncate text-[11px] text-zinc-300"
                        title={image.title}
                      >
                        {image.title}
                      </span>
                      <button
                        onClick={() =>
                          setAttachedImages((current) =>
                            current.filter((item) => item.id !== image.id),
                          )
                        }
                        aria-label={`Remove ${image.title}`}
                        className="rounded px-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <label
                    htmlFor="vision-mode"
                    className="ml-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500"
                  >
                    Vision
                  </label>
                  <select
                    id="vision-mode"
                    value={visionMode}
                    disabled={streaming}
                    onChange={(event) =>
                      setVisionMode(event.target.value as VisionMode)
                    }
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-300 outline-none focus:border-nexus-500 disabled:opacity-50"
                  >
                    {VISION_MODES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <span className="truncate text-[10px] text-zinc-600">
                    {VISION_MODES.find((item) => item.id === visionMode)?.hint}
                  </span>
                </div>
              )}

              {imagePickerOpen && (
                <div className="mb-2 rounded-xl border border-zinc-700 bg-zinc-900 p-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Attach an image from this workspace
                    </p>
                    <button
                      onClick={() => setImagePickerOpen(false)}
                      className="text-[10px] text-zinc-500 hover:text-zinc-300"
                    >
                      Close
                    </button>
                  </div>
                  {imagesQuery.isLoading && (
                    <p className="px-1 py-2 text-[11px] text-zinc-600">
                      Loading images...
                    </p>
                  )}
                  {!imagesQuery.isLoading &&
                    (imagesQuery.data?.length ?? 0) === 0 && (
                      <p className="px-1 py-2 text-[11px] text-zinc-600">
                        No images yet. Upload a photo, a diagram or a painting
                        above and it will appear here once it is indexed.
                      </p>
                    )}
                  <div className="flex flex-wrap gap-1.5">
                    {imagesQuery.data?.slice(0, 12).map((image) => {
                      const selected = attachedImages.some(
                        (item) => item.id === image.id,
                      );
                      return (
                        <button
                          key={image.id}
                          onClick={() =>
                            toggleAttachment({
                              id: image.id,
                              title: image.title,
                            })
                          }
                          aria-pressed={selected}
                          title={image.title}
                          className={`overflow-hidden rounded-lg border text-left transition-colors ${
                            selected
                              ? 'border-nexus-500 ring-1 ring-nexus-500/60'
                              : 'border-zinc-700 hover:border-zinc-500'
                          }`}
                        >
                          <img
                            src={documentImageUrl(image.id)}
                            alt={image.title}
                            className="h-16 w-24 object-cover"
                          />
                          <span className="block max-w-24 truncate px-1 py-0.5 text-[10px] text-zinc-400">
                            {image.title}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="relative rounded-[1.75rem] border border-line bg-surface/85 p-2.5 shadow-[0_16px_44px_-30px_rgba(10,8,18,0.45)] backdrop-blur-sm transition-colors focus-within:border-nexus-500">
                {modelPickerOpen && (
                  <div
                    role="listbox"
                    aria-label="Model"
                    className="absolute bottom-[calc(100%+6px)] start-0 z-30 max-h-72 w-80 overflow-y-auto rounded-xl border border-line bg-popover p-1 shadow-float"
                  >
                    <button
                      role="option"
                      aria-selected={model === ''}
                      onClick={() => chooseModel('')}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start text-[12px] text-zinc-300 hover:bg-surface-hover"
                    >
                      <span>Instance default</span>
                      {model === '' && (
                        <IconCheck className="h-3.5 w-3.5 text-nexus-300" />
                      )}
                    </button>
                    {(modelOptions.data?.models ?? []).map((option) => (
                      <button
                        key={option.id}
                        role="option"
                        aria-selected={model === option.id}
                        onClick={() =>
                          chooseModel(
                            option.id,
                            option.reasoning?.default ?? '',
                          )
                        }
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-start text-[12px] text-zinc-300 hover:bg-surface-hover"
                      >
                        <span className="min-w-0 truncate font-mono">
                          {option.label ?? option.id}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 text-[9px] uppercase tracking-wide text-zinc-500">
                          {option.reasoning && (
                            <span className="text-nexus-300">reasoning</span>
                          )}
                          {option.contextWindow && (
                            <span>
                              {Math.round(option.contextWindow / 1000)}k
                            </span>
                          )}
                        </span>
                      </button>
                    ))}
                    {modelOptions.data?.models.length === 0 && (
                      <p className="px-2.5 py-2 text-[11px] text-zinc-500">
                        This endpoint did not list its models. The instance
                        default stays in use.
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 px-1 pb-2">
                  <button
                    type="button"
                    onClick={() => setGrounded((on) => !on)}
                    aria-pressed={grounded}
                    title={
                      grounded
                        ? "Answers are grounded in this topic's sources. Turn off for a plain chat."
                        : 'Plain chat: no retrieval, no citations. Turn on to ground answers in your sources.'
                    }
                    className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] whitespace-nowrap transition-colors ${
                      grounded
                        ? 'border-line text-zinc-400 hover:bg-surface-hover'
                        : 'border-nexus-500 bg-nexus-600/15 text-nexus-200'
                    }`}
                  >
                    <IconBook className="h-3.5 w-3.5" />
                    {grounded ? 'Sources on' : 'Plain chat'}
                  </button>

                  {grounded && (
                    <select
                      aria-label="Evidence lanes"
                      value={laneMode}
                      onChange={(event) =>
                        setLaneMode(
                          event.target.value as
                            'all' | 'learner' | 'researched',
                        )
                      }
                      title="Choose which evidence lane answers may use"
                      className="shrink-0 rounded-full border border-line bg-transparent px-2.5 py-1 text-[11px] text-zinc-400 outline-none transition-colors hover:bg-surface-hover focus:border-nexus-500"
                    >
                      <option value="all">All sources</option>
                      <option value="learner">My sources only</option>
                      <option value="researched">Researched only</option>
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setTemporary((on) => !on);
                      if (!temporary) setActiveConversationId(null);
                    }}
                    aria-pressed={temporary}
                    title="Temporary chat: nothing is saved"
                    className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] whitespace-nowrap transition-colors ${
                      temporary
                        ? 'border-amber-700/60 bg-amber-950/40 text-amber-300'
                        : 'border-line text-zinc-400 hover:bg-surface-hover'
                    }`}
                  >
                    <IconEyeOff className="h-3.5 w-3.5" />
                    {temporary ? 'Temporary' : 'Temporary off'}
                  </button>

                  <div className="relative shrink-0">
                    <button
                      ref={compareButtonRef}
                      type="button"
                      onClick={() => setCompareOpen((open) => !open)}
                      aria-label="Compare models"
                      aria-haspopup="listbox"
                      aria-expanded={compareOpen}
                      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] whitespace-nowrap transition-colors ${
                        compareModels.length >= 2
                          ? 'border-nexus-600 bg-nexus-600/15 text-nexus-200'
                          : 'border-line text-zinc-400 hover:bg-surface-hover'
                      }`}
                    >
                      Compare
                      {compareModels.length > 0 && (
                        <span className="tabular-nums">
                          {compareModels.length}
                        </span>
                      )}
                    </button>
                    {compareOpen &&
                      createPortal(
                        <div
                          role="listbox"
                          aria-label="Models to compare"
                          aria-multiselectable="true"
                          style={{
                            bottom: comparePosition.bottom,
                            right: comparePosition.right,
                          }}
                          className="fixed z-50 max-h-64 w-64 overflow-y-auto rounded-xl border border-line bg-popover p-1 shadow-float"
                        >
                          <p className="px-2 py-1 text-[10px] leading-relaxed text-zinc-500">
                            Pick 2-4 models. The next question goes to all of
                            them with the same sources.
                          </p>
                          {(modelOptions.data?.models ?? []).map((option) => {
                            const chosen = compareModels.includes(option.id);
                            return (
                              <button
                                key={option.id}
                                type="button"
                                role="option"
                                aria-selected={chosen}
                                onClick={() =>
                                  setCompareModels((prev) =>
                                    chosen
                                      ? prev.filter((id) => id !== option.id)
                                      : prev.length >= 4
                                        ? prev
                                        : [...prev, option.id],
                                  )
                                }
                                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[11px] transition-colors hover:bg-surface-hover ${
                                  chosen ? 'text-zinc-100' : 'text-zinc-400'
                                }`}
                              >
                                <span
                                  aria-hidden
                                  className="w-3 text-nexus-400"
                                >
                                  {chosen ? '✓' : ''}
                                </span>
                                <span className="min-w-0 flex-1 truncate font-mono">
                                  {option.id}
                                </span>
                              </button>
                            );
                          })}
                          {(modelOptions.data?.models ?? []).length === 0 && (
                            <p className="px-2 py-2 text-[11px] text-zinc-500">
                              This endpoint did not list its models.
                            </p>
                          )}
                        </div>,
                        document.getElementById('main-content') ??
                          document.body,
                      )}
                  </div>

                  <div className="shrink-0">
                    <button
                      type="button"
                      onClick={() => setModelPickerOpen((open) => !open)}
                      aria-label={`Model: ${model || selectedCapability?.id || 'default model'}`}
                      aria-haspopup="listbox"
                      aria-expanded={modelPickerOpen}
                      title={model || selectedCapability?.id || 'default model'}
                      className="flex max-w-[16rem] items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] whitespace-nowrap text-zinc-400 transition-colors hover:bg-surface-hover"
                    >
                      <IconCpu className="h-3.5 w-3.5 text-zinc-500" />
                      <span className="hidden truncate font-mono sm:inline">
                        {model || selectedCapability?.id || 'default model'}
                      </span>
                      <IconChevronDown className="h-3 w-3 text-zinc-500" />
                    </button>
                  </div>

                  {effortValues.length > 0 && (
                    <div
                      role="group"
                      aria-label="Reasoning effort"
                      className="flex shrink-0 items-center gap-0.5 rounded-full border border-line p-0.5"
                    >
                      {effortValues.map((value) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => chooseModel(model, value)}
                          aria-pressed={effectiveEffort === value}
                          className={`rounded-md px-1.5 py-0.5 text-[10px] transition-colors ${
                            effectiveEffort === value
                              ? 'bg-surface-hover text-zinc-100'
                              : 'text-zinc-500 hover:text-zinc-300'
                          }`}
                        >
                          {value}
                        </button>
                      ))}
                    </div>
                  )}

                  {temporary && (
                    <span className="ms-auto text-[10px] text-amber-400/80">
                      Not saved — closing this page discards it
                    </span>
                  )}
                </div>
                {queued.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-wide text-zinc-500">
                      {queueLabel(queued.length)}
                    </span>
                    {queued.map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex max-w-[18rem] items-center gap-1 rounded-full border border-line bg-surface-hover px-2 py-0.5 text-[11px] text-zinc-300"
                      >
                        <span className="truncate">{item.text}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = removeQueued(
                              queuedRef.current,
                              item.id,
                            );
                            queuedRef.current = next;
                            setQueued(next);
                          }}
                          aria-label={`Remove queued question: ${item.text}`}
                          className="shrink-0 rounded-full px-1 text-zinc-500 hover:text-zinc-200"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {grounded && scope.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-wide text-zinc-500">
                      {scopeLabel(scope)}
                    </span>
                    {scope.map((document) => (
                      <span
                        key={document.id}
                        className="inline-flex max-w-[16rem] items-center gap-1 rounded-full border border-nexus-700/50 bg-nexus-950/40 px-2 py-0.5 text-[11px] text-nexus-200"
                      >
                        <span className="truncate">{document.title}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setScope((previous) =>
                              previous.filter(
                                (item) => item.id !== document.id,
                              ),
                            )
                          }
                          aria-label={`Stop scoping to ${document.title}`}
                          className="shrink-0 rounded-full px-1 text-nexus-300 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-nexus-400"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={() => setScope([])}
                      className="text-[10px] text-zinc-500 underline underline-offset-2 hover:text-zinc-300"
                    >
                      All sources
                    </button>
                  </div>
                )}
                <div className="relative flex items-end gap-2 px-0.5 pb-0.5">
                  {promptVariables && (
                    <PromptVariables
                      name={promptVariables.command.label}
                      names={promptVariables.names}
                      onCancel={() => setPromptVariables(null)}
                      onInsert={(values) => {
                        const filled = fillPromptTemplate(
                          promptVariables.command.template,
                          values,
                        );
                        const result = applyCommand(
                          input,
                          promptVariables.start,
                          promptVariables.caret,
                          { ...promptVariables.command, template: filled },
                        );
                        setInput(result.text);
                        viewState.current.setDraft(result.text);
                        pendingCaret.current = result.caret;
                        setPromptVariables(null);
                      }}
                    />
                  )}
                  {mentionMenu && (
                    <MentionMenu
                      id="composer-mentions"
                      documents={mentionMenu.items}
                      activeIndex={mentionMenu.activeIndex}
                      onSelect={scopeToDocument}
                      onHover={(index) =>
                        setMentionMenu((menu) =>
                          menu ? { ...menu, activeIndex: index } : menu,
                        )
                      }
                    />
                  )}
                  {commandMenu && (
                    <CommandMenu
                      id="composer-commands"
                      commands={commandMenu.items}
                      activeIndex={commandMenu.activeIndex}
                      onSelect={runCommand}
                      onHover={(index) =>
                        setCommandMenu((menu) =>
                          menu ? { ...menu, activeIndex: index } : menu,
                        )
                      }
                    />
                  )}
                  <textarea
                    ref={composerRef}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      viewState.current.setDraft(e.target.value);
                      updateCommandMenu(
                        e.target.value,
                        e.target.selectionStart ?? e.target.value.length,
                      );
                      updateMentionMenu(
                        e.target.value,
                        e.target.selectionStart ?? e.target.value.length,
                      );
                    }}
                    onKeyDown={handleKeyDown}
                    onKeyUp={(e) => {
                      const caret =
                        e.currentTarget.selectionStart ??
                        e.currentTarget.value.length;
                      updateCommandMenu(e.currentTarget.value, caret);
                      updateMentionMenu(e.currentTarget.value, caret);
                    }}
                    onBlur={() => {
                      setCommandMenu(null);
                      setMentionMenu(null);
                    }}
                    rows={2}
                    aria-label="Message"
                    // `dir="auto"` keeps an English placeholder (and an English
                    // question) left-to-right inside an RTL interface.
                    dir="auto"
                    title={
                      grounded
                        ? 'Type / for moves and @ to scope a document'
                        : undefined
                    }
                    placeholder={
                      grounded
                        ? scope.length > 0
                          ? 'Ask about the selected sources…'
                          : 'Ask about the documents…'
                        : 'Ask anything — this chat does not read your sources'
                    }
                    className="min-h-11 max-h-40 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm leading-relaxed outline-none placeholder:text-zinc-500"
                  />
                  {grounded && (
                    <ComposerSources
                      workspaceId={workspaceId}
                      disabled={streaming}
                      onAttached={() =>
                        void utils.document.listByWorkspace.invalidate({
                          workspaceId,
                        })
                      }
                    />
                  )}
                  {visionReady && (
                    <button
                      onClick={() => setImagePickerOpen((open) => !open)}
                      disabled={streaming}
                      aria-label="Attach an image"
                      aria-expanded={imagePickerOpen}
                      title="Attach an image from this workspace"
                      className={`rounded-full border p-2 transition-colors disabled:opacity-40 ${
                        attachedImages.length > 0
                          ? 'border-nexus-500 bg-nexus-600/15 text-nexus-200'
                          : 'border-line text-zinc-400 hover:bg-surface-hover hover:text-zinc-200'
                      }`}
                    >
                      <ImageIcon className="h-4 w-4" />
                    </button>
                  )}
                  <MicControl
                    workspaceId={workspaceId}
                    config={voiceConfig.data}
                    disabled={streaming}
                    onTranscript={(text) => {
                      setInput(text);
                      composerRef.current?.focus();
                      if (voiceConfig.data?.autoSend) submit(text);
                    }}
                  />
                  {streaming ? (
                    <button
                      onClick={stopGeneration}
                      aria-label="Stop generating"
                      title="Stop generating"
                      className="rounded-full border border-line p-2 text-zinc-400 transition-colors hover:bg-surface-hover hover:text-zinc-200"
                    >
                      <StopIcon className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      onClick={() => submit()}
                      disabled={!input.trim()}
                      aria-label={streaming ? 'Queue message' : 'Send message'}
                      title={streaming ? 'Queue for after this answer' : 'Send'}
                      className="rounded-full bg-nexus-600 p-2 text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
                    >
                      <SendIcon className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-1.5 text-center text-[10px] text-zinc-600">
                Enter to send · Shift+Enter for a new line
              </p>
            </div>
          </div>
        </div>

        {/* Evidence opens over the sources rail (wide) or as a sheet (phone),
            so the transcript keeps its readable width either way. */}
        {evidence && (
          <EvidenceDock
            sources={evidence.sources}
            initialNumber={evidence.number}
            onClose={() => setEvidence(null)}
            onAsk={(prompt) => {
              setInput(prompt);
              viewState.current.setDraft(prompt);
              setEvidence(null);
              composerRef.current?.focus();
            }}
            onHighlight={(source) => {
              createHighlight.mutate({
                workspaceId,
                documentId: source.documentId,
                chunkId: source.id,
                quotedText: source.content.slice(0, 8000),
              });
            }}
            onQuiz={(source) => {
              // A passage becomes a short quiz through the same generator the
              // Practice tab uses; the runner opens via nexus:open-quiz.
              setEvidence(null);
              quizFromAnswer.mutate({
                workspaceId,
                text: source.content.slice(0, 8000),
                count: 3,
                kinds: ['mcq', 'truefalse'],
              });
            }}
            onOpenSource={(documentId, page) => {
              // The topic view owns the reading pane, so the answer only asks.
              // The dock closes first: it is a full-screen overlay, and leaving
              // it open would put its backdrop over the document it just opened.
              setEvidence(null);
              window.dispatchEvent(
                new CustomEvent('nexus:view-source', {
                  detail: { documentId, page },
                }),
              );
            }}
          />
        )}
      </div>

      {selection && (
        <div
          className="fixed z-30 flex -translate-x-1/2 -translate-y-full items-center gap-0.5 rounded-lg border border-zinc-700 bg-zinc-900 p-1 shadow-xl"
          style={{ left: selection.x, top: Math.max(8, selection.y - 10) }}
          onMouseDown={(event) => event.preventDefault()}
        >
          <button
            onClick={() => {
              setSpeakSelection(selection.text);
              clearSelection();
            }}
            className="rounded px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            Speak
          </button>
          <button
            onClick={() => {
              mineVocabulary.mutate({
                workspaceId,
                text: selection.text,
                maxTerms: 5,
                createCards: true,
              });
              clearSelection();
            }}
            disabled={mineVocabulary.isPending}
            className="rounded px-2 py-1 text-xs text-emerald-300 hover:bg-zinc-800 disabled:opacity-40"
            title="Mine vocabulary from this selection"
          >
            Mine
          </button>
          <button
            onClick={askAboutSelection}
            className="rounded px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            Ask
          </button>
          <button
            onClick={() => {
              createHighlight.mutate({
                workspaceId,
                quotedText: selection.text,
              });
              clearSelection();
            }}
            disabled={createHighlight.isPending}
            className="rounded px-2 py-1 text-xs text-amber-300 hover:bg-zinc-800 disabled:opacity-40"
          >
            Highlight
          </button>
          <button
            onClick={() => {
              generateCards.mutate({
                workspaceId,
                text: selection.text,
                count: 5,
              });
              clearSelection();
            }}
            disabled={generateCards.isPending || selection.text.length < 20}
            className="rounded px-2 py-1 text-xs text-nexus-200 hover:bg-zinc-800 disabled:opacity-40"
            title={
              selection.text.length < 20
                ? 'Select a longer passage to make cards'
                : 'Generate flashcards from this passage'
            }
          >
            Cards
          </button>
        </div>
      )}

      {speakSelection && (
        <div className="fixed bottom-24 right-6 z-30">
          <ReadAloudPlayer
            key={speakSelection}
            text={speakSelection}
            workspaceId={workspaceId}
            config={voiceConfig.data}
            defaultOpen
            onClose={() => setSpeakSelection(null)}
          />
        </div>
      )}

      {inspector && (
        <RetrievalInspector
          debug={inspector}
          onClose={() => setInspector(null)}
        />
      )}
    </div>
  );
}

/** Modal explaining how the sources for an answer were selected. */
