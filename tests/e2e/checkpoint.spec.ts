import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { scrollsSideways, smallTargets } from './helpers';
import { answer, currentStep, footerButton } from './lesson-driver';
import { restoreUnits } from './backups';

// The Foundations checkpoint (curriculum 05 § 4.3, § 5): it opens when every F1–F4 lesson is
// familiar, is offered on Today and the Path, runs without feedback, can be left and resumed,
// and a pass opens Unit 1 while a fail waits a day. The learner starts from a restored backup
// holding a full history of F1–F4 (every step answered right), built here from the content.

const TEST_ID = 'L1.F4.CP';
const FOUNDATIONS = ['L1.F1', 'L1.F2', 'L1.F3', 'L1.F4'];

const restore = (page: Page, info: TestInfo) => restoreUnits(page, info, FOUNDATIONS);

async function checks(page: Page, what: string) {
  expect(await scrollsSideways(page), `${what} scrolls sideways`).toBe(false);
  expect(await smallTargets(page), what).toEqual([]);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`), what).toEqual([]);
}

/** Answers questions until the result shows; `right(n)` decides question n (0-based). Stops early after `stopAfter`. */
async function takeTest(page: Page, right: (n: number) => boolean, stopAfter = Infinity): Promise<number> {
  let n = 0;
  await expect(page.locator('[data-test-result], [data-testid="test-count"]').first()).toBeVisible();
  for (; n < 80 && n < stopAfter; n++) {
    const step = await currentStep(page);
    if (!step) break;
    const count = await page.getByTestId('test-count').textContent();
    await answer(page, step, right(n), { test: true });
    await expect(page.locator(`[data-test-result], [data-testid="test-count"]:not(:text-is("${count}"))`).first()).toBeVisible();
  }
  return n;
}

test('after Foundations, Today offers the checkpoint; it runs with no feedback, resumes after leaving, and a pass opens Unit 1', async ({ page }, info) => {
  test.setTimeout(240_000);
  await restore(page, info);
  await expect(page.getByTestId('today-next')).toHaveText('Foundations checkpoint');
  await checks(page, 'today with the checkpoint');

  await page.goto('/path/');
  await expect(page.locator(`[data-test-id="${TEST_ID}"]`)).toHaveAttribute('data-status', 'open');
  // Unit 1 stays closed until the checkpoint is passed.
  await expect(page.locator('[data-lesson="L1.U01.L01"]')).toHaveAttribute('data-status', 'locked');
  await checks(page, 'path with the checkpoint');

  await page.goto('/');
  await page.getByRole('link', { name: 'Start the test' }).click();
  await expect(page.getByRole('heading', { name: 'Foundations checkpoint' })).toBeVisible();
  await checks(page, 'checkpoint intro');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByTestId('test-count')).toHaveText('1 of 47');
  await checks(page, 'checkpoint question');

  // No feedback: after Next the next question shows at once.
  const answered = await takeTest(page, () => true, 3);
  expect(answered).toBe(3);
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.getByTestId('test-count')).toHaveText('4 of 47');

  // Leave, then carry on from question 4.
  await page.getByRole('button', { name: 'Leave test' }).click();
  await page.getByRole('link', { name: 'Leave' }).click();
  await expect(page.getByRole('link', { name: 'Carry on' })).toBeVisible();
  await page.getByRole('link', { name: 'Carry on' }).click();
  await page.getByRole('button', { name: 'Carry on' }).click();
  await expect(page.getByTestId('test-count')).toHaveText('4 of 47');

  // One slip in the rest still passes: every area allows one.
  await takeTest(page, (n) => n !== 0);
  await expect(page.locator('[data-test-result="passed"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Passed' })).toBeVisible();
  await checks(page, 'checkpoint passed');
  await page.getByRole('link', { name: 'Done' }).click();

  await page.goto('/path/');
  await expect(page.locator(`[data-test-id="${TEST_ID}"]`)).toHaveAttribute('data-status', 'passed');
  await expect(page.locator('[data-lesson="L1.U01.L01"]')).toHaveAttribute('data-status', 'available');
});

test('a checkpoint that is not passed shows what to practise, and can be tried again only the next day', async ({ page }, info) => {
  test.setTimeout(240_000);
  await restore(page, info);
  await page.goto(`/checkpoint/?id=${TEST_ID}`);
  await page.getByRole('button', { name: 'Start' }).click();
  await takeTest(page, (n) => n % 3 !== 0);
  await expect(page.locator('[data-test-result="not-passed"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Not yet' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What to practise' })).toBeVisible();
  await expect(page.getByText(/You can try again from/)).toBeVisible();
  await checks(page, 'checkpoint not passed');
  await page.getByRole('link', { name: 'Done' }).click();

  // Today names the retake time, whatever it offers next (often a lesson the test found weak).
  await expect(page.getByTestId('test-wait')).toContainText('again from');
  await page.goto('/path/');
  await expect(page.locator(`[data-test-id="${TEST_ID}"]`)).toHaveAttribute('data-status', 'wait');
  await expect(page.locator('[data-lesson="L1.U01.L01"]')).toHaveAttribute('data-status', 'locked');
  // Opening it again shows the result and the retake time, not a new attempt.
  await page.goto(`/checkpoint/?id=${TEST_ID}`);
  await expect(page.locator('[data-test-result="not-passed"]')).toBeVisible();
  await expect(footerButton(page, 'Next')).toHaveCount(0);
});
