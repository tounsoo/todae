'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

export function landsOnUnroutedPage(state: unknown, url: string, shownPath: string) {
  return state === null && new URL(url).pathname !== shownPath;
}

const reloadPage = () => window.location.reload();

export function HashHistoryGuard({ reload = reloadPage }: { reload?: () => void }) {
  // Null outside the app router, such as in a component test.
  const path = usePathname() ?? '/';
  const shown = useRef(path);
  useEffect(() => {
    shown.current = path;
  }, [path]);
  useEffect(() => {
    // history.state, not the event's: a repeated click on the same hash link fires popstate with no state
    // while its entry keeps Next's.
    const onPopState = () => {
      if (landsOnUnroutedPage(window.history.state, window.location.href, shown.current)) reload();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [reload]);
  return null;
}
