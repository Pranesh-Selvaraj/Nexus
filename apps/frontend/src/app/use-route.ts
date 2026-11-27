import { useCallback, useEffect, useState } from 'react';

import { parsePath, pathFor, type Route } from './routes';

/**
 * The single place the portal talks to `window.history` (ADR 0009).
 *
 * `pushState` for real navigation so Back/Forward work, `replaceState` for a
 * redirect the learner should not be able to go "back" into (an accepted
 * invitation, a spent link). A `popstate` listener keeps React in sync when the
 * browser drives the navigation.
 */
export function useRoute(): {
  route: Route;
  navigate: (next: Route, options?: { replace?: boolean }) => void;
} {
  const [route, setRoute] = useState<Route>(() =>
    parsePath(window.location.pathname),
  );

  useEffect(() => {
    const onPopState = () => setRoute(parsePath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback(
    (next: Route, options?: { replace?: boolean }) => {
      const path = pathFor(next);
      if (path !== window.location.pathname) {
        if (options?.replace) {
          window.history.replaceState({}, '', path);
        } else {
          window.history.pushState({}, '', path);
        }
      }
      setRoute(next);
      // Navigating closes the mobile drawer by scrolling the new screen into
      // view; the drawer itself is controlled by the shell.
      if (!options?.replace) window.scrollTo({ top: 0 });
    },
    [],
  );

  return { route, navigate };
}
