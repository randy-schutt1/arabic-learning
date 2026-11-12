import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import { CLOUD_URL } from './cloud';
import { scrollsSideways, smallTargets } from './helpers';
import { answer, currentStep } from './lesson-driver';

// Course 1 step 4: each person makes an account with Google and keeps their own progress in it.
// The browser runs the real sign-in redirect and code exchange against a stand-in for Supabase Auth
// and the real migration (tests/e2e/global-setup.ts). Every phone here is a fresh browser context.

test.skip(!!process.env.E2E_BASE_URL, 'Runs against the local stand-in only: the live account service is not set up yet.');

const RANDY = 'randy@example.test';
const AMINA = 'amina@example.test';

async function checks(page: Page, what: string) {
  expect(await scrollsSideways(page), `${what} scrolls sideways`).toBe(false);
  expect(await smallTargets(page), what).toEqual([]);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`), what).toEqual([]);
}

const opened: BrowserContext[] = [];
async function phone(browser: Browser, info: TestInfo): Promise<Page> {
  const ctx = await browser.newContext({ ...info.project.use });
  opened.push(ctx);
  await ctx.addInitScript((url) => {
    (window as unknown as { __alCloud: unknown }).__alCloud = { url, key: 'test-publishable-key' };
  }, CLOUD_URL);
  return ctx.newPage();
}

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByTestId('today-next')).toBeVisible();
}

/** Answers `n` steps of the lesson on Today, then leaves it. */
async function studySome(page: Page, n: number) {
  await page.goto('/');
  await page.locator('[data-today] a').last().click();
  await expect(page.locator('main[data-step-id]')).toBeVisible();
  for (let i = 0; i < n; i++) {
    const step = (await currentStep(page))!;
    const view = await page.locator('main[data-step-id]').getAttribute('data-view');
    await answer(page, step, true);
    await expect(page.locator(`main[data-view="${Number(view) + 1}"], [data-testid="recap"]`).first()).toBeVisible();
  }
  if (await page.getByRole('button', { name: 'Leave lesson' }).count()) {
    await page.getByRole('button', { name: 'Leave lesson' }).click();
    await page.getByRole('link', { name: 'Leave' }).click();
  } else await page.goto('/');
  await expect(page.getByTestId('today-next')).toBeVisible();
}

/** Signs in with Google as `email`, from Settings or from the first-open screen. */
async function signIn(page: Page, email: string, from: 'settings' | 'here' = 'settings') {
  await page.request.post(`${CLOUD_URL}/__test/google?email=${encodeURIComponent(email)}`);
  if (from === 'settings') await page.goto('/settings/');
  await page.locator('[data-action="google-sign-in"]').click();
  await expect(page).toHaveURL(/\/settings\/$/);
  await expect(page.getByTestId('account')).not.toHaveAttribute('data-state', /checking|signed-out/);
}

const account = async (page: Page, email: string) => (await page.request.get(`${CLOUD_URL}/__test/account?email=${encodeURIComponent(email)}`)).json() as Promise<{ learner: { name: string; profile_id: string } | null; events: number; docs: number; eventIds: string[] }>;
const localEvents = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('arabic-learning');
        open.onsuccess = () => {
          const count = open.result.transaction('events').objectStore('events').count();
          count.onsuccess = () => resolve(count.result);
          count.onerror = () => reject(count.error);
        };
        open.onerror = () => reject(open.error);
      }),
  );

async function synced(page: Page) {
  await expect(page.getByTestId('sync-status')).toHaveAttribute('data-pending', '0', { timeout: 15_000 });
  await expect(page.getByTestId('sync-status')).toContainText('Everything is in your account');
}

test.beforeEach(async ({ request }) => {
  await request.post(`${CLOUD_URL}/__test/reset`);
});
test.afterEach(async () => {
  // Each phone is closed, so pages from one test don't keep running into the next.
  await Promise.all(opened.splice(0).map((c) => c.close()));
});

test('two people each make an account with Google, and each account holds only their own progress', async ({ browser }, info) => {
  const randy = await phone(browser, info);
  await startAs(randy, 'Randy');
  await studySome(randy, 6);
  await randy.goto('/settings/');
  await expect(randy.getByTestId('account')).toHaveAttribute('data-state', 'signed-out');
  await checks(randy, 'settings: signed out');
  await signIn(randy, RANDY);
  await expect(randy.getByTestId('account')).toHaveAttribute('data-state', 'choose-profile');
  await expect(randy.getByTestId('account-email')).toContainText(RANDY);
  await checks(randy, 'settings: choose a profile');
  await randy.locator('[data-action="import-profile"]').click();
  await expect(randy.getByTestId('account')).toHaveAttribute('data-state', 'linked');
  await synced(randy);
  await checks(randy, 'settings: linked');

  const amina = await phone(browser, info);
  await startAs(amina, 'Amina');
  await studySome(amina, 4);
  await signIn(amina, AMINA);
  await amina.locator('[data-action="import-profile"]').click();
  await synced(amina);

  const r = await account(randy, RANDY);
  const a = await account(amina, AMINA);
  expect(r.learner?.name).toBe('Randy');
  expect(a.learner?.name).toBe('Amina');
  expect(r.events).toBe(await localEvents(randy));
  expect(a.events).toBe(await localEvents(amina));
  expect(r.eventIds.filter((id) => a.eventIds.includes(id))).toEqual([]);
  expect(r.docs).toBeGreaterThan(0); // settings and the lesson run
});

test('a new phone: signing in on first open brings the whole profile back, ready to carry on', async ({ browser }, info) => {
  const old = await phone(browser, info);
  await startAs(old, 'Randy');
  await studySome(old, 5);
  await signIn(old, RANDY);
  await old.locator('[data-action="import-profile"]').click();
  await synced(old);
  await old.goto('/');
  const resumeAt = await old.getByTestId('today-next').textContent();

  const fresh = await phone(browser, info);
  await fresh.goto('/');
  await expect(fresh.getByRole('heading', { name: 'Use your Google account' })).toBeVisible();
  await checks(fresh, 'first open with sign-in');
  await signIn(fresh, RANDY, 'here');
  await expect(fresh.getByTestId('account')).toHaveAttribute('data-state', 'bring-here');
  await expect(fresh.getByTestId('account')).toContainText('Randy');
  await fresh.locator('[data-action="bring-here"]').click();
  await expect(fresh.getByTestId('account')).toHaveAttribute('data-state', 'linked');
  await synced(fresh);
  expect(await localEvents(fresh)).toBe(await localEvents(old));
  await fresh.goto('/');
  await expect(fresh.getByTestId('today-next')).toHaveText(resumeAt!);
  // The unfinished lesson carries on here, from the same step.
  await expect(fresh.locator('[data-today="resume"]')).toBeVisible();
});

test('saves made while offline wait, are shown as waiting, and go up once when the connection returns', async ({ browser }, info) => {
  const page = await phone(browser, info);
  await startAs(page, 'Randy');
  await signIn(page, RANDY);
  await page.locator('[data-action="import-profile"]').click();
  await synced(page);
  const before = (await account(page, RANDY)).events;

  await page.request.post(`${CLOUD_URL}/__test/outage?on=1`);
  await studySome(page, 4);
  const waiting = page.getByTestId('sync-status');
  await expect(waiting).toHaveAttribute('data-offline', 'yes', { timeout: 15_000 });
  await expect(waiting).toContainText('waiting to go to your account');
  expect(Number(await waiting.getAttribute('data-pending'))).toBeGreaterThanOrEqual(4);
  await checks(page, 'today: saves waiting');
  expect((await account(page, RANDY)).events).toBe(before);

  await page.request.post(`${CLOUD_URL}/__test/outage?on=0`);
  await page.goto('/settings/');
  await page.locator('[data-action="sync-now"]').click();
  await synced(page);
  const after = await account(page, RANDY);
  expect(after.events).toBe(await localEvents(page));
  // Syncing again sends nothing twice.
  await page.locator('[data-action="sync-now"]').click();
  await synced(page);
  expect((await account(page, RANDY)).events).toBe(after.events);
});

test('an expired sign-in is renewed without asking, and the saves still go up', async ({ browser }, info) => {
  const page = await phone(browser, info);
  await startAs(page, 'Randy');
  await signIn(page, RANDY);
  await page.locator('[data-action="import-profile"]').click();
  await synced(page);
  await page.request.post(`${CLOUD_URL}/__test/expire-tokens`);
  await studySome(page, 3);
  await page.goto('/settings/');
  await page.locator('[data-action="sync-now"]').click();
  await synced(page);
  await expect(page.getByTestId('account')).toHaveAttribute('data-state', 'linked');
  expect((await account(page, RANDY)).events).toBe(await localEvents(page));
});

test('two people on one phone: switching Google accounts switches the profile, and neither profile is touched by the other', async ({ browser }, info) => {
  const theirs = await phone(browser, info);
  await startAs(theirs, 'Amina');
  await studySome(theirs, 3);
  await signIn(theirs, AMINA);
  await theirs.locator('[data-action="import-profile"]').click();
  await synced(theirs);

  const page = await phone(browser, info);
  await startAs(page, 'Randy');
  await studySome(page, 3);
  await signIn(page, RANDY);
  await page.locator('[data-action="import-profile"]').click();
  await synced(page);
  const randyEvents = (await account(page, RANDY)).events;

  await page.locator('[data-action="sign-out"]').click();
  await expect(page.getByTestId('account')).toHaveAttribute('data-state', 'signed-out');
  await signIn(page, AMINA);
  await expect(page.getByTestId('account')).toHaveAttribute('data-state', 'bring-here');
  await page.locator('[data-action="bring-here"]').click();
  await synced(page);
  await expect(page.getByTestId('profile-name')).toHaveText('Amina');
  await expect(page.getByRole('button', { name: 'Switch to Randy' })).toBeVisible();

  await page.locator('[data-action="sign-out"]').click();
  await signIn(page, RANDY);
  await expect(page.getByTestId('account')).toHaveAttribute('data-state', 'linked');
  await expect(page.getByTestId('profile-name')).toHaveText('Randy');
  expect((await account(page, RANDY)).events).toBe(randyEvents);
  expect((await account(page, AMINA)).learner?.name).toBe('Amina');
});

test('a cancelled Google sign-in says so, and nothing changes', async ({ browser }, info) => {
  const page = await phone(browser, info);
  await startAs(page, 'Randy');
  await page.request.post(`${CLOUD_URL}/__test/google?deny=1`);
  await page.goto('/settings/');
  await page.locator('[data-action="google-sign-in"]').click();
  await expect(page.getByTestId('account-problem')).toContainText('didn’t finish');
  await expect(page.getByTestId('account')).toHaveAttribute('data-state', 'signed-out');
  await expect(page).not.toHaveURL(/error/);
});
