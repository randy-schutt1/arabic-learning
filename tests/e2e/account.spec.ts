import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import { CLOUD_URL } from './cloud';
import { scrollsSideways, smallTargets } from './helpers';
import { answer, currentStep } from './lesson-driver';

// Course 1 step 4: each person signs in with Google before anything else shows, and keeps their own
// progress in their account. The browser runs the real sign-in redirect and code exchange against a
// stand-in for Supabase Auth and the real migration (tests/e2e/global-setup.ts). Every phone here is
// a fresh browser context, opened without the switch that keeps the other tests clear of sign-in.

test.skip(!!process.env.E2E_BASE_URL, 'Runs against the local stand-in only: real Google sign-in can’t be automated.');

const RANDY = 'randy@example.test';
const AMINA = 'amina@example.test';
const WITHOUT_ACCOUNTS = 'arabic-learning:test-without-accounts';

async function checks(page: Page, what: string) {
  expect(await scrollsSideways(page), `${what} scrolls sideways`).toBe(false);
  expect(await smallTargets(page), what).toEqual([]);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`), what).toEqual([]);
}

const opened: BrowserContext[] = [];
async function phone(browser: Browser, info: TestInfo): Promise<Page> {
  const ctx = await browser.newContext({ ...info.project.use, storageState: undefined });
  opened.push(ctx);
  await ctx.addInitScript((url) => {
    (window as unknown as { __alCloud: unknown }).__alCloud = { url, key: 'test-publishable-key' };
  }, CLOUD_URL);
  return ctx.newPage();
}

const gate = (page: Page) => page.getByTestId('account');

/** A phone used before accounts existed: a profile made and studied with sign-in off, then the sign-in screen appears. */
async function usedBeforeAccounts(page: Page, name: string, steps: number) {
  await page.goto('/');
  await page.evaluate((k) => localStorage.setItem(k, '1'), WITHOUT_ACCOUNTS);
  await page.reload();
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByTestId('today-next')).toBeVisible();
  await studySome(page, steps);
  await page.evaluate((k) => localStorage.removeItem(k), WITHOUT_ACCOUNTS);
  await page.goto('/');
  await expect(gate(page)).toHaveAttribute('data-state', 'signed-out');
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

/** Signs in with Google as `email` from the sign-in screen, and waits for what comes next. */
async function signIn(page: Page, email: string) {
  await page.request.post(`${CLOUD_URL}/__test/google?email=${encodeURIComponent(email)}`);
  if (!(await page.locator('[data-action="google-sign-in"]').count())) await page.goto('/');
  await page.locator('[data-action="google-sign-in"]').click();
  await expect(page.locator('[data-testid="account"][data-state="choose-profile"], [data-testid="account"][data-state="bring-here"], [data-testid="today-next"]').first()).toBeVisible();
}

/** A new phone and a new account: sign in, start a profile, land on Today. */
async function newAccount(page: Page, email: string, name: string) {
  await page.goto('/');
  await signIn(page, email);
  await expect(page.getByRole('heading', { level: 1, name: 'Start your profile' })).toBeVisible();
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('today-next')).toBeVisible();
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
  if (!new URL(page.url()).pathname.startsWith('/settings')) await page.goto('/settings/');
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

test('nothing shows before signing in: every address opens the sign-in screen, and only that', async ({ browser }, info) => {
  const page = await phone(browser, info);
  for (const path of ['/', '/path/', '/progress/', '/settings/']) {
    await page.goto(path);
    await expect(gate(page)).toHaveAttribute('data-state', 'signed-out');
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in to Arabic Learning' })).toBeVisible();
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByLabel('Your name')).toHaveCount(0);
  }
  await checks(page, 'sign-in screen');
});

test('two people each make an account with Google, and each account holds only their own progress', async ({ browser }, info) => {
  // Randy used the app before accounts: his profile on this phone goes into his new account.
  const randy = await phone(browser, info);
  await usedBeforeAccounts(randy, 'Randy', 6);
  await signIn(randy, RANDY);
  await expect(gate(randy)).toHaveAttribute('data-state', 'choose-profile');
  await expect(randy.getByTestId('account-email')).toContainText(RANDY);
  await expect(randy.getByRole('radio', { name: 'Randy' })).toBeChecked();
  await checks(randy, 'sign-in: choose a profile');
  await randy.locator('[data-action="import-profile"]').click();
  await expect(randy).toHaveURL(/\/$/);
  await expect(randy.getByTestId('today-next')).toBeVisible();
  await synced(randy);
  await expect(randy.getByTestId('account')).toHaveAttribute('data-state', 'linked');
  await checks(randy, 'settings: linked');

  // Amina starts on a new phone: she signs in and starts her profile there.
  const amina = await phone(browser, info);
  await newAccount(amina, AMINA, 'Amina');
  await checks(amina, 'today after starting');
  await studySome(amina, 4);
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

test('a backup restored on the sign-in screen goes into the account', async ({ browser }, info) => {
  const old = await phone(browser, info);
  await usedBeforeAccounts(old, 'Randy', 4);
  await old.evaluate((k) => localStorage.setItem(k, '1'), WITHOUT_ACCOUNTS);
  await old.goto('/settings/');
  const download = old.waitForEvent('download');
  await old.locator('[data-action="export"]').click();
  const file = info.outputPath('backup.json');
  await (await download).saveAs(file);

  const page = await phone(browser, info);
  await page.goto('/');
  await signIn(page, RANDY);
  await expect(page.getByRole('heading', { level: 1, name: 'Start your profile' })).toBeVisible();
  await page.getByText('Have a backup file? Restore it first').click();
  await page.getByTestId('backup-file').setInputFiles(file);
  await expect(page.getByTestId('restore-confirm')).toContainText('Randy');
  await page.locator('[data-action="restore"]').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Which profile is yours?' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Randy' })).toBeChecked();
  await page.locator('[data-action="import-profile"]').click();
  await expect(page.getByTestId('today-next')).toBeVisible();
  await synced(page);
  const held = await account(page, RANDY);
  expect(held.events).toBe(await localEvents(page));
  expect(held.events).toBe(await localEvents(old));
});

test('a new phone: signing in brings the whole profile back, ready to carry on', async ({ browser }, info) => {
  const old = await phone(browser, info);
  await newAccount(old, RANDY, 'Randy');
  await studySome(old, 5);
  await synced(old);
  await old.goto('/');
  const resumeAt = await old.getByTestId('today-next').textContent();

  const fresh = await phone(browser, info);
  await fresh.goto('/');
  await signIn(fresh, RANDY);
  await expect(gate(fresh)).toHaveAttribute('data-state', 'bring-here');
  await expect(gate(fresh)).toContainText('Randy');
  await checks(fresh, 'sign-in: bring it here');
  await fresh.locator('[data-action="bring-here"]').click();
  await expect(fresh).toHaveURL(/\/$/);
  await expect(fresh.getByTestId('today-next')).toHaveText(resumeAt!);
  // The unfinished lesson carries on here, from the same step.
  await expect(fresh.locator('[data-today="resume"]')).toBeVisible();
  await synced(fresh);
  expect(await localEvents(fresh)).toBe(await localEvents(old));
});

test('saves made while offline wait, are shown as waiting, and go up once when the connection returns', async ({ browser }, info) => {
  const page = await phone(browser, info);
  await newAccount(page, RANDY, 'Randy');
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
  await newAccount(page, RANDY, 'Randy');
  await synced(page);
  await page.request.post(`${CLOUD_URL}/__test/expire-tokens`);
  await studySome(page, 3);
  await page.goto('/settings/');
  await page.locator('[data-action="sync-now"]').click();
  await synced(page);
  await expect(page.getByTestId('account')).toHaveAttribute('data-state', 'linked');
  expect((await account(page, RANDY)).events).toBe(await localEvents(page));
});

test('a sign-in that ends during a lesson lets the lesson finish, then asks to sign in again, and nothing is lost', async ({ browser }, info) => {
  const page = await phone(browser, info);
  await newAccount(page, RANDY, 'Randy');
  await synced(page);
  await page.goto('/');
  await page.locator('[data-today] a').last().click();
  await expect(page.locator('main[data-step-id]')).toBeVisible();
  await page.request.post(`${CLOUD_URL}/__test/end-sessions`);
  const view = Number(await page.locator('main[data-step-id]').getAttribute('data-view'));
  await answer(page, (await currentStep(page))!, true);
  // The connection coming back makes the app sync; the sign-in can't be renewed. The lesson stays.
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator(`main[data-view="${view + 1}"]`)).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page.locator(`main[data-view="${view + 1}"]`)).toBeVisible();
  await page.getByRole('button', { name: 'Leave lesson' }).click();
  await page.getByRole('link', { name: 'Leave' }).click();
  await expect(gate(page)).toHaveAttribute('data-state', 'signed-out');
  await expect(gate(page)).toContainText('Your sign-in ended');
  await signIn(page, RANDY);
  await expect(page.getByTestId('today-next')).toBeVisible();
  await synced(page);
  expect((await account(page, RANDY)).events).toBe(await localEvents(page));
});

test('two people on one phone: switching Google accounts switches the profile, and neither profile is touched by the other', async ({ browser }, info) => {
  const theirs = await phone(browser, info);
  await newAccount(theirs, AMINA, 'Amina');
  await studySome(theirs, 3);
  await synced(theirs);

  const page = await phone(browser, info);
  await newAccount(page, RANDY, 'Randy');
  await studySome(page, 3);
  await synced(page);
  const randyEvents = (await account(page, RANDY)).events;

  await page.locator('[data-action="sign-out"]').click();
  await expect(gate(page)).toHaveAttribute('data-state', 'signed-out');
  await signIn(page, AMINA);
  await expect(gate(page)).toHaveAttribute('data-state', 'bring-here');
  await page.locator('[data-action="bring-here"]').click();
  await expect(page.getByTestId('today-next')).toBeVisible();
  await synced(page);
  await expect(page.getByTestId('profile-name')).toHaveText('Amina');
  await expect(page.getByRole('button', { name: 'Switch to Randy' })).toBeVisible();

  await page.locator('[data-action="sign-out"]').click();
  await signIn(page, RANDY);
  await expect(page.getByTestId('today-next')).toBeVisible();
  await page.goto('/settings/');
  await expect(page.getByTestId('profile-name')).toHaveText('Randy');
  expect((await account(page, RANDY)).events).toBe(randyEvents);
  expect((await account(page, AMINA)).learner?.name).toBe('Amina');
});

test('a cancelled Google sign-in says so, and nothing changes', async ({ browser }, info) => {
  const page = await phone(browser, info);
  await page.request.post(`${CLOUD_URL}/__test/google?deny=1`);
  await page.goto('/');
  await page.locator('[data-action="google-sign-in"]').click();
  await expect(page.getByTestId('account-problem')).toContainText('didn’t finish');
  await expect(gate(page)).toHaveAttribute('data-state', 'signed-out');
  await expect(page).not.toHaveURL(/error/);
});
