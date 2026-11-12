import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { loadContentDir, loadQuran } from '../../scripts/content/load.mjs';
import { compileSchema, validateContent } from '../../scripts/content/validate.mjs';
import { bundleContent } from '../../scripts/content/bundle.mjs';
import { applyReviews } from '../../scripts/reviews/apply.mjs';
import { CLOUD_URL, TEACHER_CODE, TEACHER_NAME } from './cloud';
import { cardFaults, scrollsSideways, smallTargets } from './helpers';
import { draft } from './lesson-driver';
import { buildQueue } from '../../src/features/review/queue';

// M7: the teacher reviews on their own device (FR-070–FR-073). The browser talks to a stand-in
// API running the real migration (global-setup.ts); decisions then go through the real pull
// rules into a copy of the content, which is bundled as the learner build would be.

type Any = any;
const STRANGER = 'S'.repeat(44);

test.beforeEach(async ({ page, request }) => {
  await request.post(`${CLOUD_URL}/__test/reset`);
  await page.addInitScript((url) => {
    (window as unknown as { __alCloud: unknown }).__alCloud = { url, key: 'test-publishable-key' };
  }, CLOUD_URL);
});

const stored = async (page: Page): Promise<Any[]> => (await page.request.get(`${CLOUD_URL}/__test/reviews`)).json();
const card = (page: Page, id: string) => page.locator(`[data-item="${id}"]`);

async function openReview(page: Page) {
  await page.goto(`/review/#teacher=${TEACHER_CODE}`);
  await expect(page.getByTestId('reviewer')).toHaveText(TEACHER_NAME);
}

test('without a teacher code there is no Review tab; the review link opens Review and leaves no code in the address', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Review' })).toHaveCount(0);
  await openReview(page);
  expect(page.url()).not.toContain(TEACHER_CODE);
  expect(page.url()).not.toContain('#');
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Review' }).first()).toBeVisible();
});

test('the queue lists every draft item by lesson, items before their lesson, and passes layout and accessibility checks', async ({ page }) => {
  // The queue grows with every content batch (66 items, ~270 sections, in batch 3), and axe and
  // the card check scan all of it: allow time in proportion.
  test.setTimeout(60_000 + 2_000 * buildQueue(draft).reduce((n, g) => n + g.items.length, 0));
  await openReview(page);
  for (const l of draft.lessons.filter((x) => x.id !== 'L1.F1.L01')) await expect(page.getByRole('heading', { name: l.title.en })).toBeVisible();
  // F1.L01 was approved and pulled on 2026-11-11, so it no longer waits for review.
  const expected = buildQueue(draft).reduce((n, g) => n + g.items.length, 0);
  await expect(page.locator('[data-item]')).toHaveCount(expected);
  await expect(page.getByText(`${expected} of ${expected} items to decide.`)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Right to left' })).toHaveCount(0);
  const order = await page.locator('section:has(h2:text("sun and moon letters")) [data-item]').evaluateAll((els) => els.map((e) => e.getAttribute('data-item')));
  expect(order).toEqual(['g.al.sunmoon', 'g.hamzat.wasl', 'g.pausal', 'L1.F2.L07']);
  await expect(card(page, 'v.misr')).toContainText('Where are you from?');
  await expect(card(page, 'v.misr').getByRole('button', { name: /Play voice [ABC]/ })).toHaveCount(3);
  // An author's or reviewer's note on an item is shown on its card.
  await expect(card(page, 'L1.F1.L04').locator('[data-review-note]')).toContainText('دَبَرَ');
  expect(await scrollsSideways(page)).toBe(false);
  expect(await smallTargets(page)).toEqual([]);
  // Nothing spills out of a card or overlaps, at phone width and at a desktop width.
  await page.locator('[data-item] details').evaluateAll((ds) => ds.forEach((d) => ((d as HTMLDetailsElement).open = true)));
  expect(await cardFaults(page, '[data-item]')).toEqual([]);
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await cardFaults(page, '[data-item]')).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});

