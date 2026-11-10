'use client';

import { useEffect, useState } from 'react';
import {
  newerBuildIsPublished,
  newerPageIsServed,
  removeAnyServiceWorker,
  shouldReloadNow,
  somethingUnsavedOnScreen,
  watchTyping,
} from '@/lib/keep-current';
import { updatesHeld } from '@/lib/update-hold';

/**
 * Keeps an open copy current. When the app comes to the front and a newer build
 * is published, the page loads itself again, once, as soon as no session is held
 * and nothing unsaved is on screen. It asks only when brought to the front (and
 * when the connection returns), never while loading, so it cannot loop.
 */
export function useLatestBuild(): void {
  const [stale, setStale] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    removeAnyServiceWorker();
    watchTyping();
    const look = () => void newerBuildIsPublished().then((newer) => newer && setStale(true));
    const onVisible = () => {
      if (document.visibilityState === 'visible') look();
    };
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) look();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onShow);
    window.addEventListener('online', look);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onShow);
      window.removeEventListener('online', look);
    };
  }, []);

  useEffect(() => {
    if (!stale) return;
    let done = false;
    let looking = false;
    let looks = 0;
    const go = async () => {
      if (done || looking || updatesHeld() || somethingUnsavedOnScreen()) return;
      looking = true;
      const served = await newerPageIsServed();
      looking = false;
      looks += 1;
      // What was true before the look may have changed while it was under way.
      const reload = shouldReloadNow({ stale, held: updatesHeld(), unsaved: somethingUnsavedOnScreen(), served, looks });
      if (done || !reload) return;
      done = true;
      window.location.reload();
    };
    void go();
    const timer = window.setInterval(() => void go(), 2_000);
    return () => {
      done = true;
      window.clearInterval(timer);
    };
  }, [stale]);
}
