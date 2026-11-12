import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { scrollsSideways, smallTargets } from './helpers';

const SCREENS = [
  { path: '/', heading: 'Today' },
  { path: '/path/', heading: 'Course' },
  { path: '/progress/', heading: 'Progress' },
  { path: '/settings/', heading: 'Settings' },
];

for (const screen of SCREENS) {
  test(`${screen.heading}: fits the screen, has finger-size targets, passes accessibility checks`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(screen.path);
    await expect(page.getByRole('heading', { level: 1, name: screen.heading })).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);
    expect(await smallTargets(page)).toEqual([]);

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('every tab is reachable from the visible navigation and marks itself as current', async ({ page }) => {
  await page.goto('/');
  const nav = page.locator('nav[aria-label="Main"]:visible');
  await expect(nav).toHaveCount(1);
  for (const screen of SCREENS) {
    await nav.getByRole('link', { name: screen.heading }).click();
    await expect(page.getByRole('heading', { level: 1, name: screen.heading })).toBeVisible();
    await expect(nav.getByRole('link', { name: screen.heading })).toHaveAttribute('aria-current', 'page');
  }
});

test('the version and build are shown in Settings and match the published build', async ({ page, request }) => {
  await page.goto('/settings/');
  const published = (await (await request.get('/version.json')).json()) as { build: string };
  await expect(page.getByTestId('app-build')).toHaveText(published.build);
});
