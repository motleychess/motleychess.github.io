import { test, expect, type Page } from '@playwright/test';
import { btn, said } from './beat';
import { headline, reloadPage, watchErrors } from './helpers';
import { at, openBefore, openRound, pause, ROUNDS, stored } from './run';

// Step 9b: Resign in The Run. The first tap only asks; a second within about three seconds ends the run as a loss.

const { lose } = ROUNDS;
const seven = { round: 7, score: 26 };
const resign = (page: Page) => page.locator('.frame > .actions .resign');

/** Every button of the board's row is at least 44 px each way, and the words in it fit. */
const roomy = (page: Page) => page.locator('.frame > .actions .btn').evaluateAll((all) => all.map((b) => {
  const r = b.getBoundingClientRect();
  return r.width >= 44 && r.height >= 44 && b.scrollWidth <= b.clientWidth + 1 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
}));

for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }, { width: 568, height: 320 }]) {
  const where = `${size.width} x ${size.height}`;

  test(`at ${where}, one tap on Resign only asks, and after a few seconds it is Resign again`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await openBefore(page, lose, seven, 9);
    await expect(resign(page)).toHaveAccessibleName('Resign');
    const box = await resign(page).boundingBox();
    expect(await roomy(page)).toEqual([true, true]);
    await btn(page, 'Resign').tap();
    await expect(resign(page)).toHaveAccessibleName('Tap again to resign');
    await expect.poll(() => said(page)).toContain('Tap again to resign. That ends the run.');
    expect(await resign(page).boundingBox(), 'it does not move or change size').toEqual(box);
    expect(await roomy(page)).toEqual([true, true]);
    await expect(resign(page)).toHaveAccessibleName('Resign', { timeout: 4500 });
    await page.waitForTimeout(200);
    await resign(page).tap(); // a new first tap: it asks again
    await expect(resign(page)).toHaveAccessibleName('Tap again to resign');
    await at(page, 'run-board');
    expect((await stored(page))?.current).toMatchObject({ round: 7 });
    expect(errors).toEqual([]);
  });

  test(`at ${where}, two taps end the run as a loss, on the run end screen with the best round`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await openBefore(page, lose, seven, 3);
    await resign(page).tap();
    await pause(page); // a second tap sooner than this counts as part of the first
    await resign(page).tap();
    await at(page, 'run-end');
    await expect(headline(page)).toHaveAccessibleName('Fell at seven');
    await expect(page.getByText('Best: seven')).toBeVisible();
    await expect(page.locator('.result-note')).toContainText('Score 26. You resigned, with');
    expect(await stored(page)).toEqual({ current: null, best: 7 });
    await pause(page);
    await btn(page, 'New run').tap();
    await at(page, 'run-start');
    expect(errors).toEqual([]);
  });
}

test('resigning keeps a higher best, and works after a reload in the middle of a round', async ({ page }) => {
  const errors = watchErrors(page);
  await openBefore(page, lose, seven, 9);
  await reloadPage(page); // opens today's poster
  await at(page, 'daily-poster');
  await openRound(page);
  await expect(page.getByText('Round seven')).toBeVisible();
  await resign(page).tap();
  await pause(page);
  await resign(page).tap();
  await at(page, 'run-end');
  await expect(page.getByText('Best: nine')).toBeVisible();
  expect(await stored(page)).toEqual({ current: null, best: 9 });
  await page.goBack(); // the run is over: Back does not bring its board again
  await expect(page.locator('html')).not.toHaveAttribute('data-screen', 'run-board');
  expect(errors).toEqual([]);
});
