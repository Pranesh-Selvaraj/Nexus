import { useEffect, useState } from 'react';

/**
 * Track a CSS media query in React.
 *
 * Used where a piece of UI must exist in exactly one place — the settings
 * search box lives in the rail on wide screens and in the header on narrow ones.
 * Rendering both and hiding one with a class would duplicate the input (two
 * labels for assistive tech, two matches for a test selector), so the branch is
 * decided here instead.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof matchMedia === 'function' ? matchMedia(query).matches : false,
  );

  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const list = matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);

  return matches;
}
