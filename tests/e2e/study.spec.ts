import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { scrollsSideways, smallTargets } from './helpers';
import { answer, currentStep, footerButton } from './lesson-driver';

// Studying for real (M8 "start studying"): a profile per person on their own device, lessons that
// save every answer, Today / Path / Progress from those answers, practice when reviews fall due,
// and a backup that restores onto a new phone. The review gate is off (owner, 2026-11-12), so every lesson is in the learner build.

const DAY = 86_400_000;

async function checks(page: Page, what: string) {
  expect(await scrollsSideways(page), `${what} scrolls sideways`).toBe(false);
  expect(await smallTargets(page), what).toEqual([]);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`), what).toEqual([]);
}

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Who’s studying on this phone?' })).toBeVisible();
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByTestId('today-next')).toBeVisible();
}

/** Plays whatever the player shows, answering everything right, until the end screen. */
async function playToEnd(page: Page) {
  await expect(page.locator('main[data-step-id]')).toBeVisible();
  for (let guard = 0; guard < 80; guard++) {
    const step = await currentStep(page);
    if (!step) break;
    const view = await page.locator('main[data-step-id]').getAttribute('data-view');
    await answer(page, step, true);
    await expect(page.locator(`main[data-view="${Number(view) + 1}"], [data-testid="recap"]`)).toBeVisible();
  }
  await expect(page.getByTestId('recap')).toBeVisible();
}

test('first open asks who is studying; the first lesson saves every answer; Today, Path and Progress show it, also after a reload', async ({ page }) => {
  await page.goto('/');
  await checks(page, 'welcome');
  await startAs(page, 'Randy');
  await expect(page.getByTestId('today-next')).toHaveText('Right to left: ا ب ت ث');
  await checks(page, 'today');

  await page.goto('/path/');
  await expect(page.locator('[data-lesson="L1.F1.L01"]')).toHaveAttribute('data-status', 'available');
  // Review gate off (owner, 2026-11-12): every lesson is on the Path, none waits for approval.
  await expect(page.locator('[data-lesson="L1.F1.L02"]')).toHaveAttribute('data-status', 'locked');
  // Course: the current unit is open; later units are folded away, their lessons still listed inside.
  await expect(page.locator('[data-unit="L1.F1"]')).toHaveAttribute('data-unit-status', 'current');
  await expect(page.locator('[data-unit="L1.F3"] details')).not.toHaveAttribute('open', '');
  await expect(page.locator('[data-lesson="L1.F3.L05"]')).toHaveCount(1);
  await expect(page.getByText(/teacher/)).toHaveCount(0);
  await checks(page, 'path');

  await page.goto('/');
  await page.getByRole('link', { name: 'Start lesson' }).click();
  await playToEnd(page);
  await expect(page.getByTestId('recap')).toHaveAttribute('data-ready', 'yes');
  await expect(page.getByRole('heading', { name: 'Ready for the next lesson' })).toBeVisible();
  await checks(page, 'lesson recap');
  await page.getByRole('link', { name: 'Back to Today' }).click();

  await expect(page.getByTestId('streak')).toHaveText(/1 day in a row/);
  await page.goto('/progress/');
  await expect(page.locator('[data-stat="Days of study"]')).toHaveText('1');
  const learned = async () => Number(await page.locator('[data-level="Learning"] span').last().textContent()) + Number(await page.locator('[data-level="Familiar"] span').last().textContent());
  expect(await learned()).toBeGreaterThan(0);
  await checks(page, 'progress');

  await page.reload();
  await expect(page.locator('[data-stat="Days of study"]')).toHaveText('1');
  await page.goto('/settings/');
  await expect(page.getByTestId('profile-name')).toHaveText('Randy');
  await checks(page, 'settings');
});

test('a lesson left part way resumes where it stopped', async ({ page }) => {
  await startAs(page, 'Randy');
  await page.getByRole('link', { name: 'Start lesson' }).click();
  await expect(page.locator('main[data-step-id]')).toBeVisible();
  let graded = 0;
  while (graded < 2) {
    const step = (await currentStep(page))!;
    const view = await page.locator('main[data-step-id]').getAttribute('data-view');
    await answer(page, step, true);
    if (!['explain', 'dialogue', 'learn'].includes(step.type)) graded += 1;
    await expect(page.locator(`main[data-view="${Number(view) + 1}"]`)).toBeVisible();
  }
  const resumeAt = await page.locator('main[data-step-id]').getAttribute('data-step-id');
  await page.getByRole('button', { name: 'Leave lesson' }).click();
  await page.getByRole('link', { name: 'Leave' }).click();
  await expect(page.getByTestId('today-next')).toBeVisible();
  await page.getByRole('link', { name: 'Resume lesson' }).click();
  await expect(page.locator('main[data-step-id]')).toHaveAttribute('data-step-id', resumeAt!);
});

test('days later, reviews come first: practice plays them and saves them', async ({ page }) => {
  await startAs(page, 'Randy');
  await page.getByRole('link', { name: 'Start lesson' }).click();
  await playToEnd(page);
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page.getByTestId('today-next')).toBeVisible();

  // Ten days on. setFixedTime moves the date only; timers and animation frames keep running.
  await page.clock.setFixedTime(new Date(Date.now() + 10 * DAY));
  await page.reload();
  await expect(page.getByTestId('today-next')).toHaveText(/to review/);
  await checks(page, 'today with reviews');
  await page.getByRole('link', { name: 'Start practice' }).click();
  await playToEnd(page);
  await page.getByRole('link', { name: 'Done' }).click();
  await expect(page.getByTestId('today-next')).not.toHaveText(/to review/);
  await expect(page.getByTestId('streak')).toHaveText(/2 days of study/);
});

test('a backup saved on one phone restores onto a new phone, and nothing else is changed', async ({ page, browser }, info) => {
  await startAs(page, 'Randy');
  await page.getByRole('link', { name: 'Start lesson' }).click();
  await playToEnd(page);
  await page.getByRole('link', { name: 'Back to Today' }).click();
  // Let Done finish arriving on Today first; on the live site it can land after the next goto.
  await expect(page.getByTestId('today-next')).toBeVisible();
  await page.goto('/settings/');
  const download = page.waitForEvent('download');
  await page.locator('[data-action="export"]').click();
  const file = info.outputPath('backup.json');
  await (await download).saveAs(file);
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  expect(backup.profile.name).toBe('Randy');
  expect(backup.events.length).toBeGreaterThan(0);

  const fresh = await browser.newContext({ ...info.project.use });
  const phone = await fresh.newPage();
  await phone.goto('/');
  await expect(phone.getByRole('heading', { name: 'Who’s studying on this phone?' })).toBeVisible();
  await phone.getByTestId('backup-file').setInputFiles(file);
  await expect(phone.getByTestId('restore-confirm')).toContainText('Randy');
  await phone.locator('[data-action="restore"]').click();
  await expect(phone.getByTestId('today-next')).toBeVisible();
  await phone.goto('/progress/');
  await expect(phone.locator('[data-stat="Days of study"]')).toHaveText('1');
  await fresh.close();
});

test('a lesson that is locked, or doesn’t exist, cannot be studied', async ({ page }) => {
  await startAs(page, 'Randy');
  await page.goto('/lesson/?id=L1.F2.L07');
  await expect(page.getByText('This lesson isn’t open yet.')).toBeVisible();
  await expect(footerButton(page, 'Check')).toHaveCount(0);
  await page.goto('/lesson/?id=L1.X.L99');
  await expect(page.getByText('That lesson is not open yet.')).toBeVisible();
  await expect(footerButton(page, 'Check')).toHaveCount(0);
});

test('a lesson not yet approved opens for study once the one before it is familiar (review gate off)', async ({ page }) => {
  await startAs(page, 'Randy');
  await page.getByRole('link', { name: 'Start lesson' }).click();
  await playToEnd(page);
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page.getByTestId('today-next')).toHaveText('ن ي, kasra and ḍamma');
  await page.getByRole('link', { name: 'Start lesson' }).click();
  await expect(page.locator('main[data-step-id]')).toHaveAttribute('data-step-id', /^ex\.L1\.F1\.L02\./);
});
