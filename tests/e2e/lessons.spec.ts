import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Bundle, Step } from '../../src/content/types';
import { scrollsSideways, smallTargets } from './helpers';

// M5 "done when": each pilot lesson plays end to end at phone size (draft preview).
// Answers come from the built draft bundle, so the test follows the content as written.

const draft = JSON.parse(readFileSync(join(process.cwd(), 'out', 'content', 'draft.json'), 'utf8')) as Bundle;
const stepById = new Map(draft.lessons.flatMap((l) => l.steps.map((s) => [s.id, s] as const)));

const footerButton = (page: Page, name: string) => page.locator('footer').getByRole('button', { name, exact: true });

async function answer(page: Page, step: Step, right: boolean) {
  const a = step.answer;
  switch (step.type) {
    case 'explain':
    case 'dialogue':
      await footerButton(page, 'Continue').click();
      return;
    case 'read_aloud':
    case 'shadow':
    case 'speak_respond':
    case 'flashcard':
      await page.locator(`[data-self="${right ? 'good' : 'again'}"]`).click();
      break;
    case 'trace_letter': {
      const box = (await page.getByLabel(/Tracing area/).boundingBox())!;
      await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, { steps: 6 });
      await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.5, { steps: 6 });
      await page.mouse.up();
      await page.locator(`[data-self="${right ? 'good' : 'again'}"]`).click();
      break;
    }
    case 'match': {
      const pairs = a as Record<string, string>;
      const rights = Object.values(pairs);
      for (const [l, r] of Object.entries(pairs)) {
        await page.locator(`[data-match-id="${l}"]`).click();
        const target = right ? r : rights[(rights.indexOf(r) + 1) % rights.length];
        await page.locator(`[data-match-id="${target}"]`).click();
      }
      await footerButton(page, 'Check').click();
      break;
    }
    case 'sentence_build':
    case 'word_order': {
      const words = right ? String((a as string[])[0]).split(' ') : [...String((a as string[])[0]).split(' ')].reverse();
      for (const w of words) await page.getByLabel('Words').locator(`[data-tile="${w}"]`).first().click();
      await footerButton(page, 'Check').click();
      break;
    }
    case 'fill_blank': {
      const pick = right ? String(a) : step.payload!.bank!.find((w) => w !== a)!;
      await page.locator(`[data-bank="${pick}"]`).click();
      await footerButton(page, 'Check').click();
      break;
    }
    default: {
      const opts = step.payload!.options!;
      const pick = right ? String(a) : opts.find((o) => o.id !== a)!.id;
      await page.locator(`[data-option-id="${pick}"]`).click();
      await footerButton(page, 'Check').click();
    }
  }
  await expect(page.getByRole('status')).toBeVisible();
  await footerButton(page, 'Continue').click();
}

async function currentStep(page: Page): Promise<Step | undefined> {
  const main = page.locator('main[data-step-id]');
  if (!(await main.count())) return undefined;
  return stepById.get((await main.getAttribute('data-step-id'))!);
}

async function play(page: Page, lessonId: string, opts: { wrong?: Set<string>; checkLayout?: boolean } = {}) {
  await page.goto(`/lesson/?id=${encodeURIComponent(lessonId)}&mode=preview`);
  await expect(page.locator('main[data-step-id]')).toBeVisible();
  const views: string[] = [];
  const types = new Set<string>();
  for (let guard = 0; guard < 60; guard++) {
    const step = await currentStep(page);
    if (!step) break;
    const view = await page.locator('main[data-step-id]').getAttribute('data-view');
    if (opts.checkLayout && !types.has(step.type)) {
      types.add(step.type);
      expect(await scrollsSideways(page), `${step.id} scrolls sideways`).toBe(false);
      expect(await smallTargets(page), step.id).toEqual([]);
    }
    const firstTime = !views.includes(step.id);
    views.push(step.id);
    await answer(page, step, !(firstTime && opts.wrong?.has(step.id)));
    // Wait for the next view (or the end screen) before reading it.
    await expect(page.locator(`main[data-view="${Number(view) + 1}"], h1:has-text("Lesson finished")`)).toBeVisible();
  }
  await expect(page.getByRole('heading', { name: 'Lesson finished' })).toBeVisible();
  return views;
}

for (const lesson of draft.lessons) {
  test(`${lesson.id} plays end to end at phone size, every step answered right`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const views = await play(page, lesson.id, { checkLayout: true });
    expect(views).toEqual(lesson.steps.map((s) => s.id));
    const graded = lesson.steps.filter((s) => !['explain', 'dialogue'].includes(s.type)).length;
    await expect(page.getByText(`${graded} of ${graded} right the first time.`)).toBeVisible();
    await expect(page.getByText('nothing was saved')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('a wrong answer shows the right one and comes back once before the exit check', async ({ page }) => {
  const lesson = draft.lessons.find((l) => l.id === 'L1.U01.L05')!;
  const wrong = new Set(['ex.L1.U01.L05.06', 'ex.L1.U01.L05.07']);
  const views = await play(page, lesson.id, { wrong });
  const firstExit = views.indexOf(lesson.steps.find((s) => s.role === 'exit')!.id);
  for (const id of wrong) {
    expect(views.filter((v) => v === id)).toHaveLength(2);
    expect(views.lastIndexOf(id)).toBeLessThan(firstExit);
  }
  const graded = lesson.steps.filter((s) => !['explain', 'dialogue'].includes(s.type)).length;
  await expect(page.getByText(`${graded - 2} of ${graded} right the first time.`)).toBeVisible();
});

test('the feedback names the right answer, and the player passes accessibility checks', async ({ page }) => {
  await page.goto(`/lesson/?id=L1.F1.L01&mode=preview`);
  await footerButton(page, 'Continue').click();
  await footerButton(page, 'Continue').click();
  await expect(page.locator('main[data-step-type="listen_choose"]')).toBeVisible();
  const axeBefore = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axeBefore.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  await page.locator('[data-option-id="o2"]').click();
  await footerButton(page, 'Check').click();
  await expect(page.getByRole('status')).toContainText('Not quite');
  await expect(page.getByRole('status')).toContainText('ب');
  const axeAfter = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axeAfter.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});

test('leaving asks first, and the draft preview list links to every pilot', async ({ page }) => {
  await page.goto('/preview/');
  for (const l of draft.lessons) await expect(page.getByRole('link', { name: new RegExp(l.title.en) })).toBeVisible();
  await page.getByRole('link', { name: /Right to left/ }).click();
  await expect(page.locator('main[data-step-id]')).toBeVisible();
  await page.getByRole('button', { name: 'Leave lesson' }).click();
  await expect(page.getByRole('dialog', { name: 'Leave lesson' })).toBeVisible();
  await page.getByRole('button', { name: 'Stay' }).click();
  await expect(page.locator('main[data-step-id]')).toBeVisible();
  await page.getByRole('button', { name: 'Leave lesson' }).click();
  await page.getByRole('link', { name: 'Leave' }).click();
  await expect(page.getByRole('heading', { name: 'Draft preview' })).toBeVisible();
});
