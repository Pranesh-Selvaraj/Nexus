import { useState } from 'react';

import { trpc } from '../../platform/trpc';
import { IconPlus } from '../../components/Icons';
import { useTranslation } from '../../i18n';
import { HoverPreview, previewTime } from './HoverPreview';
import { TopicActionsMenu } from './TopicActionsMenu';
import { requestMembers } from '../topics/members-intent';

/**
 * The topic list in the rail.
 *
 * This used to be a folder tree (#137). Folders asked the learner to file a
 * topic before they could find it, and a workspace with a handful of topics is
 * faster to scan than to organise — so the rail is one flat list, ordered by
 * what changed most recently. The count on the right is the number of sources,
 * which is what "how much is in here" actually means.
 */
export function TopicList({
  page,
  topicId,
  onOpenTopic,
  onDeleted,
  onNewTopic,
}: {
  page: 'home' | 'topics' | 'notes' | 'calendar' | 'topic' | 'settings';
  topicId: string | null;
  onOpenTopic: (id: string) => void;
  /** The open topic was deleted, so the page has to leave it. */
  onDeleted: (id: string) => void;
  onNewTopic: () => void;
}) {
  const { t } = useTranslation();
  const workspaces = trpc.workspace.list.useQuery(undefined);
  // Which row's menu is open. Right-click sets it too, which is why the menu is
  // controlled from here instead of owning its own open state.
  const [menuFor, setMenuFor] = useState<string | null>(null);
  // Right-click opens the menu at the pointer, not beside the `…` button.
  const [menuAnchor, setMenuAnchor] = useState<{ x: number; y: number } | null>(
    null,
  );

  if (workspaces.isLoading) {
    return <p className="px-3 py-1 text-xs text-zinc-500">Loading…</p>;
  }

  const topics = workspaces.data ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-3 pb-1">
        <span className="text-xs text-zinc-500">{t('nav.topics')}</span>
        <button
          type="button"
          onClick={onNewTopic}
          aria-label={t('home.newTopic')}
          title={t('home.newTopic')}
          className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-100"
        >
          <IconPlus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-px overflow-y-auto px-2 pb-2">
        {topics.map((topic) => {
          const active = page === 'topic' && topicId === topic.id;
          return (
            <HoverPreview
              key={topic.id}
              label={`Preview: ${topic.name}`}
              content={() => (
                <div>
                  <p className="truncate text-[12px] font-medium text-zinc-100">
                    {topic.name}
                  </p>
                  <p className="mt-0.5 text-[10px] capitalize text-zinc-500">
                    {topic.kind ?? 'general'} · {topic.role ?? 'owner'}
                  </p>
                  <p className="mt-2 text-[11px] text-zinc-400">
                    {topic.documentCount === 0
                      ? 'No sources yet — answers and practice have nothing to read.'
                      : `${topic.documentCount} source${topic.documentCount === 1 ? '' : 's'} ready to ground answers.`}
                  </p>
                  {topic.createdAt && (
                    <p className="mt-1 text-[10px] text-zinc-600">
                      Created {previewTime(topic.createdAt)}
                    </p>
                  )}
                </div>
              )}
            >
              <div
                className={`group flex min-w-0 items-center rounded-lg transition-colors ${
                  active
                    ? 'bg-surface-hover'
                    : 'hover:bg-surface-hover focus-within:bg-surface-hover'
                }`}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setMenuAnchor({ x: event.clientX, y: event.clientY });
                  setMenuFor(topic.id);
                }}
              >
                <button
                  onClick={() => onOpenTopic(topic.id)}
                  className={`flex min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-start text-[13px] transition-colors ${
                    active
                      ? 'text-zinc-100'
                      : 'text-zinc-500 group-hover:text-zinc-100 group-focus-within:text-zinc-100'
                  }`}
                >
                  <span dir="auto" className="min-w-0 flex-1 truncate">
                    {topic.name}
                  </span>
                  {topic.documentCount > 0 && (
                    <span className="shrink-0 text-[10px] tabular-nums text-zinc-600">
                      {topic.documentCount}
                    </span>
                  )}
                </button>
                <TopicActionsMenu
                  topic={topic}
                  open={menuFor === topic.id}
                  anchor={menuFor === topic.id ? menuAnchor : null}
                  onOpenChange={(open) => {
                    setMenuFor(open ? topic.id : null);
                    if (!open) setMenuAnchor(null);
                  }}
                  onRenamed={() => undefined}
                  onDeleted={() => onDeleted(topic.id)}
                  onOpenMembers={() => {
                    requestMembers(topic.id);
                    onOpenTopic(topic.id);
                  }}
                />
              </div>
            </HoverPreview>
          );
        })}

        {topics.length === 0 && (
          <p className="px-2 py-1 text-[11px] leading-relaxed text-zinc-600">
            No topics yet. Create one to start learning.
          </p>
        )}
      </div>
    </div>
  );
}
