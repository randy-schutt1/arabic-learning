import { expect, test } from '@playwright/test';
import { draft, footerButton, goToStep, stepById } from './lesson-driver';

// M6: the playback chain and speaking practice in the real app, at phone size.
// Unit tests (tests/unit/audio.test.ts) hold the rules; these show the app keeps them.

const step = (id: string) => stepById.get(id)!;
/** A clip was served: whole (200, the local server) or in byte ranges (206, as Vercel serves media). */
const served = (status: number) => expect([200, 206]).toContain(status);

test('a listening step plays its generated clip in the first voice until one is chosen, labelled as generated', async ({ page }) => {
  const s = await goToStep(page, 'L1.F1.L01', 'ex.L1.F1.L01.03');
  const clip = s.payload?.say?.clips?.tts[0];
  expect(clip, 'the pilot audio has been generated (scripts/gen-audio.mjs)').toBeTruthy();
  await expect(page.locator('main [data-audio-source="tts"]').first()).toHaveText('Generated voice · not yet reviewed');
  const response = page.waitForResponse((r) => r.url().endsWith(`/${clip!.file}`));
  await page.locator('main').getByRole('button', { name: 'Play', exact: true }).click();
  const r = await response;
  served(r.status());
  expect(r.headers()['content-type']).toBe('audio/mpeg');
});

// Everyday formulas that are also runs of Qur'anic words get no generated voice on purpose (the
// Qur'an guard): the phone's own voice or a recording reads them. Kept in step with tests/unit/audio.test.ts.
const FORMULAS = new Set(['بِسْمِ اللّٰهِ', 'الْحَمْدُ لِلّٰهِ', 'إِنْ شَاءَ اللّٰهُ'].map((t) => t.normalize('NFC')));

test('every spoken text in the lessons has a clip in every voice offered, except the known formulas', async () => {
  expect(draft.voices?.length).toBeGreaterThanOrEqual(2);
  const missing: string[] = [];
  for (const l of draft.lessons) {
    for (const s of l.steps) {
      for (const t of [s.prompt, s.payload?.say, ...(s.payload?.examples ?? []), ...(s.payload?.lines ?? []).map((x) => x.text)]) {
        if (t && t.ar && t.diacritics !== 'none' && !FORMULAS.has(t.ar) && !/_{2,}|…/.test(t.ar) && (t.clips?.tts.length ?? 0) < (draft.voices?.length ?? 1)) missing.push(`${s.id}: ${t.ar}`);
      }
    }
  }
  expect(missing).toEqual([]);
});

test('a learner chooses a voice by ear, and lessons then play that voice, also after a reload', async ({ page }) => {
  const voices = draft.voices!;
  const pick = voices[voices.length - 1];
  await page.goto('/preview/');
  const group = page.getByRole('radiogroup', { name: 'Voice' });
  await expect(group.getByRole('radio')).toHaveCount(voices.length);
  await expect(group.getByRole('radio', { name: voices[0].label })).toHaveAttribute('aria-checked', 'true');
  const sample = page.waitForResponse((r) => r.url().endsWith(`/${pick.sample}`));
  await page.getByRole('button', { name: `Hear ${pick.label}` }).click();
  served((await sample).status());
  await group.getByRole('radio', { name: pick.label }).click();
  await expect(group.getByRole('radio', { name: pick.label })).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(page.getByRole('radiogroup', { name: 'Voice' }).getByRole('radio', { name: pick.label })).toHaveAttribute('aria-checked', 'true');

  const s = await goToStep(page, 'L1.F1.L01', 'ex.L1.F1.L01.03');
  const clip = s.payload!.say!.clips!.tts.find((c) => c.voice === pick.id)!;
  const played = page.waitForResponse((r) => r.url().endsWith(`/${clip.file}`));
  await page.locator('main').getByRole('button', { name: 'Play', exact: true }).click();
  served((await played).status());
});

test('Settings offers the same voices', async ({ page }) => {
  await page.goto('/settings/');
  const group = page.getByRole('radiogroup', { name: 'Voice' });
  for (const v of draft.voices!) await expect(group.getByRole('radio', { name: v.label })).toBeVisible();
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
