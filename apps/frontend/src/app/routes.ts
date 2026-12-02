/**
 * URL model for the learning portal (issue #106, ADR 0009).
 *
 * Navigation used to be React state, so every refresh dropped the learner back
 * on Home and nothing was linkable. These pure functions convert between a
 * pathname and a typed route; `useRoute` (below) is the only thing that talks
 * to `window.history`, which keeps the parsing testable without a browser.
 *
 * Public routes (`/share/…`, `/invite/…`) are parsed here too so the shell can
 * render them outside the auth gate from a single source of truth.
 */
export type TopicTab = 'learn' | 'practice' | 'voice' | 'language';

export type StudyTab =
  'dashboard' | 'review' | 'decks' | 'quizzes' | 'artifacts' | 'notes';

export type Route =
  | { name: 'home' }
  | { name: 'topics' }
  | {
      name: 'topic';
      id: string;
      tab: TopicTab;
      /** Only meaningful when `tab` is `practice`. */
      studyTab?: StudyTab;
    }
  | { name: 'conversation'; id: string }
  | { name: 'notes' }
  | { name: 'calendar' }
  | { name: 'collections' }
  | { name: 'playground' }
  | { name: 'settings' }
  | { name: 'share'; token: string }
  | { name: 'invite'; token: string }
  | { name: 'notFound'; path: string };

const TOPIC_TABS: readonly TopicTab[] = [
  'learn',
  'practice',
  'voice',
  'language',
];

const STUDY_TABS: readonly StudyTab[] = [
  'dashboard',
  'review',
  'decks',
  'quizzes',
  'artifacts',
  'notes',
];

const isTopicTab = (value: string): value is TopicTab =>
  (TOPIC_TABS as readonly string[]).includes(value);

const isStudyTab = (value: string): value is StudyTab =>
  (STUDY_TABS as readonly string[]).includes(value);

/** Split a pathname into decoded segments, ignoring empty ones. */
function segments(pathname: string): string[] {
  return pathname.split('/').filter(Boolean);
}

export function parsePath(pathname: string): Route {
  const parts = segments(pathname.replace(/\/+$/, '') || '/');
  if (parts.length === 0) return { name: 'home' };

  const [root = '', ...rest] = parts;

  if (root === 'topics') {
    if (rest.length === 0) return { name: 'topics' };
    const [id = '', tabRaw = '', studyRaw = ''] = rest;
    if (!id) return { name: 'topics' };
    const tab: TopicTab = isTopicTab(tabRaw) ? tabRaw : 'learn';
    // A trailing unknown segment is a stale link, not a crash: fall back to
    // the topic's Learn view rather than a 404 page.
    const studyTab =
      tab === 'practice' && isStudyTab(studyRaw) ? studyRaw : undefined;
    return { name: 'topic', id, tab, ...(studyTab ? { studyTab } : {}) };
  }

  if (root === 'conversations' && rest.length === 1) {
    return { name: 'conversation', id: rest[0] ?? '' };
  }

  if (root === 'notes' && rest.length === 0) return { name: 'notes' };

  if (root === 'calendar' && rest.length === 0) return { name: 'calendar' };

  if (root === 'collections' && rest.length === 0) {
    return { name: 'collections' };
  }

  if (root === 'playground' && rest.length === 0) return { name: 'playground' };

  if (root === 'settings' && rest.length === 0) return { name: 'settings' };

  if (root === 'share' && rest.length === 1) {
    return { name: 'share', token: decodeURIComponent(rest[0] ?? '') };
  }

  if (root === 'invite' && rest.length === 1) {
    return { name: 'invite', token: decodeURIComponent(rest[0] ?? '') };
  }

  return { name: 'notFound', path: pathname };
}

export function pathFor(route: Route): string {
  switch (route.name) {
    case 'home':
      return '/';
    case 'topics':
      return '/topics';
    case 'topic':
      return route.tab === 'practice' && route.studyTab
        ? `/topics/${route.id}/practice/${route.studyTab}`
        : route.tab === 'learn'
          ? `/topics/${route.id}`
          : `/topics/${route.id}/${route.tab}`;
    case 'conversation':
      return `/conversations/${route.id}`;
    case 'notes':
      return '/notes';
    case 'calendar':
      return '/calendar';
    case 'collections':
      return '/collections';
    case 'playground':
      return '/playground';
    case 'settings':
      return '/settings';
    case 'share':
      return `/share/${encodeURIComponent(route.token)}`;
    case 'invite':
      return `/invite/${encodeURIComponent(route.token)}`;
    case 'notFound':
      return route.path;
  }
}

/** Sidebar highlight for a route (public routes have no sidebar). */
export function portalPageFor(
  route: Route,
):
  | 'home'
  | 'topics'
  | 'notes'
  | 'calendar'
  | 'collections'
  | 'playground'
  | 'topic'
  | 'settings' {
  switch (route.name) {
    case 'topics':
      return 'topics';
    case 'topic':
    case 'conversation':
      return 'topic';
    case 'notes':
      return 'notes';
    case 'calendar':
      return 'calendar';
    case 'collections':
      return 'collections';
    case 'playground':
      return 'playground';
    case 'settings':
      return 'settings';
    default:
      return 'home';
  }
}
