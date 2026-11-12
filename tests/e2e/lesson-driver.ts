import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Bundle, Step } from '../../src/content/types';

// Drives the lesson player the way a learner does (shared by lessons.spec.ts and audio.spec.ts).
// Answers come from the built draft bundle, so the test follows the content as written.

export const draft = JSON.parse(readFileSync(join(process.cwd(), 'out', 'content', 'draft.json'), 'utf8')) as Bundle;
export const stepById = new Map(draft.lessons.flatMap((l) => l.steps.map((s) => [s.id, s] as const)));

export const footerButton = (page: Page, name: string) => page.locator('footer').getByRole('button', { name, exact: true });

/** Answers one step. In a test (`test: true`) the button is "Next" and there is no feedback to wait for. */
export async function answer(page: Page, step: Step, right: boolean, { test = false }: { test?: boolean } = {}) {
  const a = step.answer;
  const submit = test ? 'Next' : 'Check';
  switch (step.type) {
    case 'explain':
    case 'dialogue':
    case 'learn':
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
      await footerButton(page, submit).click();
      break;
    }
    case 'sentence_build':
    case 'word_order': {
      const words = right ? String((a as string[])[0]).split(' ') : [...String((a as string[])[0]).split(' ')].reverse();
      for (const w of words) await page.getByLabel('Words').locator(`[data-tile="${w}"]`).first().click();
      await footerButton(page, submit).click();
      break;
    }
    case 'fill_blank': {
      const pick = right ? String(a) : step.payload!.bank!.find((w) => w !== a)!;
      await page.locator(`[data-bank="${pick}"]`).click();
      await footerButton(page, submit).click();
      break;
    }
    default: {
      const opts = step.payload!.options!;
      const pick = right ? String(a) : opts.find((o) => o.id !== a)!.id;
      await page.locator(`[data-option-id="${pick}"]`).click();
      await footerButton(page, submit).click();
    }
  }
  if (test) return;
  await expect(page.getByRole('status')).toBeVisible();
  await footerButton(page, 'Continue').click();
}

export async function currentStep(page: Page): Promise<Step | undefined> {
  const main = page.locator('main[data-step-id]');
  if (!(await main.count())) return undefined;
  return stepById.get((await main.getAttribute('data-step-id'))!);
}


/** Answers each step right until the player shows `stepId`. */
export async function goToStep(page: Page, lessonId: string, stepId: string) {
  await page.goto(`/lesson/?id=${encodeURIComponent(lessonId)}&mode=preview`);
  await expect(page.locator('main[data-step-id]')).toBeVisible();
  for (let guard = 0; guard < 40; guard++) {
    const step = await currentStep(page);
    if (!step) throw new Error(`${stepId} never came up`);
    if (step.id === stepId) return step;
    const view = await page.locator('main[data-step-id]').getAttribute('data-view');
    await answer(page, step, true);
    await expect(page.locator(`main[data-view="${Number(view) + 1}"]`)).toBeVisible();
  }
  throw new Error(`${stepId} never came up`);
}
