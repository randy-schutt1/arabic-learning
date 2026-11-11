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
      // A visually hidden input inside its label (e.g. radio cards): the label is the target.
      if (el.classList.contains('sr-only') && el.closest('label')) continue;
      if (r.width < 44 || r.height < 44) out.push(`${el.tagName.toLowerCase()} "${el.textContent?.trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
}

/** True when the page is wider than the screen (horizontal scroll). */
export async function scrollsSideways(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
}

/**
 * Layout faults inside each element matching `cardSelector`: anything sticking out past the card's
 * left or right edge (except inside a horizontal scroll area), and Arabic text overlapping other
 * text. Found on the Review screen on 2026-11-11 (a grammar table drawn field by field).
 */
export async function cardFaults(page: Page, cardSelector: string): Promise<string[]> {
  return page.evaluate((sel) => {
    const out: string[] = [];
    const hit = (a: DOMRect, b: DOMRect) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    for (const card of document.querySelectorAll<HTMLElement>(sel)) {
      const c = card.getBoundingClientRect();
      const name = card.getAttribute('data-item') ?? card.tagName;
      const leaves = [...card.querySelectorAll<HTMLElement>('*')].filter((el) => !el.children.length && el.textContent?.trim() && el.getBoundingClientRect().width > 0);
      for (const el of card.querySelectorAll<HTMLElement>('*')) {
        if (el.closest('.overflow-x-auto')) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0) continue;
        if (r.left < c.left - 1 || r.right > c.right + 1) out.push(`${name}: <${el.tagName.toLowerCase()}> "${(el.textContent ?? '').trim().slice(0, 20)}" sticks out of its card`);
      }
      const arabic = leaves.filter((el) => el.closest('[lang="ar"]'));
      const other = leaves.filter((el) => !el.closest('[lang="ar"]'));
      for (const a of arabic) for (const o of other) {
        if (o.closest('[lang="ar"]') || a.contains(o) || o.contains(a)) continue;
        if (hit(a.getBoundingClientRect(), o.getBoundingClientRect()) > 16) out.push(`${name}: "${a.textContent?.trim().slice(0, 15)}" overlaps "${o.textContent?.trim().slice(0, 15)}"`);
      }
    }
    return [...new Set(out)].slice(0, 15);
  }, cardSelector);
}
