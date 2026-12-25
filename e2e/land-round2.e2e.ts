import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, openPage, puzzleFor, readBoard, solveIt, square, watchErrors } from './helpers';
import { btn, DATE, GAMES, linkOf } from './beat';

// Land, poster to board, playtest round 2: turning the phone mid-flight, and taps on buttons not shown yet. Motion on.

const DAY = '2027-01-04T12:00:00'; // a Monday, "Four queens"
const layers = (page: Page) => page.locator('#app > div[aria-hidden]').count();
const running = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
const main = (page: Page) => page.locator('.actions .btn-main');
const pressPlay = (page: Page) => page.evaluate(() => {
  (document.querySelector('.actions .btn-main') as HTMLButtonElement).click();
  return document.querySelectorAll('#app > div[aria-hidden]').length;
});
/** Every board piece fully shown, at full size, inside its own square. */
const piecesOff = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.board .piece')].filter((e) => {
  const r = e.getBoundingClientRect(), s = e.closest('.sq')!.getBoundingClientRect();
  const path = e.querySelector('path');
  if (r.width < s.width * 0.5 || !path || getComputedStyle(path).visibility !== 'visible') return true;
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  if (cx < s.left || cx > s.right || cy < s.top || cy > s.bottom) return true;
  for (let n: Element | null = e; n && n !== document.body; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.99) return true;
  return false;
}).length);
/** The words and buttons of the board: none left see-through. */
const wordsFaded = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#app button:not(.sq), #app h1')].filter((e) => {
  for (let n: Element | null = e; n && n !== document.body; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.99) return true;
  return false;
}).length);

async function open(page: Page, where: 'daily' | 'beat' | 'dare') {
  if (where === 'daily') { await page.clock.setFixedTime(new Date(DAY)); await openPage(page, '/'); await expect(solveIt(page)).toBeVisible(); }
  else {
    await page.clock.setFixedTime(new Date(DATE));
    if (where === 'dare') await openPage(page, linkOf(GAMES.win, 24, 'Sam'));
    else { await openPage(page, '/'); await btn(page, 'Beat').tap(); }
  }
  await page.waitForTimeout(600);
}

/** The board as it is with no Land at all, at this size. */
async function boardAtRest(page: Page, where: 'daily' | 'beat' | 'dare', w: number, h: number) {
  const ctx = await page.context().browser()!.newContext({ viewport: { width: w, height: h }, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  await open(p, where);
  await main(p).click();
  await expect(p.locator('.board')).toBeVisible();
  await p.waitForTimeout(300);
  const out = { board: await readBoard(p), box: await p.locator('.board').boundingBox() };
  await ctx.close();
  return out;
}

const turns = [[[390, 844], [844, 390]], [[844, 390], [390, 844]], [[390, 844], [390, 760]], [[320, 568], [568, 320]]] as const;
for (const [[w0, h0], [w1, h1]] of turns) for (const at of [40, 200, 450]) for (const where of ['daily', 'beat', 'dare'] as const) {
  // 390x844 to 390x760 changes the height only, but the board moves up 48 px, so Land ends then too.
  test(`${where}: ${w0}x${h0} to ${w1}x${h1} at ${at} ms ends Land at once, the board is right, the next tap works`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: w0, height: h0 });
    await open(page, where);
    expect(await pressPlay(page)).toBe(1);
    await page.waitForTimeout(at);
    const stillOn = await layers(page);
    await page.setViewportSize({ width: w1, height: h1 });
    await page.waitForTimeout(80); // a frame or two (a change of height is judged once the screen has fitted itself)
    if (stillOn) {
      expect(await layers(page), 'layer gone at once').toBe(0);
      expect(await running(page), 'no animation left').toBe(0);
    }
    await expect.poll(() => layers(page)).toBe(0);
    await expect.poll(() => running(page)).toBe(0);
    expect(await piecesOff(page), 'pieces shown, in their squares').toBe(0);
    expect(await wordsFaded(page), 'words and buttons shown').toBe(0);
    await expect(headline(page)).toBeFocused();
    const rest = await boardAtRest(page, where, w1, h1);
    expect(await readBoard(page)).toBe(rest.board);
    const box = (await page.locator('.board').boundingBox())!;
    expect(Math.abs(box.x - rest.box!.x) + Math.abs(box.y - rest.box!.y) + Math.abs(box.width - rest.box!.width)).toBeLessThan(2);
    // The next tap: a piece of mine that can move (the puzzle's piece on a Daily, a pawn otherwise).
    const mine = where === 'daily' ? square(page, puzzleFor(2027, 1, 4).from) : page.getByRole('button', { name: /^[a-h]2, your/ }).first();
    await mine.tap();
    await expect(mine).toHaveAttribute('aria-pressed', 'true');
    expect(errors).toEqual([]);
  });
}

