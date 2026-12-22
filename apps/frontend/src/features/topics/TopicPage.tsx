import { useEffect, useState } from 'react';

import { ChatPanel } from '../chat/ChatPanel';
import { LanguagePanel } from '../language/LanguagePanel';
import { MembersDialog } from '../sharing/MembersDialog';
import { ShareDialog } from '../sharing/ShareDialog';
import { StudyPanel } from '../study/StudyPanel';
import { SharedSourcesSection } from '../documents/SharedSourcesSection';
import { SourcePane, SourceViewer } from '../chat/SourceViewer';
import {
  readSourceMode,
  writeSourceMode,
  type SourceMode,
} from '../chat/source-pane';
import {
  MEMBERS_EVENT,
  clearMembersIntent,
  hasMembersIntent,
} from './members-intent';
import {
  clearStudyIntent,
  peekStudyIntent,
  type StudyIntent,
} from '../study/study-intent';
import { clearChatDraft, peekChatDraft } from '../chat/chat-intent';
import { TopicSearchDialog } from './TopicSearchDialog';
import { TopicActionsMenu } from '../shell/TopicActionsMenu';
import { useDocumentTitle } from '../../platform/document-title';
import { clearSource, peekSource } from './source-intent';
import { DocumentList } from '../documents/DocumentList';
import { UploadDropzone } from '../documents/UploadDropzone';
import { ResearchPanel } from '../research/ResearchPanel';
import { VoiceChatPanel } from '../voice/VoiceChatPanel';
import { useToast } from '../../components/Toast';
import { useTranslation } from '../../i18n';
import { ModeSwitch } from './ModeSwitch';
import {
  TOPIC_KIND_LABELS,
  topicKindSchema,
  type TopicCapabilities,
  type TopicKind,
} from '@nexus/contracts';
import { trpc } from '../../platform/trpc';

type Tab = 'learn' | 'practice' | 'voice' | 'language';
type StudyTab =
  | 'dashboard'
  | 'review'
  | 'decks'
  | 'quizzes'
  | 'teachback'
  | 'artifacts'
  | 'notes';

interface Props {
  workspaceId: string;
  onBack: () => void;
  onDeleted: () => void;
  onOpenSettings: () => void;
  /** The current mode comes from the URL (ADR 0009). */
  tab: Tab;
  /** Deep link into one Practice sub-view, applied on mount only. */
  studyTab?: StudyTab;
  /** `/conversations/:id` opens this conversation on mount. */
  initialConversationId?: string | null;
  onTabChange: (tab: Tab, studyTab?: StudyTab) => void;
  /** Called when a conversation should become its own URL. */
  onOpenConversation: (conversationId: string) => void;
  /** Return to Home after a tutor-plan session. */
  onOpenHome: () => void;
}

/**
 * A mode declares the capability that justifies it (issue #150). A technology
 * topic simply does not render Voice or Language, instead of rendering them and
 * explaining why the buttons do nothing.
 */
const TABS: {
  id: Tab;
  labelKey: string;
  hint: string;
  requires?: keyof TopicCapabilities;
}[] = [
  {
    id: 'learn',
    labelKey: 'topic.tabs.learn',
    hint: 'Ask questions grounded in your sources',
  },
  {
    id: 'practice',
    labelKey: 'topic.tabs.practice',
    hint: 'Quizzes, flashcards, notes and progress',
  },
  {
    id: 'voice',
    labelKey: 'topic.tabs.voice',
    // Distinct from the Voice panel's own headline: the bar describes the
    // lens, the panel describes what you do in it, and repeating the same
    // sentence twice on one screen reads as a bug.
    hint: 'Spoken practice, transcribed',
    requires: 'voiceTutor',
  },
  {
    id: 'language',
    labelKey: 'topic.tabs.language',
    hint: 'Vocabulary, dictation, pronunciation',
    requires: 'cefr',
  },
];

/**
 * One learning topic: chat with the sources, practise, use voice/language
 * activities and manage the library, in a single focused space.
 */
