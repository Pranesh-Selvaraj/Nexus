import { useState } from 'react';

import type { UserDTO } from '@nexus/contracts';

import { NexusLogo } from '../../components/NexusLogo';
import { NexusLockup } from '../../components/NexusLockup';
import { PopoverMenu, type MenuItem } from '../../components/PopoverMenu';
import { IconPanelLeft } from '../../components/Icons';
import {
  IconChevronUpDown,
  IconCalendar,
  IconHome,
  IconNotes,
  IconLanguage,
  IconLogout,
  IconSettings,
  IconTopics,
} from '../../components/Icons';
import { availableLocales } from '../../i18n';
import { logout } from '../../lib/auth';
import { useTranslation } from '../../i18n';
import { useSidebarCollapsed } from './useSidebarCollapsed';
import { NotificationsBell } from './NotificationsBell';
import { RecentChats } from './RecentChats';
import { TopicList } from './TopicList';

export type PortalPage =
  'home' | 'topics' | 'notes' | 'calendar' | 'topic' | 'settings';

interface Props {
  appName: string;
  user: UserDTO;
  page: PortalPage;
  topicId: string | null;
  onNavigate: (page: PortalPage) => void;
  onOpenTopic: (topicId: string) => void;
  onOpenConversation: (conversationId: string) => void;
  /** A topic was deleted from the rail; the shell leaves it if it was open. */
  onTopicDeleted: (topicId: string) => void;
  /** Highlighted in the rail; null on any non-conversation route. */
  conversationId?: string | null;
  onLoggedOut: () => void;
  onClose?: () => void;
}

/**
 * The shell's navigation column: brand, the two destinations, the topic list,
 * and the account menu pinned to the bottom.
 *
 * It is deliberately quiet — a near-black surface, hairline dividers and one
 * accent colour — because everything in the reading area is content and the
 * chrome should not compete with it. Actions that are not destinations
 * (settings, sign out) live in the account menu instead of the column, so the
 * rail stays a map of the workspace.
 */
