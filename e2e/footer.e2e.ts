// The footer (SPEC "Screens and flow"): below the first screen of today's poster and of Help, and nowhere else.
import { expect, test, type Page } from '@playwright/test';

const footer = (page: Page) => page.locator('.site-footer');
const REPO = 'https://github.com/motleychess/motleychess.github.io';

for (const [name, when] of [['a Daily', '2027-01-09T12:00:00'], ['a Sunday', '2027-01-10T12:00:00']] as const) {
  test(`stands below the first screen of ${name} poster`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(when));
    await page.goto('/');
    await expect(page.locator('#loading')).toHaveCount(0);
    await expect(footer(page)).toContainText('Georgios Hadjiantonis');
    expect((await footer(page).boundingBox())!.y).toBeGreaterThanOrEqual(844);
    await expect(footer(page).getByRole('link', { name: 'Source' })).toHaveAttribute('href', REPO);
    await expect(footer(page).getByRole('link', { name: 'License' })).toHaveAttribute('href', `${REPO}/blob/main/LICENSE`);
    await expect(page.locator('.actions .btn').first()).toBeInViewport({ ratio: 1 });
  });
}

test('is on Help, with targets of at least 44 px, and not on a board', async ({ page }) => {
  await page.goto('/?screen=help');
  await expect(footer(page)).toBeVisible();
  for (const link of await footer(page).getByRole('link').all()) {
    const box = (await link.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  await page.goto('/?screen=daily-board');
  await expect(footer(page)).toBeHidden();
});
