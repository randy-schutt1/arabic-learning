// Keeps an open copy of the app on the published build (Workspace Principle 7).
//
// Nothing of the app is kept in the browser: there is no service worker and
// nothing in Cache Storage, so every opening loads the published build. What
// is left is a copy that stays open. On an iPhone a Home Screen app is hardly
// ever closed, only sent to the back, and a page brought back is not loaded
// again. So each time the app comes to the front it asks the server which
// build is published (/version.json, written by scripts/build-app.mjs) and
// loads itself again, once, when that differs from the build that is running,
// as soon as nothing would be lost by it.
//
// Adapted from apps/quran-class-mastery/src/lib/keep-current.ts.

/** The build this page was loaded from (scripts/build-app.mjs). Undefined in `next dev`. */
export const RUNNING_BUILD: string | undefined = process.env.NEXT_PUBLIC_BUILD || undefined;

/** How many looks may still see the old page before the app loads itself again anyway. */
export const PAGE_LOOKS_BEFORE_LOADING_ANYWAY = 3;

/** True when the server publishes a build other than the one running. False when it cannot be reached. */
export async function newerBuildIsPublished(running: string | undefined = RUNNING_BUILD): Promise<boolean> {
  if (!running) return false;
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    if (!res.ok) return false;
    const published: unknown = ((await res.json()) as { build?: unknown }).build;
    return typeof published === 'string' && published !== running;
  } catch {
    return false;
  }
}

/**
 * Is the page the server sends now a different build from the one running?
 * For a few seconds after a deployment the host can announce the new build in
 * version.json while still serving the old page; loading again in that window
 * would bring the old build back. Every build's scripts carry new names, so the
 * page is fetched afresh and checked for the scripts this copy is running.
 * False when the server cannot be reached; true when there is nothing to compare.
 */
export async function newerPageIsServed(): Promise<boolean> {
  try {
    const running = [...document.scripts]
      .map((s) => s.getAttribute('src'))
      .filter((src): src is string => !!src && src.includes('/_next/static/'));
    if (running.length === 0) return true;
    const res = await fetch(`${window.location.pathname}${window.location.search}`, {
      cache: 'no-store',
      headers: { accept: 'text/html' },
    });
    if (!res.ok) return false;
    const page = await res.text();
    return running.some((src) => !page.includes(src));
  } catch {
    return false;
  }
}

/** What the reload decision needs to know at one moment. */
export interface ReloadState {
  /** A newer build is published. */
  stale: boolean;
  /** A lesson, test or review session is on screen (src/lib/update-hold.ts). */
  held: boolean;
  /** A dialog is open or typed text is still on screen. */
  unsaved: boolean;
  /** The server already sends the new page (newerPageIsServed). */
  served: boolean;
  /** How many looks have been made, including this one. */
  looks: number;
}

/**
 * Pure decision: load the page again now?
 * Never while a session is held or something unsaved is on screen. Otherwise
 * once the new page is served, or after enough looks that still saw the old one.
 */
export function shouldReloadNow(s: ReloadState): boolean {
  if (!s.stale || s.held || s.unsaved) return false;
  return s.served || s.looks >= PAGE_LOOKS_BEFORE_LOADING_ANYWAY;
}

const TEXT_TYPES = ['text', 'search', 'number', 'email', 'url', 'password'];
let typedInto: HTMLInputElement | HTMLTextAreaElement | null = null;
let watching = false;

/** Remembers the last field the learner typed into (React keeps a field's default in step with its value, so it can't be read off the page later). */
export function watchTyping(): void {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  document.addEventListener(
    'input',
    (event) => {
      const field = event.target;
      if (field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && TEXT_TYPES.includes(field.type))) {
        typedInto = field;
      }
    },
    true,
  );
}

/** A dialog is open, or typed text is still on screen and may not be saved yet. */
export function somethingUnsavedOnScreen(): boolean {
  if (document.querySelector('dialog[open], [aria-modal="true"]')) return true;
  return !!typedInto && typedInto.isConnected && typedInto.value !== '';
}

/** This app never registers a service worker. Remove any that a stray build or extension left, so nothing serves an old copy. */
export function removeAnyServiceWorker(): void {
  if (typeof navigator === 'undefined') return;
  void navigator.serviceWorker
    ?.getRegistrations()
    .then((found) => Promise.all(found.map((r) => r.unregister())))
    .catch(() => undefined);
}
