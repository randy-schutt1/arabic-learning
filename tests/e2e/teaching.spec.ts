import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { scrollsSideways, smallTargets } from './helpers';
import { answer, currentStep, draft, footerButton, goToStep } from './lesson-driver';

// The teaching layer (curriculum 05 § 9, approved 2026-11-11), in the real app at phone size:
// Learn cards (T1), "More" (T2), the lesson summary (T4) and Notes (T3).

async function checks(page: Page, what: string) {
  expect(await scrollsSideways(page), `${what} scrolls sideways`).toBe(false);
  expect(await smallTargets(page), what).toEqual([]);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`), what).toEqual([]);
}

test('a new letter is met on a Learn card before any exercise: its name and sound, four forms, how to say it, what not to confuse it with', async ({ page }) => {
  const lesson = draft.lessons.find((l) => l.id === 'L1.F1.L01')!;
  const firstGraded = lesson.steps.findIndex((s) => !['explain', 'dialogue', 'learn'].includes(s.type));
  const cardAt = lesson.steps.findIndex((s) => s.type === 'learn' && s.targets?.includes('s.ba'));
  expect(cardAt).toBeLessThan(firstGraded);

  await goToStep(page, 'L1.F1.L01', lesson.steps[cardAt].id);
  const card = page.locator('[data-learn="letter"]');
  await expect(card).toContainText('New letter');
  await expect(card.locator('p.ar').first()).toHaveText('ب');
  await expect(card.getByRole('list', { name: 'Letter forms' }).getByRole('listitem')).toHaveCount(4);
  await expect(card).toContainText('How to say it:');
  await expect(card).toContainText('Don’t confuse it with');
  await expect(card.locator('[data-audio-source="tts"]').first()).toHaveText('Generated voice · not yet reviewed');
  await expect(footerButton(page, 'Continue')).toBeVisible();
  await checks(page, 'letter card');
});

test('a new phrase is met on a Learn card, with its form for a woman', async ({ page }) => {
  const lesson = draft.lessons.find((l) => l.id === 'L1.U01.L05')!;
  await goToStep(page, 'L1.U01.L05', lesson.steps.find((s) => s.type === 'learn' && s.targets?.includes('p.min.ayna'))!.id);
  const card = page.locator('[data-learn="phrase"]');
  await expect(card).toContainText('New phrase');
  await expect(card).toContainText('Where are you from? (to a man)');
  await expect(card).toContainText('To a woman:');
  await expect(card.getByRole('button', { name: /Play/ })).toHaveCount(2);
  await checks(page, 'phrase card');
});

test('an explain card opens “More”: the full explanation, the table with audio, and “Watch out”', async ({ page }) => {
  await page.goto('/lesson/?id=L1.F2.L07&mode=preview');
  await expect(page.locator('main[data-step-type="explain"]')).toBeVisible();
  const more = page.locator('[data-action="more"]');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  const panel = page.locator('[data-grammar-more="g.al.sunmoon"]');
  await expect(panel).toContainText('two groups of fourteen');
  await expect(panel.getByRole('table')).toContainText('ش ص ض ط ظ ل ن');
  await expect(panel.locator('[data-watch-out="sun_letter_assimilation"]')).toContainText('ash-shamsu');
  await expect(panel.getByRole('button', { name: /Play/ }).first()).toBeVisible();
  await checks(page, 'More panel');
});

test('the end of a lesson sums it up: what you can now do, and its new items with audio', async ({ page }) => {
  await page.goto('/lesson/?id=L1.F1.L01&mode=preview');
  await expect(page.locator('main[data-step-id]')).toBeVisible();
  for (let guard = 0; guard < 60; guard++) {
    const step = await currentStep(page);
    if (!step) break;
    const view = await page.locator('main[data-step-id]').getAttribute('data-view');
    await answer(page, step, true);
    await expect(page.locator(`main[data-view="${Number(view) + 1}"], h1:has-text("Lesson finished")`)).toBeVisible();
  }
  const summary = page.locator('[data-summary="L1.F1.L01"]');
  await expect(summary).toContainText('You can now');
  await expect(summary).toContainText('say that Arabic is read from right to left');
  await expect(summary).toContainText('New in this lesson');
  for (const letter of ['ا', 'ب', 'ت', 'ث']) await expect(summary.getByText(letter, { exact: true })).toBeVisible();
  await checks(page, 'end screen');
});

test('Notes: learners see every letter, rule, word and lesson (review gate off); the draft notes hold the same', async ({ page }) => {
  await page.goto('/');
  await page.locator('nav[aria-label="Main"]:visible').getByRole('link', { name: 'Notes' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Notes' })).toBeVisible();
  // The owner suspended the review gate on 2026-11-12: learners see everything written, approved or not.
  await expect(page.locator('#letters [data-learn="letter"]')).toHaveCount(draft.sounds.length);
  await expect(page.locator('#lessons [data-summary]')).toHaveCount(draft.lessons.length);
  await expect(page.locator('#grammar [data-grammar-more]')).toHaveCount(draft.grammar.length);
  await expect(page.locator('#words li')).toHaveCount(draft.vocab.length);
  await checks(page, 'learner notes');

  await page.goto('/notes/?mode=preview');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Draft');
  const letters = page.locator('#letters [data-learn="letter"]');
  await expect(letters).toHaveCount(draft.sounds.length);
  await expect(page.locator('#grammar [data-grammar-more]')).toHaveCount(draft.grammar.length);
  await expect(page.locator('#grammar table')).toHaveCount(draft.grammar.length);
  await expect(page.locator('#words li')).toHaveCount(draft.vocab.length);
  await expect(page.locator('#lessons [data-summary]')).toHaveCount(draft.lessons.length);
  await checks(page, 'draft notes');
});
