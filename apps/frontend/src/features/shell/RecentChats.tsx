import { useState } from 'react';

import { trpc } from '../../platform/trpc';
import { ConversationActionsMenu } from '../chat/ConversationActionsMenu';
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
  // Which row's menu is open; right-click sets it too.
  const [menuFor, setMenuFor] = useState<string | null>(null);
  // Right-click opens the menu at the pointer, not beside the `…` button.
  const [menuAnchor, setMenuAnchor] = useState<{ x: number; y: number } | null>(
    null,
  );

  const chats = recent.data ?? [];

  return (
    <div className="mt-2 min-h-0 shrink px-2 pt-2">
      <div className="flex items-center justify-between px-3 pb-1">
        <p className="text-xs text-zinc-500">Chats</p>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('nexus:tags'))}
          className="rounded px-1 py-0.5 text-[10px] text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-200"
          title="Rename or remove tags"
        >
          Tags
        </button>
      </div>
      <div className="max-h-52 space-y-px overflow-y-auto pb-1">
        {chats.length === 0 && (
          <p className="px-3 py-1.5 text-[11px] leading-relaxed text-zinc-500">
            No chats yet
          </p>
        )}
        {chats.slice(0, 12).map((chat) => (
          <HoverPreview
            key={chat.id}
            label={`Preview: ${chat.title}`}
            content={() => <ConversationPreview chatId={chat.id} chat={chat} />}
          >
            <div
              className={`group flex min-w-0 items-center rounded-lg transition-colors ${
                activeConversationId === chat.id
                  ? 'bg-surface-hover'
                  : 'hover:bg-surface-hover'
              }`}
              onContextMenu={(event) => {
                event.preventDefault();
                setMenuFor(chat.id);
              }}
            >
              <button
                onClick={() => onOpenConversation(chat.id)}
                title={`${chat.title} · ${chat.workspaceName}`}
                className={`flex min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-start text-[13px] transition-colors ${
                  activeConversationId === chat.id
                    ? 'text-zinc-100'
                    : 'text-zinc-500 group-hover:text-zinc-100'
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
              </button>
              <ConversationActionsMenu
                conversation={{
                  id: chat.id,
                  title: chat.title,
                  workspaceName: chat.workspaceName,
                }}
                open={menuFor === chat.id}
                anchor={menuFor === chat.id ? menuAnchor : null}
                onOpenChange={(open) => {
                  setMenuFor(open ? chat.id : null);
                  if (!open) setMenuAnchor(null);
                }}
              />
            </div>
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
