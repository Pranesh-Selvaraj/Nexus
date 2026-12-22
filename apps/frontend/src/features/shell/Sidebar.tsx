import { useRef, useState } from 'react';

import type { UserDTO } from '@nexus/contracts';

import { NexusLogo } from '../../components/NexusLogo';
import { PopoverMenu, type MenuItem } from '../../components/PopoverMenu';
import { IconPanelLeft } from '../../components/Icons';
import {
  IconChevronUpDown,
  IconCalendar,
  IconHome,
  IconNotes,
  IconPencil,
  IconLanguage,
  IconLogout,
  IconSearch,
  IconSettings,
  IconTopics,
} from '../../components/Icons';
import { availableLocales } from '../../i18n';
import { logout } from '../../lib/auth';
import { useTranslation } from '../../i18n';
import { useSidebarCollapsed } from './useSidebarCollapsed';
import {
  SIDEBAR_WIDTH_DEFAULT,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  useSidebarWidth,
} from './useSidebarWidth';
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
  /** Open the topics gallery with the create form ready. */
  onNewTopic: () => void;
  /** Open the command palette (search pages, topics, sources and notes). */
  onOpenSearch?: () => void;
  /** Highlighted in the rail; null on any non-conversation route. */
  conversationId?: string | null;
  /** Open an app path (a notification's href), keeping the shell's routing. */
  onOpenPath?: (path: string) => void;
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
  onNewTopic,
  onOpenSearch,
  conversationId = null,
  onOpenPath,
  onLoggedOut,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const [signingOut, setSigningOut] = useState(false);
  // The drawer always shows labels; only the desktop rail collapses.
  const [collapsedState, toggleCollapsed] = useSidebarCollapsed();
  const collapsed = onClose ? false : collapsedState;
  const [storedWidth, setWidth] = useSidebarWidth();
  const [resizing, setResizing] = useState(false);
  const resizingRef = useRef(false);
  const asideRef = useRef<HTMLElement>(null);
  // The phone drawer never gets wider than the viewport allows.
  const width = onClose
    ? Math.min(storedWidth, 280)
    : collapsed
      ? 56
      : storedWidth;

  /** Notifications link to app paths; the shell owns navigation. */
  function openHref(href: string): void {
    if (onOpenPath && href.startsWith('/')) {
      onOpenPath(href);
      return;
    }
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
    `flex h-9 w-full items-center justify-center rounded-lg transition-colors ${
      active
        ? 'bg-surface-hover text-zinc-100'
        : 'text-zinc-500 hover:bg-surface-hover hover:text-zinc-100'
    }`;

  const navItem = (active: boolean) =>
    `flex h-8 w-full items-center gap-2.5 rounded-lg px-3 text-start text-sm transition-colors ${
      active
        ? 'bg-surface-hover text-zinc-100'
        : 'text-zinc-500 hover:bg-surface-hover hover:text-zinc-100'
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
    <aside
      ref={asideRef}
      aria-label="Sidebar"
      style={{ width }}
      className={`relative flex h-full min-h-0 shrink-0 flex-col bg-rail ${
        resizing ? '' : 'transition-[width] duration-150'
      }`}
    >
      {/* Top row: Nexus mark and name with notifications and the layout
          control when expanded; the mark alone opens Home when compact. */}
      {collapsed ? (
        <div className="flex shrink-0 flex-col items-center gap-0.5 px-2 py-2">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            aria-label={appName}
            title={appName}
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-surface-hover"
          >
            <NexusLogo className="h-4 w-[28px] shrink-0 text-nexus-400" />
          </button>
          {!onClose && (
            <button
              onClick={toggleCollapsed}
              aria-label={t('nav.expandSidebar')}
              aria-pressed
              title={t('nav.expandSidebar')}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-100"
            >
              <IconPanelLeft className="h-4 w-4 rotate-180" />
            </button>
          )}
        </div>
      ) : (
        <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2.5">
          <button
            onClick={() => onNavigate('home')}
            className="flex min-w-0 items-center gap-2 rounded-lg py-0.5 text-start"
            aria-label={appName}
          >
            <NexusLogo className="h-4 w-[30px] shrink-0 text-nexus-400" />
            <span className="min-w-0 truncate text-[14px] font-semibold tracking-tight text-zinc-100">
              {appName}
            </span>
          </button>
          <div className="flex shrink-0 items-center gap-0.5">
            {!onClose && <NotificationsBell onNavigate={openHref} iconOnly />}
            {onClose ? (
              <button
                onClick={onClose}
                className="rounded-lg px-2 py-1 text-[11px] text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-100 md:hidden"
              >
                {t('common.close')}
              </button>
            ) : (
              <button
                onClick={toggleCollapsed}
                aria-label={t('nav.collapseSidebar')}
                aria-pressed={false}
                title={t('nav.collapseSidebar')}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-100"
              >
                <IconPanelLeft className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Quick actions: plain rows, no boxes or shortcut badges. */}
      <div className="space-y-0.5 px-2">
        <button
          type="button"
          onClick={onNewTopic}
          aria-label={t('home.newTopic')}
          title={collapsed ? t('home.newTopic') : undefined}
          className={collapsed ? navItemCompact(false) : navItem(false)}
        >
          <IconPencil className="h-4 w-4" />
          {!collapsed && t('home.newTopic')}
        </button>
        {onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label={collapsed ? t('nav.searchEverything') : undefined}
            title={collapsed ? t('nav.searchEverything') : undefined}
            className={collapsed ? navItemCompact(false) : navItem(false)}
          >
            <IconSearch className="h-4 w-4" />
            {!collapsed && (
              <span className="min-w-0 flex-1 truncate text-start">
                {t('nav.search')}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Destinations */}
      <nav
        className="mt-1 space-y-0.5 px-2"
        aria-label={t('nav.mainNavigation')}
      >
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
        <div className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden">
          <TopicList
            page={page}
            topicId={topicId}
            onOpenTopic={onOpenTopic}
            onDeleted={onTopicDeleted}
            onNewTopic={onNewTopic}
          />
          <RecentChats
            onOpenConversation={onOpenConversation}
            activeConversationId={conversationId}
          />
        </div>
      )}

      {/* Bottom band: the account row alone when expanded (notifications live
          beside the collapse control at the top); bell + avatar on the compact
          rail. */}
      <div className="mt-auto p-2">
        <div
          className={
            collapsed
              ? 'flex flex-col items-center gap-1'
              : 'flex items-center gap-1'
          }
        >
          <PopoverMenu
            align="end"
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
                className={`flex min-w-0 items-center rounded-lg text-start transition-colors ${
                  collapsed
                    ? 'w-full justify-center p-1.5'
                    : 'flex-1 gap-2.5 px-2 py-1.5'
                } ${open ? 'bg-surface-hover' : 'hover:bg-surface-hover'}`}
              >
                <span
                  aria-hidden
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-hover text-[11px] font-semibold text-zinc-300"
                >
                  {displayName[0]?.toUpperCase()}
                </span>
                {!collapsed && (
                  <span className="min-w-0 flex-1 truncate text-[13px] text-zinc-300">
                    {displayName}
                  </span>
                )}
                {!collapsed && (
                  <IconChevronUpDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                )}
              </button>
            )}
          />
          {collapsed && (
            <NotificationsBell onNavigate={openHref} collapsed iconOnly />
          )}
        </div>
      </div>

      {/* Drag handle: the rail's width is a per-device preference. Keyboard
          users get arrow keys on the separator, double-click resets. */}
      {!collapsed && !onClose && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t('nav.resizeSidebar')}
          aria-valuenow={storedWidth}
          aria-valuemin={SIDEBAR_WIDTH_MIN}
          aria-valuemax={SIDEBAR_WIDTH_MAX}
          tabIndex={0}
          title="Drag to resize · double-click to reset"
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            resizingRef.current = true;
            setResizing(true);
          }}
          onPointerMove={(event) => {
            if (!resizingRef.current) return;
            const rect = asideRef.current?.getBoundingClientRect();
            if (!rect) return;
            const rtl = getComputedStyle(asideRef.current!).direction === 'rtl';
            setWidth(
              rtl ? rect.right - event.clientX : event.clientX - rect.left,
            );
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            resizingRef.current = false;
            setResizing(false);
          }}
          onPointerCancel={() => {
            resizingRef.current = false;
            setResizing(false);
          }}
          onDoubleClick={() => setWidth(SIDEBAR_WIDTH_DEFAULT)}
          onKeyDown={(event) => {
            const step = event.shiftKey ? 32 : 8;
            const rtl =
              asideRef.current !== null &&
              getComputedStyle(asideRef.current).direction === 'rtl';
            if (event.key === 'ArrowRight') {
              event.preventDefault();
              setWidth(storedWidth + (rtl ? -step : step));
            } else if (event.key === 'ArrowLeft') {
              event.preventDefault();
              setWidth(storedWidth + (rtl ? step : -step));
            } else if (event.key === 'Home') {
              event.preventDefault();
              setWidth(SIDEBAR_WIDTH_DEFAULT);
            }
          }}
          className={`absolute inset-y-0 end-0 z-10 w-1.5 cursor-col-resize touch-none transition-colors ${
            resizing
              ? 'bg-nexus-500/70'
              : 'bg-transparent hover:bg-nexus-500/50 focus-visible:bg-nexus-500/50'
          }`}
        />
      )}
    </aside>
  );
}