export function TopicPage({
  workspaceId,
  onBack,
  onDeleted,
  onOpenSettings,
  tab,
  studyTab,
  initialConversationId = null,
  onTabChange,
  onOpenConversation,
  onOpenHome,
}: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const utils = trpc.useUtils();
  const setTab = (next: Tab) => onTabChange(next);
  const [shareOpen, setShareOpen] = useState(false);
  const publicConfig = trpc.config.public.useQuery(undefined);
  const sharingEnabled = publicConfig.data?.features.sharing ?? false;
  const [membersOpen, setMembersOpen] = useState(false);
  // A quiz generated from a chat answer ("Quiz me") opens straight in the runner.
  const [quizToOpen, setQuizToOpen] = useState<string | null>(null);
  // "Study now" or a tutor-plan session from Home: the session starts as soon
  // as Practice mounts. The intent carries the plan's card/question counts.
  const [studyIntent] = useState<StudyIntent | null>(() =>
    peekStudyIntent(workspaceId),
  );
  // A question submitted from Home lands in this topic's composer, focused.
  const [chatDraft] = useState<string | null>(() => peekChatDraft(workspaceId));
  const [searchOpen, setSearchOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  useEffect(() => {
    if (studyIntent) clearStudyIntent(workspaceId);
    if (chatDraft !== null) clearChatDraft(workspaceId);
  }, [studyIntent, chatDraft, workspaceId]);
  const autoTutor = studyIntent?.mode === 'tutor' ? studyIntent.spec : null;
  useEffect(() => {
    const onOpenQuiz = (event: Event) => {
      const detail = (event as CustomEvent<{ quizId: string }>).detail;
      if (detail?.quizId) {
        setQuizToOpen(detail.quizId);
        onTabChange('practice', 'quizzes');
      }
    };
    window.addEventListener('nexus:open-quiz', onOpenQuiz);
    return () => window.removeEventListener('nexus:open-quiz', onOpenQuiz);
  }, [onTabChange]);
  // Reading a source beside the chat: the pane takes the sources column's place,
  // because three columns (history, chat, sources) leave the chat too narrow at
  // the widths people actually use. Closing it gives the column back.
  // A source hit from the global palette opens the reading pane on arrival.
  // Peeked in the initializer and cleared in an effect (StrictMode runs the
  // initializer twice), the same pattern as the study and members intents.
  const [reading, setReading] = useState<{
    documentId: string;
    page: number | null;
  } | null>(() => {
    const intent = peekSource(workspaceId);
    return intent ? { documentId: intent.documentId, page: intent.page } : null;
  });
  useEffect(() => {
    if (peekSource(workspaceId)) clearSource();
  }, [workspaceId]);
  useEffect(() => {
    const onOpenSource = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          workspaceId?: string;
          documentId?: string;
          page?: number | null;
        }>
      ).detail;
      if (detail?.workspaceId === workspaceId && detail.documentId) {
        setReading({
          documentId: detail.documentId,
          page: detail.page ?? null,
        });
      }
    };
    window.addEventListener('nexus:open-source', onOpenSource);
    return () => window.removeEventListener('nexus:open-source', onOpenSource);
  }, [workspaceId]);
  const [sourceMode, setSourceMode] = useState<SourceMode>(() =>
    readSourceMode(),
  );
  function chooseSourceMode(mode: SourceMode): void {
    setSourceMode(mode);
    writeSourceMode(mode);
  }
  useEffect(() => {
    const onView = (event: Event) => {
      const detail = (
        event as CustomEvent<{ documentId: string; page?: number | null }>
      ).detail;
      if (detail?.documentId) {
        setReading({
          documentId: detail.documentId,
          page: detail.page ?? null,
        });
        // The reading pane lives beside the chat, so a jump from Notes has to
        // bring the Learn tab back.
        onTabChange('learn');
      }
    };
    window.addEventListener('nexus:view-source', onView);
    return () => window.removeEventListener('nexus:view-source', onView);
  }, [onTabChange]);
  // A request from the rail's topic menu survives mounting: see members-intent.
  // Reading it during render (and consuming it) avoids a state write in an
  // effect; it waits for the public config so an instance without collaboration
  // never opens a dialog the server will refuse.
  const [membersIntent] = useState(() => hasMembersIntent(workspaceId));
  useEffect(() => {
    if (membersIntent) clearMembersIntent(workspaceId);
  }, [membersIntent, workspaceId]);
  const showMembers = membersOpen || (membersIntent && sharingEnabled);
  // Already mounted when the rail asks (the menu can be used from this topic).
  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ topicId: string }>).detail;
      if (detail?.topicId === workspaceId) setMembersOpen(true);
    };
    window.addEventListener(MEMBERS_EVENT, onOpen);
    return () => window.removeEventListener(MEMBERS_EVENT, onOpen);
  }, [workspaceId]);
  // Mirrors ChatPanel's grounding switch so the sources column can hide.
  const [groundedChat, setGroundedChat] = useState(true);
  const workspaces = trpc.workspace.list.useQuery(undefined);
  const workspace = workspaces.data?.find((item) => item.id === workspaceId);
  useDocumentTitle('topic', workspace?.name, 1);
  const voiceConfig = trpc.voice.config.useQuery(undefined);

  const retrievalStatus = trpc.document.retrievalStatus.useQuery(
    { workspaceId },
    {
      refetchInterval: (query) =>
        query.state.data?.documentsReindexing ? 2_000 : false,
    },
  );
  const reindexAll = trpc.document.reindexAll.useMutation({
    onSuccess: () => {
      void utils.document.retrievalStatus.invalidate({ workspaceId });
      void utils.document.listByWorkspace.invalidate({ workspaceId });
    },
    onError: (err) =>
      toast.push({ kind: 'error', message: `Re-index failed: ${err.message}` }),
  });
  const needsReindex = retrievalStatus.data?.documentsNeedingReindex ?? 0;
  const reindexing = retrievalStatus.data?.documentsReindexing ?? 0;

  const setKind = trpc.workspace.setKind.useMutation({
    onSuccess: () => {
      void utils.workspace.list.invalidate();
      toast.push({
        kind: 'success',
        message: 'Topic type updated — its features follow it',
      });
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });

  if (!workspace) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-zinc-500">Loading topic...</p>
      </div>
    );
  }

  const role = workspace.role ?? 'reader';
  const isOwner = role === 'owner';
  const canEdit = role === 'owner' || role === 'editor';

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Topic header: identity, activity and workspace actions. */}
      <header className="border-b border-zinc-800/80 bg-zinc-950/80 px-4 py-3 md:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <button
              onClick={onBack}
              className="text-[11px] text-zinc-500 hover:text-zinc-300"
            >
              ← {t('topic.allTopics')}
            </button>
            <h1
              dir="auto"
              className="mt-0.5 truncate text-xl font-bold tracking-tight"
            >
              {workspace.metadata?.icon && (
                <span className="mr-1.5" aria-hidden>
                  {workspace.metadata.icon}
                </span>
              )}
              {workspace.name}
            </h1>
            <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500">
              {workspace.description ?? t('topic.descriptionFallback')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-zinc-800 px-2.5 py-1 text-[11px] text-zinc-400">
              {t('topic.sourceCount', { count: workspace.documentCount })}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] ${
                role === 'owner'
                  ? 'bg-nexus-950/40 text-nexus-300'
                  : role === 'editor'
                    ? 'bg-emerald-950/40 text-emerald-300'
                    : 'bg-zinc-900 text-zinc-500'
              }`}
            >
              {role === 'owner'
                ? t('topic.roleOwner')
                : role === 'editor'
                  ? t('topic.roleEditor')
                  : t('topic.roleReadOnly')}
            </span>
            <label className="flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-[11px] text-zinc-400">
              <span className="sr-only">{t('topic.kindLabel')}</span>
              {isOwner ? (
                <select
                  value={workspace.kind}
                  onChange={(event) =>
                    setKind.mutate({
                      workspaceId,
                      kind: event.target.value as TopicKind,
                    })
                  }
                  aria-label={t('topic.kindLabel')}
                  className="rounded bg-transparent py-0.5 text-[11px] text-zinc-300 outline-none"
                >
                  {topicKindSchema.options.map((option) => (
                    <option key={option} value={option}>
                      {TOPIC_KIND_LABELS[option].label}
                    </option>
                  ))}
                </select>
              ) : (
                <span>{TOPIC_KIND_LABELS[workspace.kind].label}</span>
              )}
            </label>
            {retrievalStatus.data &&
              retrievalStatus.data.documentsNeedingReindex > 0 && (
                <button
                  onClick={() => reindexAll.mutate({ workspaceId })}
                  disabled={reindexAll.isPending}
                  className="rounded-full border border-amber-800/60 bg-amber-950/30 px-2.5 py-1 text-[11px] text-amber-300 hover:bg-amber-900/40 disabled:opacity-40"
                >
                  Re-index {retrievalStatus.data.documentsNeedingReindex}
                </button>
              )}
            {reindexing > 0 && (
              <span className="animate-pulse rounded-full border border-zinc-800 px-2.5 py-1 text-[11px] text-zinc-400">
                Re-indexing {reindexing}...
              </span>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="rounded-lg border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
            >
              Search
            </button>
            {/* One menu for the topic's own actions (rename, members, share
                link, export, delete) instead of four buttons in the header —
                the same menu the rail rows carry. */}
            <TopicActionsMenu
              topic={{
                id: workspaceId,
                name: workspace.name,
                documentCount: workspace.documentCount,
                role: workspace.role,
              }}
              open={actionsOpen}
              onOpenChange={setActionsOpen}
              onRenamed={() => void utils.workspace.list.invalidate()}
              onDeleted={onDeleted}
              onOpenMembers={() => setMembersOpen(true)}
              alwaysVisible
              onShareLink={
                sharingEnabled && isOwner ? () => setShareOpen(true) : undefined
              }
            />
          </div>
        </div>

        {(needsReindex > 0 || reindexing > 0) && (
          <p className="mt-2 text-[11px] text-amber-300/90">
            {needsReindex > 0
              ? `${needsReindex} document${needsReindex === 1 ? '' : 's'} used a different embedding setup; re-index to search them with the current model.`
              : `Re-indexing ${reindexing} document${reindexing === 1 ? '' : 's'}...`}
          </p>
        )}
      </header>

      {/* Learning modes as a lens bar (see ModeSwitch): the same sources, a
          different thing to do with them. */}
      <ModeSwitch
        modes={TABS.filter(
          (item) => !item.requires || workspace?.capabilities[item.requires],
        ).map((item) => ({
          id: item.id,
          label: t(item.labelKey),
          hint: item.hint,
          ...(item.requires ? { requires: item.requires } : {}),
        }))}
        active={tab}
        onSelect={(mode) => setTab(mode)}
      />

      {tab === 'learn' &&
        (workspace.metadata?.starterPrompts?.length ?? 0) > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto border-b border-zinc-800/60 bg-zinc-900/20 px-4 py-1.5">
            <span className="shrink-0 text-[10px] uppercase tracking-wider text-zinc-600">
              Try asking
            </span>
            {workspace.metadata?.starterPrompts?.map((prompt) => (
              <button
                key={prompt}
                onClick={() => {
                  void navigator.clipboard
                    .writeText(prompt)
                    .then(() =>
                      toast.push({
                        kind: 'info',
                        message: 'Question copied — paste it into the chat',
                      }),
                    )
                    .catch(() => undefined);
                }}
                title="Copy this question"
                className="shrink-0 rounded-full border border-zinc-800 px-2.5 py-1 text-[11px] text-zinc-400 transition-colors hover:border-nexus-700/60 hover:text-zinc-200"
              >
                {prompt}
              </button>
            ))}
            <span className="shrink-0 text-[10px] text-zinc-600">
              · plan is in Practice → Notes
            </span>
          </div>
        )}

      {reading && (
        <div className={sourceMode === 'docked' ? 'xl:hidden' : undefined}>
          <SourceViewer
            documentId={reading.documentId}
            initialPage={reading.page}
            onClose={() => setReading(null)}
            mode={sourceMode}
            onModeChange={chooseSourceMode}
          />
        </div>
      )}

      {searchOpen && (
        <TopicSearchDialog
          workspaceId={workspaceId}
          onClose={() => setSearchOpen(false)}
          onOpenSource={(documentId, page) => {
            setSearchOpen(false);
            setReading({ documentId, page });
            onTabChange('learn');
          }}
          onOpenConversation={(conversationId) => {
            setSearchOpen(false);
            onOpenConversation(conversationId);
          }}
        />
      )}

      {shareOpen && (
        <ShareDialog
          workspaceId={workspaceId}
          onClose={() => setShareOpen(false)}
        />
      )}
      {showMembers && (
        <MembersDialog
          workspaceId={workspaceId}
          isOwner={isOwner}
          onClose={() => setMembersOpen(false)}
        />
      )}

      {/* Learn keeps chat mounted so a stream survives tab switches. */}
      <div
        className={`min-h-0 flex-1 flex-col xl:flex-row ${
          tab === 'learn' ? 'flex' : 'hidden'
        }`}
      >
        <ChatPanel
          workspaceId={workspaceId}
          initialConversationId={initialConversationId}
          initialDraft={chatDraft}
          onOpenConversation={onOpenConversation}
          onGroundedChange={setGroundedChat}
        />
        {/* The sources column is the visual promise that answers come from
            these documents. A plain chat makes no such promise, so the column
            steps aside and the conversation uses the width (#158). */}
        {/* Reading a source takes the column over; it is the same slot, used for
            the evidence instead of the list of evidence. */}
        {reading && sourceMode === 'docked' && (
          <SourcePane
            documentId={reading.documentId}
            initialPage={reading.page}
            onClose={() => setReading(null)}
            mode={sourceMode}
            onModeChange={chooseSourceMode}
          />
        )}
        <aside
          aria-label="Topic sources"
          className={`max-h-[45vh] w-full shrink-0 flex-col overflow-y-auto border-t border-zinc-800 bg-zinc-900/30 xl:max-h-none xl:w-80 xl:border-l xl:border-t-0 ${
            groundedChat && !(reading && sourceMode === 'docked')
              ? 'flex'
              : 'hidden'
          }`}
        >
          <div className="flex items-center justify-between px-4 pb-1 pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {t('topic.sources')}
            </p>
            <button
              onClick={onOpenSettings}
              className="text-[10px] text-zinc-600 hover:text-zinc-400"
              title="Document processing settings"
            >
              Settings
            </button>
          </div>
          {canEdit ? (
            <UploadDropzone workspaceId={workspaceId} />
          ) : (
            <p className="px-4 py-3 text-[11px] leading-relaxed text-zinc-500">
              This topic is shared with you as a reader: you can browse the
              sources and ask questions, but only editors can add or remove
              them.
            </p>
          )}
          <ResearchPanel workspaceId={workspaceId} readOnly={!canEdit} />
          <DocumentList workspaceId={workspaceId} readOnly={!canEdit} />
          <SharedSourcesSection
            topicId={workspaceId}
            canEdit={canEdit}
            onChanged={() => {
              void utils.document.listByWorkspace.invalidate({
                workspaceId,
              });
            }}
          />
        </aside>
      </div>

      {tab === 'practice' && (
        <div className="min-h-0 flex-1 overflow-hidden">
          <StudyPanel
            key={quizToOpen ?? 'practice'}
            workspaceId={workspaceId}
            initialTab={studyTab}
            initialQuizId={quizToOpen}
            autoStart={studyIntent != null}
            autoTutor={autoTutor}
            onOpenHome={onOpenHome}
          />
        </div>
      )}
      {tab === 'voice' && (
        <div className="min-h-0 flex-1 overflow-hidden">
          <VoiceChatPanel
            workspaceId={workspaceId}
            config={voiceConfig.data}
            onOpenChat={() => setTab('learn')}
          />
        </div>
      )}
      {tab === 'language' && (
        <div className="min-h-0 flex-1 overflow-hidden">
          <LanguagePanel workspaceId={workspaceId} config={voiceConfig.data} />
        </div>
      )}
    </div>
  );
}
