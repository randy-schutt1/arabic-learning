import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { restoreUnits } from './backups';
import { scrollsSideways, smallTargets } from './helpers';
import { answer, currentStep, draft } from './lesson-driver';

// Course 1, Milestone 1, at phone size in WebKit and Chromium:
//  1. A lesson reloaded after a missed question keeps the retry, and the recap counts the whole run.
//  2. A missed exit question says "not ready", names the skill, and practice then the check again
//     opens the next lesson.
//  3. The pilot layout on the first letters lesson (F1.L01) and the first reading-mechanics lesson
//     (F2.L01): Learn → Practice → Check, the worked example with audio, a warm-up from an earlier
//     lesson; and the Course screen with the current unit open and later units folded.

const F1L01 = draft.lessons.find((l) => l.id === 'L1.F1.L01')!;
const MISSED = 'ex.L1.F1.L01.06';
const EXIT = F1L01.steps.filter((s) => s.role === 'exit').map((s) => s.id);

async function checks(page: Page, what: string) {
  expect(await scrollsSideways(page), `${what} scrolls sideways`).toBe(false);
  expect(await smallTargets(page), what).toEqual([]);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`), what).toEqual([]);
}

async function startAs(page: Page, name: string) {
  await page.goto('/');
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByTestId('today-next')).toBeVisible();
}

/**
 * Plays what the player shows until the recap. `wrong` steps are missed the first time they show.
 * `stopAfter`: stop after that many steps. Returns the step ids shown, in order.
 */
async function play(page: Page, { wrong = new Set<string>(), stopAfter = Infinity, shown = [] as string[], each }: { wrong?: Set<string>; stopAfter?: number; shown?: string[]; each?: (id: string) => Promise<void> } = {}) {
  await expect(page.locator('main[data-step-id], [data-testid="recap"]').first()).toBeVisible();
  for (let n = 0; n < 80 && n < stopAfter; n++) {
    const step = await currentStep(page);
    if (!step) break;
    await each?.(step.id);
    const view = await page.locator('main[data-step-id]').getAttribute('data-view');
    const first = !shown.includes(step.id);
    shown.push(step.id);
    await answer(page, step, !(first && wrong.has(step.id)));
    await expect(page.locator(`main[data-view="${Number(view) + 1}"], [data-testid="recap"]`).first()).toBeVisible();
  }
  return shown;
}

test('a lesson reloaded after a missed question keeps the retry, and the recap counts the whole run (9 of 10)', async ({ page }) => {
  await startAs(page, 'Randy');
  await page.getByRole('link', { name: 'Start lesson' }).click();
  const shown: string[] = [];
  // Up to the missed question, then one step more, as in the audit.
  await play(page, { wrong: new Set([MISSED]), shown, stopAfter: 1 });
  while (shown.at(-1) !== MISSED) await play(page, { wrong: new Set([MISSED]), shown, stopAfter: 1 });
  await play(page, { shown, stopAfter: 1 });
  await page.reload();
  await expect(page.locator('main[data-step-id]')).toBeVisible();
  let sawRetryNote = false;
  await play(page, {
    shown,
    each: async (id) => {
      if (id === MISSED) sawRetryNote = (await page.locator('[data-note="again"]').count()) > 0;
    },
  });
  expect(shown.filter((id) => id === MISSED)).toHaveLength(2);
  expect(shown.lastIndexOf(MISSED)).toBeLessThan(shown.indexOf(EXIT[0]));
  expect(sawRetryNote).toBe(true);
  await expect(page.getByTestId('score')).toHaveText('9 of 10 right the first time.');
  // One miss leaves ت at 3 of 4 right, under the 85% the Familiar rule needs (curriculum 05 § 4.2):
  // not ready, and ت is named as the thing to practise.
  await expect(page.getByTestId('recap')).toHaveAttribute('data-ready', 'no');
  await expect(page.locator('[data-focus-item="s.ta"]')).toBeVisible();
});

test('a missed exit question: not ready, the skill is named, practice and the check again open the next lesson', async ({ page }) => {
  await startAs(page, 'Randy');
  await page.getByRole('link', { name: 'Start lesson' }).click();
  await play(page, { wrong: new Set([EXIT[0]]) });
  const recap = page.getByTestId('recap');
  await expect(recap).toHaveAttribute('data-ready', 'no');
  await expect(page.getByRole('heading', { name: 'Not ready to move on yet' })).toBeVisible();
  await expect(page.getByTestId('score')).toHaveText('9 of 10 right the first time.');
  const missedObjective = F1L01.steps.find((s) => s.id === EXIT[0])!.objective!;
  await expect(page.locator(`[data-focus-objective="${missedObjective}"]`)).toBeVisible();
  await expect(page.getByText('Lesson finished')).toHaveCount(0);
  await checks(page, 'not-ready recap');

  // Today offers the same route, not the whole lesson again.
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page.locator('[data-today="practise-first"]')).toBeVisible();
  await expect(page.locator(`[data-today="practise-first"] [data-focus-objective="${missedObjective}"]`)).toBeVisible();
  await checks(page, 'today: practise first');
  await page.locator('[data-today="practise-first"] [data-action="practice"]').click();
  await expect(page.locator('main[data-step-id]')).toBeVisible();

  // Targeted practice: never the exit questions themselves.
  const practised = await play(page);
  expect(practised.some((id) => EXIT.includes(id))).toBe(false);
  expect(practised.length).toBeGreaterThan(0);
  await expect(recap).toHaveAttribute('data-ready', 'no');
  await expect(page.getByText('Practice · Right to left: ا ب ت ث')).toBeVisible();
  await page.locator('[data-action="recheck"]').click();
  await expect(page.locator('main[data-step-id]')).toBeVisible();

  // The check again: the exit questions, answered right this time.
  const rechecked = await play(page);
  expect(rechecked).toEqual(EXIT);
  await expect(recap).toHaveAttribute('data-ready', 'yes');
  await expect(page.getByTestId('score')).toHaveText(`${EXIT.length} of ${EXIT.length} check questions right.`);
  await checks(page, 'ready after recheck');
  await page.locator('[data-action="next-lesson"]').click();
  await expect(page.locator('main[data-step-id]')).toHaveAttribute('data-step-id', /^ex\.L1\.F1\.L02\./);
});

test('pilot F1.L01 at phone size: Learn → Practice → Check, the worked example plays, Arabic is right to left', async ({ page }) => {
  await startAs(page, 'Randy');
  await expect(page.getByTestId('lesson-outcome')).toContainText('Say that Arabic is read from right to left');
  await expect(page.getByTestId('lesson-minutes')).toHaveText(/About 10 minutes/);
  await page.getByRole('link', { name: 'Start lesson' }).click();
  const strip = page.getByRole('list', { name: 'Parts of this lesson' });
  await expect(strip).toHaveAttribute('data-part', 'learn');
  await expect(strip.locator('[aria-current="step"]')).toHaveText(/^Learn/);
  const worked = page.locator('[data-worked-example]');
  await expect(worked).toBeVisible();
  await expect(worked.locator('[lang="ar"][dir="rtl"]')).toHaveText('بَ تَ ثَ');
  await expect(worked.getByRole('button', { name: 'Hear it' })).toBeVisible();
  await expect(worked.locator('[data-audio-source="tts"]')).toBeVisible();
  // The Arabic has room for its harakat: line-height at least 1.9 (design brief § 3).
  const lh = await worked.locator('.ar').first().evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) / parseFloat(getComputedStyle(el).fontSize));
  expect(lh).toBeGreaterThanOrEqual(1.9);
  await checks(page, 'F1.L01 explain');

  const parts: string[] = [];
  await play(page, {
    each: async () => {
      const p = await strip.getAttribute('data-part');
      if (parts.at(-1) !== p) parts.push(p!);
    },
  });
  expect(parts).toEqual(['learn', 'practice', 'check']);
});

test('pilot F2.L01 after F1: Today shows the outcome and time, the lesson warms up with an earlier skill, and Course opens on the current unit', async ({ page }, info) => {
  await restoreUnits(page, info, ['L1.F1']);
  await expect(page.getByTestId('today-next')).toHaveText('Sukūn: closed syllables');
  await expect(page.locator('[data-today="start"]')).toContainText('Reading mechanics · Lesson 1 of 7');
  await checks(page, 'today F2.L01');

  await page.goto('/path/');
  await expect(page.locator('[data-unit="L1.F2"]')).toHaveAttribute('data-unit-status', 'current');
  await expect(page.locator('[data-unit="L1.F1"]')).toHaveAttribute('data-unit-status', 'complete');
  await expect(page.locator('[data-unit="L1.F3"] details')).not.toHaveAttribute('open', '');
  await expect(page.locator('[data-lesson="L1.F2.L01"]')).toHaveAttribute('data-current', 'yes');
  // Only the first locked lesson explains itself; the rest just say Locked.
  await expect(page.locator('[data-unit="L1.F2"]').getByText(/^Opens when/)).toHaveCount(1);
  await checks(page, 'course');
  await page.locator('[data-unit="L1.F3"] summary').click();
  await expect(page.locator('[data-lesson="L1.F3.L01"]')).toBeVisible();

  await page.goto('/');
  await page.getByRole('link', { name: 'Start lesson' }).click();
  await expect(page.locator('[data-worked-example] [lang="ar"]')).toHaveText('مِنْ');
  await checks(page, 'F2.L01 explain');
  const shown = await play(page, {
    stopAfter: 12,
    each: async (id) => {
      if (draft.lessons.find((l) => l.id === 'L1.F2.L01')!.steps.some((s) => s.id === id)) return;
      await expect(page.locator('[data-note="warmup"]')).toContainText('Warm-up from');
      await checks(page, 'warm-up step');
    },
  });
  const warmups = shown.filter((id) => !id.startsWith('ex.L1.F2.L01.'));
  expect(warmups.length).toBeGreaterThan(0);
  expect(warmups.every((id) => id.startsWith('ex.L1.F1.'))).toBe(true);
  // Warm-ups come where Practice begins, after the Learn part.
  const firstWarm = shown.indexOf(warmups[0]);
  expect(shown.slice(0, firstWarm).every((id) => ['explain', 'learn', 'dialogue'].includes(draft.lessons.flatMap((l) => l.steps).find((s) => s.id === id)!.type))).toBe(true);
});
