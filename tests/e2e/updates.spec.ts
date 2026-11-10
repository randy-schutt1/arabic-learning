import { expect, test } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bringToFront, keptInBrowser } from './helpers';

// Workspace Principle 7: nothing of the app is kept in the browser, and a copy
// that stays open moves to a newer build by itself: once, never during a
// session or unsaved input, never as a blank page.
//
// Locally only version.json changes, not the page, so the app reloads after
// PAGE_LOOKS_BEFORE_LOADING_ANYWAY looks two seconds apart. Waits that must
// show "it did not reload" are therefore longer than that whole window.
const LONGER_THAN_THE_LOOKS = 9_000;

test('nothing of the app is kept in the browser', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await page.waitForTimeout(1_000);
  expect(await keptInBrowser(page)).toEqual({ workers: 0, caches: 0 });
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  expect(await keptInBrowser(page)).toEqual({ workers: 0, caches: 0 });
});

test('a newer build reaches an open copy when it comes to the front: once, never during a session or typed input', async ({ page }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'Publishes a build by rewriting the served version.json, which only works locally.');
  const file = join(process.cwd(), 'out', 'version.json');
  const original = readFileSync(file, 'utf8');
  const publish = (build: string) => writeFileSync(file, `${JSON.stringify({ build })}\n`);

  try {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    let loads = 0;
    page.on('load', () => (loads += 1));
    let blank = false;
    page.on('framenavigated', () => void page.evaluate(() => document.body?.innerText.trim() === '').then((b) => (blank ||= b)).catch(() => undefined));

    // Nothing new is published: coming to the front changes nothing.
    await bringToFront(page);
    await page.waitForTimeout(1_500);
    expect(loads).toBe(0);

    // A session is on screen (the lesson player marks itself this way from M5) and a new build is published.
    await page.evaluate(() => {
      const session = document.createElement('div');
      session.id = 'session';
      session.setAttribute('data-hold-updates', '');
      session.textContent = 'Lesson in progress';
      document.querySelector('main')?.append(session);
    });
    publish('a-newer-build');
    await bringToFront(page);
    await page.waitForTimeout(LONGER_THAN_THE_LOOKS);
    expect(loads).toBe(0);
    await expect(page.getByText('Lesson in progress')).toBeVisible();

    // The session ends: the page loads itself again, once.
    await page.evaluate(() => document.getElementById('session')?.remove());
    await expect.poll(() => loads, { timeout: 15_000 }).toBe(1);
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.waitForTimeout(3_000);
    expect(loads).toBe(1);

    // Another build is published while typed text is on screen: it waits for that too.
    await page.evaluate(() => {
      const field = document.createElement('input');
      field.type = 'text';
      field.setAttribute('aria-label', 'Draft answer');
      document.querySelector('main')?.append(field);
    });
    await page.getByLabel('Draft answer').fill('كتاب');
    publish('another-build');
    await bringToFront(page);
    await page.waitForTimeout(LONGER_THAN_THE_LOOKS);
    expect(loads).toBe(1);
    await expect(page.getByLabel('Draft answer')).toHaveValue('كتاب');

    // The text is cleared: the page loads itself again, once.
    await page.getByLabel('Draft answer').fill('');
    await expect.poll(() => loads, { timeout: 15_000 }).toBe(2);
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.waitForTimeout(3_000);
    expect(loads).toBe(2);
    expect(blank).toBe(false);
  } finally {
    writeFileSync(file, original);
  }
});
