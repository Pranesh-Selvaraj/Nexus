import { trpc } from '../../platform/trpc';
import { ConversationPreviewBody, HoverPreview } from './HoverPreview';

/**
 * Recent conversations across every topic (#158), listed under the topics.
 *
 * Before this, a conversation could only be reached by remembering which topic
 * it belonged to and reopening that topic's History. The rail now answers "what
 * was I just doing" directly. A plain chat is marked, because "which of these
 * will cite my documents" is the first thing you need to know when picking one.
 */
export function RecentChats({
  onOpenConversation,
  activeConversationId,
}: {
  onOpenConversation: (id: string) => void;
  activeConversationId: string | null;
}) {
  const recent = trpc.chat.recent.useQuery(undefined);

  const chats = recent.data ?? [];
  if (chats.length === 0) return null;

  return (
    <div className="mt-3 min-h-0 shrink border-t border-line px-2 pt-3">
      <div className="flex items-center justify-between px-1.5 pb-1">
        <p className="text-[11px] font-medium text-zinc-500">Chats</p>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('nexus:tags'))}
          className="rounded px-1 py-0.5 text-[10px] text-zinc-500 transition-colors hover:text-zinc-200"
          title="Rename or remove tags"
        >
          Tags
        </button>
      </div>
      <div className="max-h-52 space-y-px overflow-y-auto pb-1">
        {chats.slice(0, 12).map((chat) => (
          <HoverPreview
            key={chat.id}
            label={`Preview: ${chat.title}`}
            content={() => <ConversationPreview chatId={chat.id} chat={chat} />}
          >
            <button
              onClick={() => onOpenConversation(chat.id)}
              title={`${chat.title} · ${chat.workspaceName}`}
              className={`flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[12px] transition-colors ${
                activeConversationId === chat.id
                  ? 'bg-surface-hover text-zinc-100'
                  : 'text-zinc-400 hover:bg-surface-hover hover:text-zinc-100'
              }`}
            >
              <span dir="auto" className="min-w-0 flex-1 truncate">
                {chat.title}
              </span>
              {!chat.grounded && (
                <span
                  aria-label="Plain chat, no sources"
                  title="Plain chat: no sources"
                  className="shrink-0 rounded bg-zinc-800 px-1 py-0.5 text-[9px] uppercase tracking-wide text-zinc-500"
                >
                  plain
                </span>
              )}
              <span
                aria-hidden
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[8px] font-semibold text-zinc-500"
                title={chat.workspaceName}
              >
                {chat.workspaceName.slice(0, 1).toUpperCase()}
              </span>
            </button>
          </HoverPreview>
        ))}
      </div>
    </div>
  );
}

/** The card's data: the last answer is fetched only while the card is open. */
function ConversationPreview({
  chatId,
  chat,
}: {
  chatId: string;
  chat: { title: string; workspaceName: string; messageCount: number };
}) {
  const preview = trpc.chat.preview.useQuery({ conversationId: chatId });
  const data = preview.data;
  return (
    <ConversationPreviewBody
      content={{
        title: chat.title,
        workspaceName: chat.workspaceName,
        messageCount: chat.messageCount,
        updatedAt: data?.updatedAt ?? new Date().toISOString(),
        lastAnswer: data?.lastAnswer ?? (preview.isLoading ? null : null),
      }}
    />
  );
}
