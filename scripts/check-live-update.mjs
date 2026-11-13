#!/usr/bin/env node
// Workspace Principle 7 on the live site: a build published while the app is open arrives by
// itself, in WebKit (the engine of a Home Screen app on an iPhone), with one reload, never during
// a lesson, and never as a blank page. The local test (tests/e2e/updates.spec.ts) fakes the
// publish by rewriting version.json; this one really deploys a second build to production.
//
//   node scripts/check-live-update.mjs https://arabic-learning-three.vercel.app
//
// Publishing to production is an owner's decision: run this only when the owner has said to deploy.
// Two copies of the app are opened: one on Today, one inside a lesson (draft preview, nothing saved).

import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { devices, webkit } from '@playwright/test';
import { requireCleanMain } from './ensure-clean-main.mjs';

// It publishes the working folder as a second production build, so the folder must be main as on GitHub.
requireCleanMain();

const SITE = (process.argv[2] ?? '').replace(/\/+$/, '');
const SCOPE = process.env.VERCEL_SCOPE ?? 'team_ihaEburCSwdCdV97F4wmxHJu';
if (!/^https:\/\//.test(SITE)) {
  console.error('Usage: node scripts/check-live-update.mjs https://<the live site>');
  process.exit(2);
}

const results = [];
const check = (ok, what) => {
  results.push({ ok, what });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const liveBuild = async () => (await (await fetch(`${SITE}/version.json`, { cache: 'no-store' })).json()).build;
const bringToFront = (page) => page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange'))).catch(() => undefined);

function watch(page) {
  const state = { loads: 0, blank: false };
  page.on('load', () => (state.loads += 1));
  page.on('framenavigated', () => void page.evaluate(() => document.body?.innerText.trim() === '').then((b) => (state.blank ||= b)).catch(() => undefined));
  return state;
}

async function until(fn, ms, step = 500) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(step);
  }
  return false;
}

async function buildShownInSettings(page) {
  await page.locator('nav[aria-label="Main"] a[href="/settings/"]').last().click();
  await page.getByTestId('app-build').waitFor();
  return (await page.getByTestId('app-build').textContent())?.trim();
}

function deploy() {
  const logFile = join(tmpdir(), `arabic-learning-deploy-${Date.now()}.log`);
  console.log(`…  publishing a second build to production (log: ${logFile})`);
  return new Promise((resolve) => {
    const log = createWriteStream(logFile);
    const child = spawn('vercel', ['deploy', '--prod', '--yes', '--scope', SCOPE], { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(log);
    child.stderr.pipe(log);
    child.on('close', (code) => resolve(code));
  });
}

const browser = await webkit.launch();
try {
  // The sign-in screen is switched off for this check (src/services/cloud.ts): it is about updates.
  const context = await browser.newContext({
    ...devices['iPhone 14'],
    storageState: { cookies: [], origins: [{ origin: new URL(SITE).origin, localStorage: [{ name: 'arabic-learning:test-without-accounts', value: '1' }] }] },
  });
  const today = await context.newPage();
  const lesson = await context.newPage();
  const before = await liveBuild();
  console.log(`…  live build before: ${before}`);

  await today.goto(`${SITE}/`);
  await today.getByRole('heading', { level: 1, name: 'Today' }).waitFor();
  await lesson.goto(`${SITE}/lesson/?id=L1.F1.L01&mode=preview`);
  await lesson.locator('main[data-step-id]').waitFor();
  const t = watch(today);
  const l = watch(lesson);

  await bringToFront(today);
  await bringToFront(lesson);
  await sleep(2_000);
  check(t.loads === 0 && l.loads === 0, 'nothing new published: coming to the front reloads nothing');

  const code = await deploy();
  check(code === 0, 'the second build deployed');
  const arrived = await until(async () => (await liveBuild()) !== before, 300_000, 3_000);
  // The alias switches over within seconds, and for a moment one request can see the new build while
  // the next still gets the old page. Wait until 5 reads in a row, 2 s apart, agree.
  let after = await liveBuild();
  for (let same = 0; same < 5; ) {
    await sleep(2_000);
    const now = await liveBuild();
    same = now === after ? same + 1 : 0;
    after = now;
  }
  check(arrived, `the live site now publishes a new build (${after}), steadily`);

  // The copy inside a lesson waits.
  await bringToFront(lesson);
  await sleep(8_000);
  check(l.loads === 0 && (await lesson.locator('main[data-step-id]').count()) === 1, 'inside a lesson, coming to the front does not reload');

  // The copy on Today takes the new build: once.
  await bringToFront(today);
  check(await until(() => t.loads === 1, 20_000), 'on Today, coming to the front loads the new build');
  await today.getByRole('heading', { level: 1, name: 'Today' }).waitFor();
  await sleep(3_000);
  check(t.loads === 1, 'and loads it only once');
  const shownToday = await buildShownInSettings(today);
  check(shownToday === after, `the copy that was on Today now runs the new build (shows ${shownToday})`);

  // The lesson ends: that copy takes it then, once.
  await lesson.getByRole('button', { name: 'Leave lesson' }).click();
  await lesson.getByRole('link', { name: 'Leave' }).click();
  await bringToFront(lesson);
  check(await until(() => l.loads === 1, 20_000), 'after leaving the lesson, that copy loads the new build');
  await sleep(3_000);
  check(l.loads === 1, 'and loads it only once');
  const shownLesson = await buildShownInSettings(lesson);
  check(shownLesson === after, `the copy that was in a lesson now runs the new build (shows ${shownLesson})`);

  check(!t.blank && !l.blank, 'neither copy ever showed a blank page');
  const workers = await today.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length + (await caches.keys()).length);
  check(workers === 0, 'no service worker and nothing in Cache Storage');
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `\n${failed} check${failed === 1 ? '' : 's'} failed.` : `\nAll ${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
