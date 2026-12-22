import { lazy, Suspense, useEffect, useState } from 'react';

import type { UserDTO } from '@nexus/contracts';

import { NexusLogo } from '../components/NexusLogo';
import { NexusLockup } from '../components/NexusLockup';
import { IconMenu } from '../components/Icons';
import { fetchMe } from '../lib/auth';
import {
  applyDocumentLocale,
  currentLocale,
  initLocales,
  useTranslation,
} from '../i18n';
import { onUnauthorized } from '../platform/session';
import { trpc } from '../platform/trpc';
import { Sidebar, type PortalPage } from '../features/shell/Sidebar';
import { AppTabs, type AppTab } from '../features/shell/AppTabs';
import { useSidebarCollapsed } from '../features/shell/useSidebarCollapsed';
import { setAppName, useDocumentTitle } from '../platform/document-title';
import {
  requestStudy,
  requestTutorStudy,
  type TutorSessionSpec,
} from '../features/study/study-intent';
import { requestChatDraft } from '../features/chat/chat-intent';
import { portalPageFor } from './routes';
import { GlobalPalette } from '../features/shell/GlobalPalette';
import { TagManager } from '../features/shell/TagManager';
import { ShortcutsDialog } from '../features/shell/ShortcutsDialog';
import { parsePath } from './routes';
import { useRoute } from './use-route';
import { handleShortcut } from '../platform/shortcuts';

const HomePage = lazy(() =>
  import('../features/home/HomePage').then((m) => ({ default: m.HomePage })),
);
const TopicsPage = lazy(() =>
  import('../features/topics/TopicsPage').then((m) => ({
    default: m.TopicsPage,
  })),
);
const TopicPage = lazy(() =>
  import('../features/topics/TopicPage').then((m) => ({
    default: m.TopicPage,
  })),
);
const CalendarPage = lazy(() =>
  import('../features/study/CalendarPage').then((m) => ({
    default: m.CalendarPage,
  })),
);

const NotesPage = lazy(() =>
  import('../features/notes/NotesPage').then((m) => ({
    default: m.NotesPage,
  })),
);

const SettingsPanel = lazy(() =>
  import('../features/settings/SettingsPanel').then((m) => ({
    default: m.SettingsPanel,
  })),
);
const LoginPage = lazy(() =>
  import('../features/auth/LoginPage').then((m) => ({
    default: m.LoginPage,
  })),
);
const InvitePage = lazy(() =>
  import('../features/auth/InvitePage').then((m) => ({
    default: m.InvitePage,
  })),
);
const SharedWorkspacePage = lazy(() =>
  import('../features/sharing/SharedWorkspacePage').then((m) => ({
    default: m.SharedWorkspacePage,
  })),
);

export { NexusLogo };

type GateState =
  | { status: 'checking' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; user: UserDTO };

