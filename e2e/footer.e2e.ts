// The footer (SPEC "Screens and flow"): on every screen, without making it scroll, the author at the left and the links at the
// right. Only the loading screen covers it.
import { expect, test, type Page } from '@playwright/test';

const footer = (page: Page) => page.locator('.site-footer');
const REPO = 'https://github.com/motleychess/motleychess.github.io';
const SCREENS = ['daily-poster', 'daily-board', 'daily-solved', 'help', 'sunday-poster', 'sunday-rules', 'sunday-start', 'beat-poster', 'beat-board', 'beat-won', 'run-start', 'run-pick', 'run-board', 'run-end', 'wall'];
const SIZES = [[390, 844], [320, 568], [360, 640], [375, 667], [844, 390], [1440, 900]] as const;

const loaded = async (page: Page) => expect(page.locator('#loading')).toHaveCount(0);

for (const [width, height] of SIZES) {
  test(`is in view on every screen at ${width} x ${height}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    for (const screen of SCREENS) {
      await page.goto(`/?screen=${screen}`);
      await loaded(page);
      await expect(footer(page), screen).toBeInViewport({ ratio: 0.98 }); // pinned: a fraction of a pixel may round off
      // Help and the Sunday rules are longer than a small window; the footer stays in view over them.
      if (screen !== 'help' && screen !== 'sunday-rules') expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), `${screen} does not scroll`).toBeLessThanOrEqual(0);
      const author = footer(page).locator('p').first();
      expect(await author.innerText(), screen).toBe(width < 560 ? '© G. Hadjiantonis' : '© Georgios Hadjiantonis');
      const name = (await author.boundingBox())!;
      const source = (await footer(page).getByRole('link', { name: 'Source' }).boundingBox())!;
      const licence = (await footer(page).getByRole('link', { name: 'License' }).boundingBox())!;
      expect(licence.x + licence.width, `${screen}: nothing is cut off`).toBeLessThanOrEqual(width);
      expect(source.x, screen).toBeGreaterThan(name.x);
      expect(licence.x, screen).toBeGreaterThan(source.x);
      for (const box of [source, licence]) expect(Math.min(box.width, box.height), screen).toBeGreaterThanOrEqual(44);
    }
  });
}

test('links to the source and the licence, and cannot be reached behind the loading screen', async ({ page }) => {
  await page.goto('/');
  await expect(footer(page)).toHaveAttribute('inert', '');
  await loaded(page);
  await expect(footer(page)).not.toHaveAttribute('inert', '');
  await expect(footer(page).getByRole('link', { name: 'Source' })).toHaveAttribute('href', REPO);
  await expect(footer(page).getByRole('link', { name: 'License' })).toHaveAttribute('href', `${REPO}/blob/main/LICENSE`);
});

// The footer takes its height from the words above a board, not from the squares.
// The widths are those without a footer. The Sunday board is narrower than the window in short ones either way.
for (const [width, height, daily, sunday] of [[390, 710, 390, 362], [412, 760, 412, 412], [390, 750, 390, 390], [360, 600, 352, 296], [360, 632, 352, 328]] as const) {
  test(`keeps the links 44 px tall and the board its full width at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/?screen=daily-poster');
    await loaded(page);
    for (const link of await footer(page).getByRole('link').all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    for (const [screen, wide] of [['daily-board', daily], ['sunday-start', sunday]] as const) {
      await page.goto(`/?screen=${screen}`);
      await loaded(page);
      expect((await page.locator('.board, .hunt-board').boundingBox())!.width, screen).toBeCloseTo(wide, 0);
    }
  });
}
