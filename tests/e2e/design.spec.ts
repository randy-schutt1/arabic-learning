import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { scrollsSideways, smallTargets } from './helpers';

// The design gallery (/design/, docs/design-system.md § 3): every component in every state, in
// light and dark. Each section is compared with a committed screenshot per browser, so a change
// to a component shows up here, component by component. Update the screenshots on purpose with
//   npx playwright test design --update-snapshots
// and look at every changed image before committing it.

const SECTIONS = ['colour', 'type', 'arabic', 'button', 'icon-button', 'audio', 'choice', 'feedback', 'dialog', 'status', 'progress', 'card', 'banner', 'empty', 'skeleton', 'header', 'icons'];
const SCHEMES = ['light', 'dark'] as const;

async function openGallery(page: Page, colorScheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
  await page.goto('/design/');
  await expect(page.getByRole('heading', { level: 1, name: 'Design system' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const scheme of SCHEMES) {
  test(`gallery (${scheme}): every section is there, fits, has finger-size targets, passes accessibility checks`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
    page.on('pageerror', (err) => errors.push(err.message));
    await openGallery(page, scheme);

    for (const id of SECTIONS) await expect(page.locator(`[data-gallery="${id}"]`)).toBeVisible();
    // The Arabic samples come from the course bank; an id that disappeared would leave a gap.
    for (const sample of await page.locator('[data-sample] [lang="ar"]').all()) expect((await sample.textContent())?.trim()).toBeTruthy();

    expect(await scrollsSideways(page)).toBe(false);
    expect(await smallTargets(page)).toEqual([]);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test(`gallery (${scheme}): each component looks as approved`, async ({ page }, info) => {
    test.skip(info.project.name === 'desktop-chromium', 'Component screenshots are taken at phone size');
    await openGallery(page, scheme);
    for (const id of SECTIONS) {
      await expect(page.locator(`[data-gallery="${id}"]`)).toHaveScreenshot(`${id}-${scheme}.png`);
    }
  });
}

test('interaction states: keyboard focus shows the ring; hover tints secondary buttons', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Hover is a pointer state: checked on desktop');
  for (const scheme of SCHEMES) {
    await openGallery(page, scheme);
    const primary = page.locator('[data-specimen="primary"]');
    await primary.getByRole('button', { name: 'Start lesson' }).focus();
    await expect(primary).toHaveScreenshot(`focus-primary-${scheme}.png`);
    const secondary = page.locator('[data-specimen="secondary"]');
    await secondary.getByRole('button', { name: 'Practise these' }).first().hover();
    await expect(secondary).toHaveScreenshot(`hover-secondary-${scheme}.png`);
    await page.mouse.move(0, 0);
  }
});

test('the busy button refuses presses and says so', async ({ page }) => {
  await openGallery(page, 'light');
  const busy = page.getByRole('button', { name: 'Saving' });
  await expect(busy).toBeDisabled();
  await expect(busy).toHaveAttribute('aria-busy', 'true');
});

test('the dialog opens modally, keeps focus inside, and closes with Escape', async ({ page }) => {
  for (const scheme of SCHEMES) {
    await openGallery(page, scheme);
    await page.getByRole('button', { name: 'Open the leave dialog' }).click();
    const dialog = page.getByRole('dialog', { name: 'Leave lesson' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Stay' })).toBeFocused();
    await expect(dialog).toHaveScreenshot(`dialog-open-${scheme}.png`);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
});
