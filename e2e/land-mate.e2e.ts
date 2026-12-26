import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, matesOnScreen, openPage, puzzleFor, readyToFinish, tapMove, watchErrors } from './helpers';
import { btn, GAMES, move, resume, type Fix } from './beat';
import { openRound, record, ROUNDS, savedRun, start } from './run';

// Land, checkmate to result (src/land.ts growToResult, ui/to-result.ts, SPEC Transitions). Motion on, except where said.

const layers = (page: Page) => page.locator('#app > div[aria-hidden]').count();
// Notes when the layer comes and goes, how long what starts with it lasts, and whether the king ever tipped on the board.
const watch = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { log: { pressed?: number; layer?: number; gone?: number; ms?: number; tipped: boolean; screen?: string } };
  w.log = { tipped: false };
  new MutationObserver(() => {
    const L = document.querySelector('#app > div[aria-hidden]');
    if (L && w.log.layer === undefined) {
      w.log.layer = performance.now();
      w.log.screen = document.documentElement.dataset.screen;
      w.log.ms = Math.max(0, ...document.getAnimations().map((a) => Number(a.effect!.getComputedTiming().endTime) - Number(a.currentTime ?? 0)));
    }
    if (!L && w.log.layer !== undefined && w.log.gone === undefined) w.log.gone = performance.now();
    if (document.querySelector('.board .piece-fallen')) w.log.tipped = true;
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  addEventListener('pointerdown', () => { w.log.pressed ??= performance.now(); }, true);
});
const log = (page: Page) => page.evaluate(() => (window as unknown as { log: { pressed?: number; layer?: number; gone?: number; ms?: number; tipped: boolean; screen?: string } }).log);
// Every result part fully shown, and nothing see-through or moved.
const settled = (page: Page) => page.evaluate(() => {
  const parts = [...document.querySelectorAll('[data-land], .date-row, .headline, .result-note, .actions')];
  return document.getAnimations().length === 0 && parts.every((e) => getComputedStyle(e).visibility === 'visible' && getComputedStyle(e).opacity === '1');
});

async function mateIn(page: Page, fix: Fix) {
  await resume(page, fix, undefined, 'no-preference');
  await page.waitForTimeout(900); // poster to board has ended
  await watch(page);
  await move(page, fix.last);
}

for (const [kind, screen] of [['win', 'beat-won'], ['lose', 'beat-lost']] as const) test(`a ${kind} by mate: 450 ms after it lands the pieces grow into ${screen}, in about 0.65 s, and no layer stays`, async ({ page }) => {
  const errors = watchErrors(page);
  await mateIn(page, GAMES[kind]);
  await expectScreen(page, screen);
  await expect(headline(page)).toBeFocused(); // at the change of screen, not at the end
  await expect.poll(async () => (await log(page)).gone, { timeout: 3000 }).toBeDefined();
  const l = await log(page);
  expect(l.screen).toBe(screen); // the layer comes with the result, in the same task
  expect(l.tipped, 'the king falls once, with Land, not on the board first').toBe(false);
  expect(l.ms).toBeGreaterThan(550);
  expect(l.ms).toBeLessThan(900);
  if (kind === 'win') { // the player's own move: the press, its slide of 160 ms, then 450 ms
    expect(l.layer! - l.pressed!).toBeGreaterThan(560);
    expect(l.layer! - l.pressed!).toBeLessThan(900);
  }
  expect(await layers(page)).toBe(0);
  expect(await settled(page)).toBe(true);
  expect(errors).toEqual([]);
});

test('the Daily solved: the mating piece grows into "First try"', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // to the last move at once
  await page.clock.setFixedTime(new Date('2027-01-04T12:00:00'));
  await openPage(page, '/');
  await btn(page, 'Solve it').tap();
  const p = puzzleFor(2027, 1, 4);
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
  const [from, to] = (await matesOnScreen(page))[0]!;
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await watch(page);
  await tapMove(page, from, to);
  await expectScreen(page, 'daily-solved');
  await expect.poll(async () => (await log(page)).gone, { timeout: 3000 }).toBeDefined();
  expect((await log(page)).screen).toBe('daily-solved');
  expect((await log(page)).tipped).toBe(false);
  expect(await settled(page)).toBe(true);
});