test('approve, approve with edit, and return are saved under the teacher’s name, and still shown after a reload', async ({ page }) => {
  await openReview(page);
  await card(page, 'g.al.sunmoon').locator('[data-action="approve"]').click();
  await expect(card(page, 'g.al.sunmoon').locator('[data-decided="approve"]')).toContainText('saved');

  await card(page, 'v.misr').locator('[data-action="edit"]').click();
  await card(page, 'v.misr').locator('[data-field="lemma.en"]').fill('Egypt (the country)');
  await card(page, 'v.misr').locator('[data-action="save-edit"]').click();
  await expect(card(page, 'v.misr').locator('[data-decided="approve_edit"]')).toBeVisible();

  await card(page, 'g.pausal').locator('[data-action="return"]').click();
  await expect(card(page, 'g.pausal').locator('[data-action="save-return"]')).toBeDisabled();
  await card(page, 'g.pausal').locator('[data-field="note"]').fill('Explain waqf with one more example.');
  await card(page, 'g.pausal').locator('[data-action="save-return"]').click();
  await expect(card(page, 'g.pausal').locator('[data-decided="return"]')).toContainText('Explain waqf');

  const rows = await stored(page);
  expect(rows.map((r) => [r.item_id, r.decision, r.reviewer])).toEqual([
    ['g.al.sunmoon', 'approve', TEACHER_NAME],
    ['v.misr', 'approve_edit', TEACHER_NAME],
    ['g.pausal', 'return', TEACHER_NAME],
  ]);
  expect(rows[1].edit).toEqual({ 'lemma.en': 'Egypt (the country)' });

  await page.reload();
  await expect(card(page, 'g.al.sunmoon').locator('[data-decided="approve"]')).toBeVisible();
  await expect(card(page, 'g.pausal').locator('[data-decided="return"]')).toBeVisible();
});

test('“approve the rest” approves the undecided items of one lesson, marked as such', async ({ page }) => {
  await openReview(page);
  await card(page, 'g.al.sunmoon').locator('[data-action="approve"]').click();
  await expect(card(page, 'g.al.sunmoon').locator('[data-decided]')).toBeVisible();
  const section = page.locator('section:has(h2:text("sun and moon letters"))');
  await section.locator('[data-action="approve-rest"]').click();
  await section.locator('[data-action="approve-rest-confirm"]').click();
  await expect(section.locator('[data-decided]')).toHaveCount(4);
  const rows = await stored(page);
  expect(rows.filter((r) => r.bulk).map((r) => r.item_id).sort()).toEqual(['L1.F2.L07', 'g.hamzat.wasl', 'g.pausal']);
  expect(rows.find((r) => r.item_id === 'g.al.sunmoon').bulk).toBe(false);
});

test('a code that isn’t registered sees nothing and can save nothing', async ({ page }) => {
  await page.goto(`/review/#teacher=${STRANGER}`);
  await expect(page.locator('main [role="alert"]')).toContainText('isn’t recognised');
  await expect(page.locator('[data-item]')).toHaveCount(0);
  expect(await stored(page)).toEqual([]);
});

test('when the database can’t be reached, a decision is not shown as saved, and a retry stores it once', async ({ page }) => {
  await openReview(page);
  await page.request.post(`${CLOUD_URL}/__test/outage?on=1`);
  await card(page, 'g.hamzat.wasl').locator('[data-action="return"]').click();
  await card(page, 'g.hamzat.wasl').locator('[data-field="note"]').fill('Add one more example with فِي.');
  await card(page, 'g.hamzat.wasl').locator('[data-action="save-return"]').click();
  await expect(card(page, 'g.hamzat.wasl').getByRole('alert')).toContainText('Not saved');
  await expect(card(page, 'g.hamzat.wasl').locator('[data-decided]')).toHaveCount(0);
  await page.request.post(`${CLOUD_URL}/__test/outage?on=0`);
  await card(page, 'g.hamzat.wasl').locator('[data-action="save-return"]').click();
  await expect(card(page, 'g.hamzat.wasl').locator('[data-decided="return"]')).toBeVisible();
  expect((await stored(page)).map((r) => r.item_id)).toEqual(['g.hamzat.wasl']);
});

test('end to end: the teacher approves a lesson in the browser; the pull brings it into the content; the learner build then includes it', async ({ page }) => {
  await openReview(page);
  const section = page.locator('section:has(h2:text("sun and moon letters"))');
  await section.locator('[data-action="approve-rest"]').click();
  await section.locator('[data-action="approve-rest-confirm"]').click();
  await expect(section.locator('[data-decided]')).toHaveCount(4);

  const quran = loadQuran('content/quran');
  const schema = compileSchema(JSON.parse(readFileSync('content/schema/content.schema.json', 'utf8')));
  const files = loadContentDir('content').files;
  expect(bundleContent(files, quran).approved.lessons.map((l: Any) => l.id)).not.toContain('L1.F2.L07');
  const out = applyReviews(files, await stored(page), { validate: (f: Any) => validateContent(f, quran, schema) });
  expect(out.skipped).toEqual([]);
  const after = bundleContent(files, quran);
  expect(after.approved.lessons.map((l: Any) => l.id).sort()).toEqual(['L1.F1.L01', 'L1.F2.L07']);
  expect(after.report.awaitingReview['L1.U01.L05']).toBeDefined();
});
