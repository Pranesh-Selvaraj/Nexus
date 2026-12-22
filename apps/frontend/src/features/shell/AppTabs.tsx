import type { ReactNode } from 'react';

import {
  IconBook,
  IconCalendar,
  IconHome,
  IconNotes,
  IconPlus,
  IconSettings,
  IconTopics,
} from '../../components/Icons';
import { useTranslation } from '../../i18n';

export type AppTab =
  'home' | 'topics' | 'notes' | 'calendar' | 'settings' | 'topic';

function hrefFor(tab: AppTab, topicId?: string | null): string {
  switch (tab) {
    case 'home':
      return '/';
    case 'topics':
      return '/topics';
    case 'notes':
      return '/notes';
    case 'calendar':
      return '/calendar';
    case 'settings':
      return '/settings';
    case 'topic':
      return topicId ? `/topics/${topicId}` : '/topics';
  }
}

/**
 * The slim strip above every page: the open destination as a quiet pill, a
 * Home tab beside it when you are elsewhere, and one round New topic action on
 * the far right. It is deliberately 40 px tall and borderless so the page below
 * starts on the same canvas.
 */
export function AppTabs({
  active,
  topicId = null,
  topicName = null,
  onHome,
  onOpenTopic,
  onNewTopic,
}: {
  active: AppTab;
  topicId?: string | null;
  /** The current topic or conversation name, shown on the active topic pill. */
  topicName?: string | null;
  onHome: () => void;
  onOpenTopic: (topicId: string) => void;
  onNewTopic: () => void;
}) {
  const { t } = useTranslation();

  function iconFor(tab: AppTab): ReactNode {
    switch (tab) {
      case 'home':
        return <IconHome className="h-3.5 w-3.5" />;
      case 'topics':
        return <IconTopics className="h-3.5 w-3.5" />;
      case 'notes':
        return <IconNotes className="h-3.5 w-3.5" />;
      case 'calendar':
        return <IconCalendar className="h-3.5 w-3.5" />;
      case 'settings':
        return <IconSettings className="h-3.5 w-3.5" />;
      case 'topic':
        return <IconBook className="h-3.5 w-3.5" />;
    }
  }

  function labelFor(tab: AppTab): string {
    switch (tab) {
      case 'home':
        return t('nav.home');
      case 'topics':
        return t('nav.topics');
      case 'notes':
        return t('nav.notes');
      case 'calendar':
        return t('nav.calendar');
      case 'settings':
        return t('nav.settings');
      case 'topic':
        return topicName || t('nav.topics');
    }
  }

  const tabClass = (isActive: boolean) =>
    `flex h-7 min-w-0 items-center gap-1.5 rounded-lg px-2.5 text-sm transition-colors ${
      isActive
        ? 'bg-surface-hover text-zinc-200'
        : 'text-zinc-500 hover:bg-surface-hover hover:text-zinc-200'
    }`;

  return (
    <nav
      aria-label={t('nav.openPages')}
      className="flex h-10 shrink-0 items-center gap-1 px-2.5 sm:px-3"
    >
      {active !== 'home' && (
        <a
          href="/"
          aria-label={labelFor('home')}
          onClick={(event) => {
            event.preventDefault();
            onHome();
          }}
          className={tabClass(false)}
        >
          {iconFor('home')}
          <span className="hidden sm:inline">{labelFor('home')}</span>
        </a>
      )}
      <a
        href={hrefFor(active, topicId)}
        aria-current="page"
        onClick={(event) => {
          event.preventDefault();
          if (active === 'home') onHome();
          else if (active === 'topic' && topicId) onOpenTopic(topicId);
        }}
        className={`${tabClass(true)} max-w-[16rem]`}
      >
        {iconFor(active)}
        <span className="truncate">{labelFor(active)}</span>
      </a>

      <button
        type="button"
        onClick={onNewTopic}
        aria-label={t('home.newTopic')}
        title={t('home.newTopic')}
        className="ms-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-100"
      >
        <IconPlus className="h-4 w-4" />
      </button>
    </nav>
  );
}
