import { defineConfig, devices } from '@playwright/test';

// Browser tests run against the production export served by scripts/serve.mjs
// on a separate port. Set E2E_BASE_URL to run them against a deployed copy.
const PORT = Number(process.env.E2E_PORT ?? 3047);
const HOSTED = process.env.E2E_BASE_URL;
// A protected Vercel preview: the short-lived development token from `vercel env pull` (never
// committed or printed), sent as Vercel's Trusted Sources header. Unset for local runs and production.
// Every test that isn't about accounts runs with the sign-in screen switched off (src/services/cloud.ts);
// tests/e2e/account.spec.ts opens its phones without it.
const BASE_URL = HOSTED ?? `http://localhost:${PORT}`;
const WITHOUT_ACCOUNTS = { cookies: [], origins: [{ origin: new URL(BASE_URL).origin, localStorage: [{ name: 'arabic-learning:test-without-accounts', value: '1' }] }] };
const PROTECTION = HOSTED && process.env.VERCEL_OIDC_TOKEN ? { 'x-vercel-trusted-oidc-idp-token': process.env.VERCEL_OIDC_TOKEN } : undefined;

export default defineConfig({
  testDir: 'tests/e2e',
  // A stand-in for the Supabase API on port 3048, running the real migration (tests/e2e/global-setup.ts).
  globalSetup: HOSTED ? undefined : './tests/e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 8_000 },
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: BASE_URL,
    storageState: WITHOUT_ACCOUNTS,
    trace: 'retain-on-failure',
    serviceWorkers: 'allow',
    locale: 'en-US',
    ...(PROTECTION ? { extraHTTPHeaders: PROTECTION } : {}),
  },
  webServer: HOSTED
    ? undefined
    : {
        command: `node scripts/serve.mjs --port ${PORT}`,
        url: `http://localhost:${PORT}/version.json`,
        reuseExistingServer: false,
        timeout: 30_000,
      },
  projects: [
    { name: 'phone-webkit', use: { ...devices['iPhone 14'] } },
    {
      name: 'phone-chromium',
      // A fake microphone, allowed, so speaking practice can record (tests/e2e/audio.spec.ts).
      use: { ...devices['Pixel 7'], permissions: ['microphone'], launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } },
    },
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testMatch: /(layout|design)\.spec\.ts/ },
  ],
});