export function Sidebar({
  appName,
  user,
  page,
  topicId,
  onNavigate,
  onOpenTopic,
  onOpenConversation,
  onTopicDeleted,
  conversationId = null,
  onLoggedOut,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const [signingOut, setSigningOut] = useState(false);
  // The drawer always shows labels; only the desktop rail collapses.
  const [collapsedState, toggleCollapsed] = useSidebarCollapsed();
  const collapsed = onClose ? false : collapsedState;

  /** Notifications link to app paths; the shell owns navigation. */
  function openHref(href: string): void {
    if (href.startsWith('/topics/')) {
      const [, , id] = href.split('/');
      if (id) {
        onOpenTopic(id);
        return;
      }
    }
    onNavigate('home');
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      onLoggedOut();
    }
  }

  /** Icon-only row used when the rail is collapsed. */
  const navItemCompact = (active: boolean) =>
    `flex w-full items-center justify-center rounded-lg py-2 transition-colors ${
      active
        ? 'bg-surface-hover text-zinc-100'
        : 'text-zinc-400 hover:bg-surface-hover hover:text-zinc-100'
    }`;

  const navItem = (active: boolean) =>
    `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13px] transition-colors ${
      active
        ? 'bg-surface-hover text-zinc-100'
        : 'text-zinc-400 hover:bg-surface-hover hover:text-zinc-100'
    }`;

  const displayName = user.name ?? user.email;
  const packs = availableLocales();

  const menuItems: MenuItem[] = [
    {
      id: 'settings',
      label: t('nav.settings'),
      icon: <IconSettings />,
      hint: 'Ctrl ,',
      onSelect: () => onNavigate('settings'),
    },
  ];
  if (packs.length > 0) {
    menuItems.push({
      id: 'language',
      label: `${t('common.language')} · ${packs.length}`,
      icon: <IconLanguage />,
      onSelect: () => onNavigate('settings'),
    });
  }
  menuItems.push({
    id: 'sign-out',
    label: signingOut ? t('common.loading') : t('nav.signOut'),
    icon: <IconLogout />,
    tone: 'danger',
    onSelect: () => void signOut(),
  });

  return (
    <aside aria-label="Sidebar">
      {/* Brand */}
      <div
        className={`flex items-center py-3 ${collapsed ? 'flex-col gap-1.5 px-2' : 'justify-between px-3'}`}
      >
        {!collapsed && (
          <button
            onClick={() => onNavigate('home')}
            className="min-w-0 truncate rounded-lg py-0.5 text-[13px] font-semibold tracking-tight text-zinc-100"
            aria-label={appName}
          >
            {appName}
          </button>
        )}
        {onClose ? (
          <button
            onClick={onClose}
            className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 md:hidden"
          >
            {t('common.close')}
          </button>
        ) : (
          <button
            onClick={toggleCollapsed}
            aria-label={
              collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')
            }
            aria-pressed={collapsed}
            title={
              collapsed ? t('nav.expandSidebar') : t('nav.collapseSidebar')
            }
            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-200"
          >
            <IconPanelLeft
              className={`h-4 w-4 transition-transform ${collapsed ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>

      {/* Destinations */}
      <nav className="space-y-0.5 px-2" aria-label={t('nav.mainNavigation')}>
        <button
          className={
            collapsed
              ? navItemCompact(page === 'home')
              : navItem(page === 'home')
          }
          onClick={() => onNavigate('home')}
          aria-label={t('nav.home')}
          title={collapsed ? t('nav.home') : undefined}
        >
          <IconHome />
          {!collapsed && t('nav.home')}
        </button>
        <button
          className={
            collapsed
              ? navItemCompact(page === 'topics')
              : navItem(page === 'topics')
          }
          onClick={() => onNavigate('topics')}
          aria-label={t('nav.topics')}
          title={collapsed ? t('nav.topics') : undefined}
        >
          <IconTopics />
          {!collapsed && t('nav.topics')}
        </button>
        <button
          className={
            collapsed
              ? navItemCompact(page === 'notes')
              : navItem(page === 'notes')
          }
          onClick={() => onNavigate('notes')}
          aria-label={t('nav.notes')}
          title={collapsed ? t('nav.notes') : undefined}
        >
          <IconNotes />
          {!collapsed && t('nav.notes')}
        </button>
        <button
          className={
            collapsed
              ? navItemCompact(page === 'calendar')
              : navItem(page === 'calendar')
          }
          onClick={() => onNavigate('calendar')}
          aria-label={t('nav.calendar')}
          title={collapsed ? t('nav.calendar') : undefined}
        >
          <IconCalendar />
          {!collapsed && t('nav.calendar')}
        </button>
      </nav>

      {/* Topics, flat: filing a topic was more work than picking it from a
          short list, so the rail now shows one order and no folders (#158). */}
      {!collapsed && (
        // min-h-0 + overflow-hidden: the topic and chat lists scroll inside this
        // box instead of pushing their rows under the footer.
        <div className="mt-5 flex min-h-0 flex-1 flex-col overflow-hidden">
          <TopicList
            page={page}
            topicId={topicId}
            onOpenTopic={onOpenTopic}
            onBrowse={() => onNavigate('topics')}
            onDeleted={onTopicDeleted}
          />
          <RecentChats
            onOpenConversation={onOpenConversation}
            activeConversationId={conversationId}
          />
        </div>
      )}

      {/* Brand signature: the transparent lockup lives at the foot of the rail
          instead of competing with navigation at the top-left. Home already
          carries the lockup as its page hero, so it is not repeated there. */}
      {page !== 'home' && (
        <div
          className={`mt-auto shrink-0 border-t border-line bg-rail px-3 py-2 ${
            collapsed ? 'flex justify-center' : ''
          }`}
        >
          <button
            onClick={() => onNavigate('home')}
            aria-label={appName}
            title={appName}
            className="rounded-lg py-1 text-zinc-500 transition-colors hover:text-zinc-300"
          >
            {collapsed ? (
              <NexusLogo className="h-3.5 w-6.5" />
            ) : (
              <NexusLockup className="h-4 w-auto" title={appName} />
            )}
          </button>
        </div>
      )}

      {/* Notifications sit above the account menu: they are about you, but
          they are not settings. */}
      <div className="border-t border-line p-2">
        <NotificationsBell onNavigate={openHref} collapsed={collapsed} />
      </div>

      {/* Account */}
      <div className="border-t border-line p-2">
        <PopoverMenu
          items={menuItems}
          header={
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-nexus-600/20 text-[11px] font-semibold text-nexus-300">
                {displayName[0]?.toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[12px] text-zinc-200">
                  {displayName}
                </p>
                <p className="truncate text-[10px] text-zinc-500">
                  {user.email}
                </p>
              </div>
            </div>
          }
          trigger={({ open, toggle, triggerRef, id }) => (
            <button
              ref={triggerRef}
              onClick={toggle}
              aria-haspopup="menu"
              aria-expanded={open}
              aria-controls={id}
              // Expanded, the visible name and email are the accessible name —
              // an aria-label that rewords them fails the label-in-name rule.
              // Collapsed, the avatar is hidden decoration, so a label is the
              // only name the button can have.
              aria-label={
                collapsed ? `${t('nav.account')}: ${displayName}` : undefined
              }
              className={`flex items-center rounded-lg text-start transition-colors ${
                collapsed
                  ? 'w-full justify-center p-1.5'
                  : 'w-full gap-2 px-1.5 py-1.5'
              } ${open ? 'bg-surface-hover' : 'hover:bg-surface-hover'}`}
            >
              <span
                aria-hidden
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-hover text-[11px] font-semibold text-zinc-300"
              >
                {displayName[0]?.toUpperCase()}
              </span>
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] text-zinc-200">
                    {displayName}
                  </span>
                  <span className="block truncate text-[10px] text-zinc-500">
                    {user.email}
                  </span>
                </span>
              )}
              {!collapsed && (
                <IconChevronUpDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              )}
            </button>
          )}
        />
      </div>
    </aside>
  );
}
