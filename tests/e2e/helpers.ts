import type { Page } from '@playwright/test';

/** What a phone does when the app is brought back from behind another app. */
export async function bringToFront(page: Page): Promise<void> {
  await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange'))).catch(() => undefined);
}

/** Service workers registered and Cache Storage entries: both must stay at zero (Principle 7). */
export async function keptInBrowser(page: Page): Promise<{ workers: number; caches: number }> {
  return page.evaluate(async () => ({
    workers: (await navigator.serviceWorker.getRegistrations()).length,
    caches: (await caches.keys()).length,
  }));
}

/** Interactive controls smaller than 44px in either direction. */
export async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('button, a, input:not([type="hidden"]), select, summary')) {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || style.display === 'none' || style.visibility === 'hidden') continue;
      if (r.width < 44 || r.height < 44) out.push(`${el.tagName.toLowerCase()} "${el.textContent?.trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
}

/** True when the page is wider than the screen (horizontal scroll). */
export async function scrollsSideways(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
}
