import { test, expect, type Page } from '@playwright/test';
import { btn } from './beat';
import { headline, reloadPage, square, watchErrors } from './helpers';
import { at, openBefore, openRound, pause, PLAY, ROUNDS, stored } from './run';

// Step 9b playtest: Resign between its two taps, while the window turns, reloads or is left; and The Run by keyboard only.

const { lose, win } = ROUNDS;
const seven = { round: 7, score: 26 };
const resign = (page: Page) => page.locator('.frame > .actions .resign');
const focused = (page: Page) => page.evaluate(() => { const e = document.activeElement!; return `${e.tagName}:${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim()}`; });

for (const [from, to] of [
  [{ width: 390, height: 844 }, { width: 844, height: 390 }],
  [{ width: 844, height: 390 }, { width: 390, height: 844 }],
  [{ width: 1638, height: 900 }, { width: 1639, height: 900 }],
  [{ width: 1000, height: 909 }, { width: 1000, height: 910 }],
] as const) {
  test(`Resign asked at ${from.width} x ${from.height} still ends the run after turning to ${to.width} x ${to.height}`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(from);
    await openBefore(page, lose, seven, 9);
    await resign(page).tap();
    await page.setViewportSize(to);
    await expect(resign(page)).toHaveAccessibleName('Tap again to resign');
    await pause(page);
    await resign(page).tap();
    await at(page, 'run-end');
    expect(await stored(page)).toEqual({ current: null, best: 9 });
    expect(errors).toEqual([]);
  });
}

test('a reload, Leave for now or Back between the two taps forgets the first', async ({ page }) => {
  await openBefore(page, lose, seven, 9);
  await resign(page).tap();
  await reloadPage(page);
  await openRound(page);
  await expect(resign(page)).toHaveAccessibleName('Resign');
  await resign(page).tap();
  await pause(page);
  await btn(page, 'Leave for now').tap();
  await at(page, 'run-round');
  await pause(page);
  await btn(page, PLAY).tap();
  await at(page, 'run-board');
  await expect(resign(page)).toHaveAccessibleName('Resign');
  await resign(page).tap();
  await page.goBack();
  await at(page, 'run-round');
  expect((await stored(page))?.current).toMatchObject({ round: 7 });
});

test('a double tap on Resign does not end the run', async ({ page }) => {
  await openBefore(page, lose, seven, 9);
  await resign(page).tap();
  await resign(page).tap();
  await page.waitForTimeout(300);
  await at(page, 'run-board');
  expect((await stored(page))?.current).toMatchObject({ round: 7 });
});

for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test(`at ${size.width} x ${size.height}, by keyboard only: win a round, Take one, then resign`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await openBefore(page, win);
    const [f, t] = win.last;
    await square(page, f).focus();
    await page.keyboard.press('Enter');
    await square(page, t).focus();
    await page.keyboard.press('Enter');
    await at(page, 'run-pick');
    const order: string[] = [];
    for (let i = 0; i < 4; i++) { await page.keyboard.press('Tab'); order.push(await focused(page)); }
    expect(order).toEqual([expect.stringMatching(/^BUTTON:Take the /), expect.stringMatching(/^BUTTON:Take the /), expect.stringMatching(/^BUTTON:Take the /), 'BUTTON:Take none, score double']);
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter'); // takes the third piece
    await at(page, 'run-round');
    let found = false;
    for (let i = 0; i < 20 && !found; i++) { await page.keyboard.press('Tab'); found = /^BUTTON:(Play round|Carry on)/.test(await focused(page)); }
    expect(found).toBe(true);
    await page.keyboard.press('Enter');
    await at(page, 'run-board');
    found = false;
    for (let i = 0; i < 90 && !found; i++) { await page.keyboard.press('Tab'); found = (await focused(page)).startsWith('BUTTON:Resign'); }
    expect(found).toBe(true);
    await page.keyboard.press('Enter');
    await expect(resign(page)).toHaveAccessibleName('Tap again to resign');
    await expect(resign(page)).toBeFocused();
    await pause(page);
    await page.keyboard.press('Space');
    await at(page, 'run-end');
    await expect(headline(page)).toHaveAccessibleName('Fell at five');
    expect(errors).toEqual([]);
  });
}