/** Each flying copy, in its last frame, against the board pieces it stands in for: how many land off their squares. */
const landsOff = (page: Page) => page.evaluate(() => {
  const L = document.querySelector('#app > div[aria-hidden]');
  if (!L) return -1;
  const anims = document.getAnimations();
  anims.forEach((a) => { a.pause(); a.currentTime = Number(a.effect!.getComputedTiming().endTime) - 1; });
  const hidden = [...document.querySelectorAll('.board .piece path')].filter((p) => getComputedStyle(p).visibility === 'hidden').map((p) => p.closest('.sq')!.getBoundingClientRect());
  const ends = [...L.lastElementChild!.children].filter((g) => g.tagName === 'g' && Number(getComputedStyle(g).opacity) > 0.5).map((g) => { const r = g.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] as const; });
  const off = ends.filter(([x, y]) => !hidden.some((s) => x >= s.left && x <= s.right && y >= s.top && y <= s.bottom)).length;
  anims.forEach((a) => a.play());
  return ends.length && hidden.length ? off : -1;
});

for (const where of ['daily', 'beat'] as const) test(`${where}: a change of height only that leaves the board where it is (320x568 to 320x500): Land carries on and lands every piece on its square`, async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, where);
  expect(await pressPlay(page)).toBe(1);
  const before = await page.locator('.board').boundingBox();
  await page.waitForTimeout(100);
  await page.setViewportSize({ width: 320, height: 500 });
  await page.waitForTimeout(80);
  expect(await layers(page), 'still flying').toBe(1);
  expect(await page.locator('.board').boundingBox()).toEqual(before);
  expect(await landsOff(page), 'every piece lands on its square').toBe(0);
  await expect.poll(() => layers(page)).toBe(0);
  await expect.poll(() => running(page)).toBe(0);
  expect(await piecesOff(page)).toBe(0);
  expect(await wordsFaded(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('turning the phone twice during Land, then back: nothing left over, and the board takes a move', async ({ page }) => {
  const p = puzzleFor(2027, 1, 4);
  await open(page, 'daily');
  await pressPlay(page);
  await page.waitForTimeout(100);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(30);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => layers(page)).toBe(0);
  expect(await piecesOff(page)).toBe(0);
  await square(page, p.from).tap();
  await square(page, p.to).tap();
  await expectScreen(page, 'daily-finish');
});

test('a turn after Land has ended changes nothing and starts nothing', async ({ page }) => {
  await open(page, 'daily');
  await pressPlay(page);
  await expect.poll(() => layers(page)).toBe(0);
  await expect.poll(() => running(page)).toBe(0);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(100);
  expect(await layers(page)).toBe(0);
  expect(await piecesOff(page)).toBe(0);
});

test('Land still plays to the end when nothing is resized', async ({ page }) => {
  await open(page, 'daily');
  await pressPlay(page);
  await page.waitForTimeout(300);
  expect(await layers(page), 'not cut short by its own changes').toBe(1);
});

// Item 3: the board's buttons fade in at about 380 ms; before that they are see-through but take taps, as at rest.
for (const motion of ['no-preference', 'reduce'] as const) {
  test(`Beat (${motion}): a tap on Poster before it shows goes back to the poster, once`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await open(page, 'beat');
    await pressPlay(page);
    const b = (await btn(page, 'Poster').boundingBox())!;
    await page.waitForTimeout(100);
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await expectScreen(page, 'beat-poster');
    await page.waitForTimeout(700);
    await expectScreen(page, 'beat-poster');
    expect(await layers(page)).toBe(0);
  });

  test(`Beat (${motion}): a quick second tap on the play button does not bounce back to the poster`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await open(page, 'beat');
    const b = (await main(page).boundingBox())!;
    // The board's Poster button sits right under the poster's play button.
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(250);
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(800);
    await expectScreen(page, 'beat-board');
  });
}