export default function App() {
  const [gate, setGate] = useState<GateState>({ status: 'checking' });
  // Navigation lives in the URL (ADR 0009): every screen is linkable and a
  // refresh keeps the learner where they were.
  const { route, navigate } = useRoute();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [, toggleSidebar] = useSidebarCollapsed();
  const { t, i18n } = useTranslation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [topicsAutoCreate, setTopicsAutoCreate] = useState(false);

  const publicConfig = trpc.config.public.useQuery(undefined);
  const appName = publicConfig.data?.appName || 'Nexus';
  useEffect(() => {
    // Keep the runtime title identical to the static one in `index.html`; the
    // em dash and the positioning line are part of the brand kit. Views claim a
    // more specific title through document-title.ts (topic, conversation).
    setAppName(appName);
  }, [appName]);

  // Route-level title for pages that do not claim their own; topics and
  // conversations claim theirs at a higher priority.
  const routeTitle =
    route.name === 'topics'
      ? 'Topics'
      : route.name === 'notes'
        ? 'Notes'
        : route.name === 'calendar'
          ? 'Calendar'
          : route.name === 'settings'
            ? 'Settings'
            : route.name === 'share'
              ? 'Shared topic'
              : null;
  useDocumentTitle(
    'route',
    gate.status === 'authenticated' ? routeTitle : null,
    0,
  );

  // `<html lang dir>` follows the interface language (issue #105). The packs are
  // discovered once; a language without a pack is never offered or applied.
  useEffect(() => {
    void initLocales();
  }, []);

  useEffect(() => {
    applyDocumentLocale(currentLocale());
  }, [i18n.resolvedLanguage]);

  // Shortcuts come from one table (`platform/shortcuts.ts`) so the Settings
  // list and the handler cannot drift apart.
  useEffect(() => {
    if (gate.status !== 'authenticated') return;
    const onKeyDown = (event: KeyboardEvent) => {
      handleShortcut(event, {
        openSettings: () => navigate({ name: 'settings' }),
        toggleSidebar,
        openPalette: () => setPaletteOpen(true),
        // Home and the Practice panel listen: whichever is mounted starts the
        // session with the work it knows about.
        studyNow: () =>
          window.dispatchEvent(new CustomEvent('nexus:study-now')),
        openShortcuts: () => setShortcutsOpen(true),
      });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gate.status, navigate, toggleSidebar]);

  useEffect(() => onUnauthorized(() => setGate({ status: 'anonymous' })), []);

  // The rail's "Tags" button asks the shell to open the tag manager: the dialog
  // is a shell overlay, so the request travels as an event like the palette's.
  useEffect(() => {
    const open = () => setTagsOpen(true);
    window.addEventListener('nexus:tags', open);
    return () => window.removeEventListener('nexus:tags', open);
  }, []);

  // The phone drawer closes on Escape, like every other overlay.
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  useEffect(() => {
    let cancelled = false;
    void fetchMe().then((user) => {
      if (cancelled) return;
      setGate(
        user ? { status: 'authenticated', user } : { status: 'anonymous' },
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // `/conversations/:id` only carries the conversation id; the topic is
  // resolved server-side (and access-checked) so a deep link cannot open a
  // conversation from a topic the caller cannot see.
  const deepLinkedConversation = trpc.chat.byId.useQuery(
    { conversationId: route.name === 'conversation' ? route.id : '' },
    {
      enabled: gate.status === 'authenticated' && route.name === 'conversation',
    },
  );
  const conversationWorkspaceId =
    route.name === 'conversation'
      ? (deepLinkedConversation.data?.workspaceId ?? null)
      : route.name === 'topic'
        ? route.id
        : null;

  const topicsForTabs = trpc.workspace.list.useQuery(undefined, {
    enabled: gate.status === 'authenticated',
  });

  const topicView =
    route.name === 'topic'
      ? {
          workspaceId: route.id,
          tab: route.tab,
          studyTab: route.studyTab,
          conversationId: null as string | null,
        }
      : route.name === 'conversation' && conversationWorkspaceId
        ? {
            workspaceId: conversationWorkspaceId,
            tab: 'learn' as const,
            studyTab: undefined,
            conversationId: route.id,
          }
        : null;
  const activeTopicName = topicView
    ? (topicsForTabs.data?.find((topic) => topic.id === topicView.workspaceId)
        ?.name ?? null)
    : null;

  // Public capability link: the shared page renders outside the auth shell.
  if (route.name === 'share') {
    return (
      <Suspense fallback={<BootSplash />}>
        <SharedWorkspacePage token={route.token} />
      </Suspense>
    );
  }

  // Invitation links are the other public route: the recipient has no account
  // yet, so the page renders outside the auth gate and signs them in on accept.
  if (route.name === 'invite') {
    return (
      <Suspense fallback={<BootSplash />}>
        <InvitePage
          token={route.token}
          onAccepted={async () => {
            const user = await fetchMe();
            if (!user) return;
            // Replace the invite URL so Back (or a refresh) cannot replay a
            // spent token.
            navigate({ name: 'home' }, { replace: true });
            setGate({ status: 'authenticated', user });
          }}
        />
      </Suspense>
    );
  }

  if (gate.status === 'checking') return <BootSplash />;

  if (gate.status === 'anonymous') {
    return (
      <Suspense fallback={<BootSplash />}>
        <LoginPage
          onAuthed={async () => {
            const user = await fetchMe();
            setGate(
              user
                ? { status: 'authenticated', user }
                : { status: 'anonymous' },
            );
          }}
        />
      </Suspense>
    );
  }

  /** Chat state is not in the URL; this opens a conversation route directly. */
  const openConversation = (id: string) => {
    navigate({ name: 'conversation', id });
    setSidebarOpen(false);
  };

  // One New topic action for the whole shell: on the gallery it opens the
  // inline form in place; elsewhere it navigates there with the form ready.
  const startNewTopic = () => {
    setTopicsAutoCreate(true);
    if (route.name === 'topics') {
      window.dispatchEvent(new CustomEvent('nexus:new-topic'));
    } else {
      navigate({ name: 'topics' });
    }
    setSidebarOpen(false);
  };

  const appTab: AppTab =
    route.name === 'home' ||
    route.name === 'topics' ||
    route.name === 'notes' ||
    route.name === 'calendar' ||
    route.name === 'settings'
      ? route.name
      : 'topic';

  const navProps = {
    appName,
    user: gate.user,
    page: portalPageFor(route),
    topicId:
      route.name === 'topic' || route.name === 'conversation'
        ? conversationWorkspaceId
        : null,
    onNavigate: (next: PortalPage) => {
      navigate(
        next === 'home'
          ? { name: 'home' }
          : next === 'topics'
            ? { name: 'topics' }
            : next === 'notes'
              ? { name: 'notes' }
              : next === 'calendar'
                ? { name: 'calendar' }
                : next === 'settings'
                  ? { name: 'settings' }
                  : route.name === 'topic'
                    ? route
                    : { name: 'topics' },
      );
      setSidebarOpen(false);
    },
    onOpenTopic: (id: string) => {
      navigate({ name: 'topic', id, tab: 'learn' });
      setSidebarOpen(false);
    },
    onOpenConversation: openConversation,
    onOpenPath: (path: string) => {
      // Notification links carry sub-routes (a comment lands on Practice →
      // Notes); parsing keeps the tab instead of flattening every link to Learn.
      const next = parsePath(path);
      if (next) navigate(next);
      setSidebarOpen(false);
    },
    onNewTopic: startNewTopic,
    onOpenSearch: () => {
      setPaletteOpen(true);
      setSidebarOpen(false);
    },
    onTopicDeleted: (deletedId: string) => {
      // Leave the deleted topic: staying on its URL would show a 404 for a
      // topic the person just removed on purpose.
      if (
        (route.name === 'topic' && route.id === deletedId) ||
        (route.name === 'conversation' && conversationWorkspaceId === deletedId)
      ) {
        navigate({ name: 'topics' });
      }
    },
    conversationId: route.name === 'conversation' ? route.id : null,
    onLoggedOut: () => setGate({ status: 'anonymous' }),
  };

  return (
    <div className="flex h-full overflow-hidden bg-zinc-950 text-zinc-100">
      {/* First in DOM order so one Tab reaches it, before the sidebar. */}
      <a href="#main-content" className="skip-to-content">
        Skip to content
      </a>
      {/* Settings is its own two-pane page (settings rail + content), so the
          app navigation steps aside while it is open. */}
      {route.name !== 'settings' && (
        <div className="hidden h-full md:flex">
          <Sidebar {...navProps} />
        </div>
      )}

      {sidebarOpen && route.name !== 'settings' && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setSidebarOpen(false)}
            aria-hidden
          />
          <div className="relative flex h-full">
            <Sidebar {...navProps} onClose={() => setSidebarOpen(false)} />
          </div>
        </div>
      )}

      <GlobalPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={(path) => {
          const next = parsePath(path);
          if (next) navigate(next);
        }}
        onAction={(action) => {
          if (action === 'tags') {
            setTagsOpen(true);
            return;
          }
          if (action === 'connections') {
            // Settings opens on Models & providers, where Connections lives.
            navigate({ name: 'settings' });
            return;
          }
          if (action === 'new-topic') {
            setTopicsAutoCreate(true);
            navigate({ name: 'topics' });
            return;
          }
          if (action === 'study-now') {
            window.dispatchEvent(new CustomEvent('nexus:study-now'));
            return;
          }
          if (action === 'shortcuts') {
            setShortcutsOpen(true);
            return;
          }
          // The topic view owns the composer; it listens for this event.
          window.dispatchEvent(new CustomEvent('nexus:focus-composer'));
        }}
      />

      {tagsOpen && <TagManager onClose={() => setTagsOpen(false)} />}
      {shortcutsOpen && (
        <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />
      )}

      <a href="#main-content" className="skip-to-content">
        Skip to content
      </a>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex min-w-0 flex-1 flex-col outline-none"
      >
        {route.name !== 'settings' && (
          <>
            <div className="flex h-10 shrink-0 items-center gap-2 px-3 md:hidden">
              <button
                onClick={() => setSidebarOpen(true)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-surface-hover hover:text-zinc-100"
                aria-label={t('nav.openMenu')}
              >
                <IconMenu className="h-4 w-4" />
              </button>
              <span className="flex items-center gap-2 text-[13px] font-semibold text-zinc-100">
                {appName}
              </span>
            </div>

            <AppTabs
              active={appTab}
              topicId={topicView?.workspaceId ?? null}
              topicName={activeTopicName}
              onHome={() => navigate({ name: 'home' })}
              onOpenTopic={(id) =>
                navigate({ name: 'topic', id, tab: 'learn' })
              }
              onNewTopic={startNewTopic}
            />
          </>
        )}

        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center text-zinc-500">
              <span className="animate-pulse text-sm">
                {t('common.loading')}
              </span>
            </div>
          }
        >
          {route.name === 'home' && (
            <HomePage
              user={gate.user}
              onAskQuestion={(id, question) => {
                requestChatDraft(id, question);
                navigate({ name: 'topic', id, tab: 'learn' });
              }}
              onOpenTopic={(id) =>
                navigate({ name: 'topic', id, tab: 'learn' })
              }
              onStudyTopic={(id) => {
                requestStudy(id);
                navigate({
                  name: 'topic',
                  id,
                  tab: 'practice',
                  studyTab: 'dashboard',
                });
              }}
              onOpenPracticeTopic={(id) =>
                navigate({
                  name: 'topic',
                  id,
                  tab: 'practice',
                  studyTab: 'dashboard',
                })
              }
              onStartTutorSession={(id, spec: TutorSessionSpec) => {
                requestTutorStudy(id, spec);
                navigate({
                  name: 'topic',
                  id,
                  tab: 'practice',
                  studyTab: 'dashboard',
                });
              }}
              onOpenTopics={() => {
                setTopicsAutoCreate(false);
                navigate({ name: 'topics' });
              }}
              onOpenConversation={openConversation}
              onCreateTopic={startNewTopic}
              onOpenCalendar={() => navigate({ name: 'calendar' })}
            />
          )}
          {route.name === 'topics' && (
            <TopicsPage
              autoCreate={topicsAutoCreate}
              onOpenTopic={(id) =>
                navigate({ name: 'topic', id, tab: 'learn' })
              }
            />
          )}
          {topicView && (
            <TopicPage
              // Keyed by topic only: a conversation link and a mode switch both
              // reuse the same mounted page, so the chat (and an in-flight
              // answer) survive the URL changing under it.
              key={topicView.workspaceId}
              workspaceId={topicView.workspaceId}
              tab={topicView.tab}
              studyTab={topicView.studyTab}
              initialConversationId={topicView.conversationId}
              onTabChange={(tab, studyTab) =>
                navigate({
                  name: 'topic',
                  id: topicView.workspaceId,
                  tab,
                  studyTab,
                })
              }
              onOpenConversation={openConversation}
              onOpenHome={() => navigate({ name: 'home' })}
              onBack={() => navigate({ name: 'topics' })}
              onDeleted={() => navigate({ name: 'topics' })}
              onOpenSettings={() => navigate({ name: 'settings' })}
            />
          )}
          {route.name === 'conversation' &&
            !conversationWorkspaceId &&
            (deepLinkedConversation.isLoading ? (
              <BootSplash />
            ) : (
              <MissingRoute
                title={t('notFound.conversationTitle')}
                detail={t('notFound.conversationDetail')}
                onBackHome={() => navigate({ name: 'home' })}
              />
            ))}
          {route.name === 'notes' && <NotesPage />}
          {route.name === 'calendar' && (
            <CalendarPage
              onOpenReview={(id) =>
                navigate({
                  name: 'topic',
                  id,
                  tab: 'practice',
                  studyTab: 'review',
                })
              }
            />
          )}
          {route.name === 'settings' && (
            <SettingsPanel onBack={() => navigate({ name: 'home' })} />
          )}
          {route.name === 'notFound' && (
            <MissingRoute
              title={t('notFound.title')}
              detail={t('notFound.detail', { path: route.path })}
              onBackHome={() => navigate({ name: 'home' })}
            />
          )}
        </Suspense>
      </main>
    </div>
  );
}

function MissingRoute({
  title,
  detail,
  onBackHome,
}: {
  title: string;
  detail: string;
  onBackHome: () => void;
}) {
  const { t } = useTranslation();
  const backLabel = t('notFound.backHome');
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-lg font-semibold text-zinc-200">{title}</h1>
      <p className="max-w-sm text-sm text-zinc-500">{detail}</p>
      <button
        onClick={onBackHome}
        className="rounded-lg bg-nexus-600 px-3 py-2 text-xs font-semibold text-white hover:bg-nexus-500"
      >
        {backLabel}
      </button>
    </div>
  );
}

/**
 * What the portal shows while the first lazy chunk loads. The lockup rather than
 * a spinner: it is the first frame someone sees, and a brand mark that resolves
 * into the app reads as "starting" where a grey "Loading..." reads as "something
 * is wrong".
 */
function BootSplash() {
  return (
    <div className="flex h-full items-center justify-center bg-rail">
      <NexusLockup
        title="Nexus"
        className="h-10 w-auto animate-pulse text-zinc-100"
      />
    </div>
  );
}
