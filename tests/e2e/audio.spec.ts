import { expect, test } from '@playwright/test';
import { draft, footerButton, goToStep, stepById } from './lesson-driver';

// M6: the playback chain and speaking practice in the real app, at phone size.
// Unit tests (tests/unit/audio.test.ts) hold the rules; these show the app keeps them.

const step = (id: string) => stepById.get(id)!;

test('a listening step plays its generated clip, and says it is a generated voice not yet reviewed', async ({ page }) => {
  const s = await goToStep(page, 'L1.F1.L01', 'ex.L1.F1.L01.03');
  const clip = s.payload?.say?.clip;
  expect(clip, 'the pilot audio has been generated (scripts/gen-audio.mjs)').toBeTruthy();
  await expect(page.locator('main [data-audio-source="tts"]').first()).toHaveText('Generated voice · not yet reviewed');
  const response = page.waitForResponse((r) => r.url().endsWith(`/${clip!.file}`));
  await page.locator('main').getByRole('button', { name: 'Play', exact: true }).click();
  const r = await response;
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toBe('audio/mpeg');
});

test('every spoken text in the pilot lessons has a clip', async () => {
  const missing: string[] = [];
  for (const l of draft.lessons) {
    for (const s of l.steps) {
      for (const t of [s.prompt, s.payload?.say, ...(s.payload?.examples ?? []), ...(s.payload?.lines ?? []).map((x) => x.text)]) {
        if (t && t.ar && t.diacritics !== 'none' && !/_{2,}|…/.test(t.ar) && !t.clip) missing.push(`${s.id}: ${t.ar}`);
      }
    }
  }
  expect(missing).toEqual([]);
});

test('a reading question keeps its audio until after Check, so hearing it cannot give the answer away', async ({ page }) => {
  await goToStep(page, 'L1.F2.L07', 'ex.L1.F2.L07.04');
  const promptPlay = page.locator('main').getByRole('button', { name: 'Play', exact: true });
  await expect(page.locator('main [lang="ar"]').first()).toBeVisible();
  await expect(promptPlay).toHaveCount(0);
  await page.locator(`[data-option-id="${String(step('ex.L1.F2.L07.04').answer)}"]`).click();
  await footerButton(page, 'Check').click();
  await expect(page.getByRole('status')).toBeVisible();
  await expect(promptPlay).toHaveCount(1);
});

test('a speaking step records, plays the recording beside the model, and uploads nothing', async ({ page }, info) => {
  const sent: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET') sent.push(`${r.method()} ${r.url()}`);
  });
  await goToStep(page, 'L1.F1.L01', 'ex.L1.F1.L01.09');
  const practice = page.getByRole('region', { name: 'Speaking practice' });
  await expect(practice).toBeVisible();
  await expect(practice.locator('[data-audio-source="tts"]')).toHaveText('Generated voice · not yet reviewed');
  await expect(practice).toContainText('Nothing is uploaded or saved.');

  const start = practice.locator('[data-rec="start"]');
  if (info.project.name === 'phone-chromium') {
    // Chromium runs with a fake microphone (playwright.config.ts).
    await start.click();
    await expect(practice.locator('[data-rec="stop"]')).toBeVisible();
    await page.waitForTimeout(700);
    await practice.locator('[data-rec="stop"]').click();
    await expect(practice.locator('[data-rec="mine"]')).toBeVisible();
    await expect(practice.locator('[data-rec="both"]')).toHaveText('Model, then mine');
    await expect(start).toHaveText('Record again');
    await practice.locator('[data-rec="mine"]').click();
  } else if (await start.count()) {
    // WebKit in the test runner has no microphone: the step says why and carries on.
    await start.click();
    await expect(practice.locator('[data-rec-problem]')).not.toHaveText('');
  }
  await page.locator('[data-self="good"]').click();
  await expect(page.getByRole('status')).toBeVisible();
  expect(sent).toEqual([]);
});