test('The Run lost by mate: the same, with their piece and your king', async ({ page }) => {
  const lose = ROUNDS.lose;
  await start(page, record(savedRun(lose)), 'no-preference');
  await openRound(page);
  await page.waitForTimeout(900);
  await watch(page);
  await move(page, lose.last);
  await expectScreen(page, 'run-end');
  await expect.poll(async () => (await log(page)).gone, { timeout: 3000 }).toBeDefined();
  expect((await log(page)).tipped).toBe(false);
  expect(await layers(page)).toBe(0);
});

test('a draw changes as before: no layer', async ({ page }) => {
  await mateIn(page, GAMES.stalemate);
  await expectScreen(page, 'beat-draw');
  await page.waitForTimeout(400);
  expect((await log(page)).layer).toBeUndefined();
});

test('with reduced motion: the king tips on the board, the result comes 600 ms later, plainly', async ({ page }) => {
  await resume(page, GAMES.win);
  await watch(page);
  await move(page, GAMES.win.last);
  await expect.poll(async () => (await log(page)).tipped).toBe(true);
  const tipped = await page.evaluate(() => performance.now());
  await expectScreen(page, 'beat-won');
  const shown = await page.evaluate(() => performance.now());
  expect(shown - tipped).toBeGreaterThan(450);
  expect((await log(page)).layer).toBeUndefined();
});

test('a tap during it ends it at once and presses the button on the result', async ({ page }) => {
  await mateIn(page, GAMES.win);
  await expect.poll(() => layers(page), { timeout: 3000 }).toBe(1);
  await page.waitForTimeout(100);
  await btn(page, 'New deal').tap();
  expect(await layers(page)).toBe(0);
  await expectScreen(page, 'beat-poster');
});

test('a key during it ends it and still counts', async ({ page }) => {
  await mateIn(page, GAMES.win);
  await expect.poll(() => layers(page), { timeout: 3000 }).toBe(1);
  await page.keyboard.press('Tab');
  expect(await layers(page)).toBe(0);
  expect(await settled(page)).toBe(true);
  await expect(page.locator('.actions button:focus')).toHaveCount(1);
});

test('Back in the middle leaves no layer, and then nothing comes back', async ({ page }) => {
  await mateIn(page, GAMES.win);
  await expect.poll(() => layers(page), { timeout: 3000 }).toBe(1);
  await page.goBack();
  await expect(page.locator('html')).not.toHaveAttribute('data-screen', 'beat-won');
  expect(await layers(page)).toBe(0);
  await page.waitForTimeout(900);
  expect(await layers(page)).toBe(0);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
});

test('leaving the board in the 450 ms wait: no result, no layer, no timer left', async ({ page }) => {
  await mateIn(page, GAMES.win);
  await page.waitForTimeout(300); // landed at 160 ms; the result would come at about 610
  expect(await layers(page)).toBe(0);
  await page.goBack(); // Poster waits for the result here; Back does not
  await expect(page.locator('html')).not.toHaveAttribute('data-screen', /beat-(board|check|won)/);
  const there = await page.evaluate(() => document.documentElement.dataset.screen);
  await page.waitForTimeout(1000);
  await expectScreen(page, there!);
  expect((await log(page)).layer).toBeUndefined();
});

test('a change of width ends it', async ({ page }) => {
  await mateIn(page, GAMES.win);
  await expect.poll(() => layers(page), { timeout: 3000 }).toBe(1);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => layers(page)).toBe(0);
  expect(await settled(page)).toBe(true);
});

for (const kind of ['win', 'lose'] as const) test(`held sideways, a ${kind} grows into the result too`, async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await mateIn(page, GAMES[kind]);
  await expectScreen(page, kind === 'win' ? 'beat-won' : 'beat-lost');
  await expect.poll(async () => (await log(page)).gone, { timeout: 3000 }).toBeDefined();
  expect((await log(page)).screen).toBe(kind === 'win' ? 'beat-won' : 'beat-lost');
  expect((await log(page)).tipped).toBe(false);
  expect(await settled(page)).toBe(true);
});
