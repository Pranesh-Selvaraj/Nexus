import { useState } from 'react';

import type { UserDTO } from '@nexus/contracts';

import { NexusLogo } from '../../components/NexusLogo';
import { PopoverMenu, type MenuItem } from '../../components/PopoverMenu';
import {
  IconChevronUpDown,
  IconHome,
  IconLanguage,
  IconLogout,
  IconSettings,
  IconTopics,
} from '../../components/Icons';
import { availableLocales } from '../../i18n';
import { logout } from '../../lib/auth';
import { useTranslation } from '../../i18n';
import { trpc } from '../../platform/trpc';

export type PortalPage = 'home' | 'topics' | 'topic' | 'settings';

interface Props {
  appName: string;
  user: UserDTO;
  page: PortalPage;
  topicId: string | null;
  onNavigate: (page: PortalPage) => void;
  onOpenTopic: (topicId: string) => void;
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
  onLoggedOut,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const workspaces = trpc.workspace.list.useQuery(undefined);
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      onLoggedOut();
    }
  }

  const navItem = (active: boolean) =>
    `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13px] transition-colors ${
      active
        ? 'bg-white/[0.07] text-zinc-100'
        : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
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
    <aside className="flex h-full w-[248px] shrink-0 flex-col border-e border-white/[0.06] bg-[#0a0a0b]">
      {/* Brand */}
      <div className="flex items-center justify-between px-3 py-3">
        <button
          onClick={() => onNavigate('home')}
          className="flex min-w-0 items-center gap-2.5 rounded-lg py-0.5 text-zinc-100"
          aria-label="Nexus home"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] ring-1 ring-inset ring-white/[0.08]">
            <NexusLogo className="h-3 w-[22px] text-nexus-400" />
          </span>
          <span className="truncate text-[13px] font-semibold tracking-tight">
            {appName}
          </span>
        </button>
        {onClose && (
          <button
            onClick={onClose}
            className="rounded-lg border border-white/10 px-2 py-1 text-[11px] text-zinc-400 md:hidden"
          >
            {t('common.close')}
          </button>
        )}
      </div>

      {/* Destinations */}
      <nav className="space-y-0.5 px-2" aria-label={t('nav.mainNavigation')}>
        <button
          className={navItem(page === 'home')}
          onClick={() => onNavigate('home')}
        >
          <IconHome />
          {t('nav.home')}
        </button>
        <button
          className={navItem(page === 'topics')}
          onClick={() => onNavigate('topics')}
        >
          <IconTopics />
          {t('nav.topics')}
        </button>
      </nav>

      {/* Topic list */}
      <div className="mt-5 flex min-h-0 flex-1 flex-col">
        <div className="px-3">
          <span className="text-[11px] font-medium text-zinc-500">
            {t('nav.yourTopics')}
          </span>
        </div>

        <div className="mt-1.5 min-h-0 flex-1 space-y-px overflow-y-auto px-2 pb-2">
          {workspaces.isLoading && (
            <p className="px-2 py-1 text-[11px] text-zinc-600">
              {t('common.loading')}
            </p>
          )}
          {workspaces.data?.map((workspace) => {
            const active = page === 'topic' && topicId === workspace.id;
            return (
              <button
                key={workspace.id}
                onClick={() => onOpenTopic(workspace.id)}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-start text-[13px] transition-colors ${
                  active
                    ? 'bg-white/[0.07] text-zinc-100'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                }`}
              >
                <span dir="auto" className="min-w-0 flex-1 truncate">
                  {workspace.name}
                </span>
                <span className="shrink-0 text-[10px] tabular-nums text-zinc-600">
                  {workspace.documentCount}
                </span>
              </button>
            );
          })}
          {workspaces.data?.length === 0 && (
            <p className="px-2 py-1 text-[11px] leading-relaxed text-zinc-600">
              No topics yet. Create one to start learning.
            </p>
          )}
        </div>
      </div>

      {/* Account */}
      <div className="border-t border-white/[0.06] p-2">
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
              aria-label={t('nav.account')}
              className={`flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-start transition-colors ${
                open ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
              }`}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[11px] font-semibold text-zinc-300">
                {displayName[0]?.toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] text-zinc-200">
                  {displayName}
                </span>
                <span className="block truncate text-[10px] text-zinc-500">
                  {user.email}
                </span>
              </span>
              <IconChevronUpDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            </button>
          )}
        />
      </div>
    </aside>
  );
}
