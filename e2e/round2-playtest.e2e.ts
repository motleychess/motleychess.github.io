import { test, expect, type Page } from '@playwright/test';
import { allMoves, parse } from '../kit/src/chess.js';
import { expectScreen, headline, loaded, matesOnScreen, openOn, openPage, puzzleFor, readBoard, readyToFinish, reloadPage, seeResult, solveIt, tapMove, watchErrors } from './helpers';
import { btn, GAMES, linkOf, move, replied, resume } from './beat';
import { at, openRound, record, ROUNDS, savedRun, start, stored } from './run';

// Round 2 playtest of Land, 26 Dec: the mate wait keeps an ended Beat game or Run until its result has shown (492ea4c),
// the longer loss and the one-step colours (2b0989f), and the loading screen's message below the tiles (246dcce, 2b0989f).

const screen = (page: Page) => page.evaluate(() => document.documentElement.dataset.screen ?? '');
const layers = (page: Page) => page.locator('#app > div[aria-hidden]').count();
const running = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
const blocked = () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('no', 'SecurityError'); } }); };
/** Every write to local storage fails once window.full is set, as on a full phone. */
const full = () => {
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k: string, v: string) { if ((window as unknown as { full?: boolean }).full) throw new DOMException('full', 'QuotaExceededError'); set.call(this, k, v); };
};
async function clean(page: Page) {
  await expect.poll(() => layers(page), { timeout: 3000 }).toBe(0);
  await expect.poll(() => running(page), { timeout: 3000 }).toBe(0);
}
/** Beat, one move before the end; plays it and waits until the game has ended but its result has not yet shown. */
async function beatWait(page: Page, kind: keyof typeof GAMES, dare?: { name: string; moves: number }) {
  await resume(page, GAMES[kind], dare);
  await move(page, GAMES[kind].last);
  if (kind === 'lose') await expect(headline(page)).toHaveText(/Checkmate/, { timeout: 4000 }); // their reply is the mate
  else await page.waitForTimeout(150);
  expect(await screen(page)).toMatch(/^beat-(board|check)$/);
}
/** The Run lost by their mate, in the wait before the result. */
async function runWait(page: Page) {
  await start(page, record(savedRun(ROUNDS.lose)));
  await openRound(page);
  await move(page, ROUNDS.lose.last);
  await expect(headline(page)).toHaveText(/Checkmate/, { timeout: 4000 });
}
/** Screens met pressing Back (or Forward) up to n times, stopping at the Daily. */
async function walk(page: Page, go: 'goBack' | 'goForward', n: number) {
  const seen: string[] = [];
  for (let i = 0; i < n; i++) {
    await page[go]();
    await page.waitForTimeout(400);
    seen.push(await screen(page));
    if (seen.at(-1) === 'daily-poster') break;
  }
  return seen;
}

// ---- 1. The ended game or run waits for its result ----

test('Beat: after the result has shown, New deal and Play start a new game at move 1, and Back to the result does not repeat it', async ({ page }) => {
  await resume(page, GAMES.win);
  await move(page, GAMES.win.last);
  await at(page, 'beat-won');
  await btn(page, 'New deal').tap();
  await at(page, 'beat-poster');
  await btn(page, /^Play/).tap();
  await at(page, 'beat-board');
  await expect(headline(page)).toHaveText(/Your\s*move/);
  const m = (allMoves(parse(await readBoard(page)), true) as number[][])[0]!;
  await move(page, m);
  await replied(page);
  // The record holds the new game, not the finished one.
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('motley')!).beat.game);
  expect(saved.end).toBeUndefined();
  expect(saved.game.line).toHaveLength(2);
  expect(saved.deal.armies).not.toBe(GAMES.win.armies);
});

test('Beat: after a loss has shown, Same deal starts the same deal again, not the result', async ({ page }) => {
  await resume(page, GAMES.lose);
  await move(page, GAMES.lose.last);
  await at(page, 'beat-lost');
  await btn(page, 'Same deal').tap();
  await at(page, 'beat-board');
  await expect(headline(page)).toHaveText(/Your\s*move/);
  await expect(btn(page, 'Undo')).toBeVisible();
});

test('Beat: Back in the wait, Play on the same poster shows the unseen result, and the next Play is a new game', async ({ page }) => {
  await beatWait(page, 'win');
  await page.goBack();
  await at(page, 'beat-poster');
  await btn(page, /^Play/).tap();
  await at(page, 'beat-won');
  await expect(headline(page)).toHaveAccessibleName(/Won in 2/);
  await page.goBack();
  await at(page, 'beat-poster');
  await page.waitForTimeout(450); // longer than a double tap
  await btn(page, /^Play/).tap();
  await at(page, 'beat-board');
  await expect(btn(page, 'Undo')).toBeVisible();
});

test('a dare with storage blocked: Back then Forward in the wait shows the result', async ({ page }) => {
  // A blocked store holds nothing, so the game is the dare of the winning deal, played from its first move.
  const errors = watchErrors(page);
  await page.addInitScript(blocked);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00'));
  await openPage(page, linkOf(GAMES.win, 24, 'Sam'));
  await btn(page, 'Take the dare').tap();
  await at(page, /beat-(board|check)/);
  const [a, b] = GAMES.win.line as [number, number];
  await move(page, [a >> 6, a & 63]);
  await replied(page);
  expect(parse(await readBoard(page))[b & 63]).toBe(parse(startOfWin())[b >> 6]);
  await move(page, GAMES.win.last);
  await page.waitForTimeout(150);
  await page.goBack();
  await at(page, 'dare-open');
  await page.goForward();
  await at(page, 'dare-won');
  expect(errors).toEqual([]);
});
const startOfWin = () => GAMES.win.armies.slice(0, 16) + '.'.repeat(32) + GAMES.win.armies.slice(16).toUpperCase();

test('Beat: Back then Forward in the wait with storage full shows "Won in 2"', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(full);
  await resume(page, GAMES.win);
  await page.evaluate(() => { (window as unknown as { full: boolean }).full = true; });
  await move(page, GAMES.win.last);
  await page.waitForTimeout(150);
  await page.goBack();
  await page.goForward();
  await at(page, 'beat-won');
  expect(errors).toEqual([]);
});

for (const kind of ['stalemate', 'repetition', 'fifty'] as const) {
  test(`Beat: a draw by ${kind}, Back then Forward in the wait, shows "Nobody wins"`, async ({ page }) => {
    await beatWait(page, kind);
    await page.goBack();
    await page.goForward();
    await at(page, 'beat-draw');
    await expect(headline(page)).toHaveAccessibleName(/Nobody wins/);
  });
}
test('a dare drawn: Back in the wait, then Take the dare, shows the draw, not the dare again', async ({ page }) => {
  await beatWait(page, 'stalemate', { name: 'Sam', moves: 60 });
  await page.goBack();
  await at(page, 'dare-open');
  await btn(page, 'Take the dare').tap();
  await at(page, 'beat-draw');
});

test('a dare lost by mate: Back and Forward in the wait show the loss; Back and Forward after it keep it', async ({ page }) => {
  await beatWait(page, 'lose', { name: 'Sam', moves: 60 });
  await page.goBack();
  await at(page, 'dare-open');
  await page.goForward();
  await at(page, 'beat-lost');
  await page.goBack();
  await at(page, 'dare-open');
  await page.goForward();
  await at(page, 'beat-lost');
  await expect(btn(page, 'Try again')).toBeVisible();
});

test('Beat: a reload on the result itself opens the Daily, and the Beat tab offers no Carry on and no result', async ({ page }) => {
  await resume(page, GAMES.win);
  await move(page, GAMES.win.last);
  await at(page, 'beat-won');
  await reloadPage(page);
  await at(page, 'daily-poster');
  await btn(page, 'Beat').tap();
  await at(page, 'beat-poster');
  await expect(btn(page, 'Carry on')).toHaveCount(0);
  await btn(page, /^Play/).tap();
  await at(page, 'beat-board');
});

// Bug found: the fix keeps an ended Beat game until its result shows, and the Run's result survives a reload or a change of
// tab in the wait. Beat's does not: Back in the wait and Play on the same poster shows "Won in 2", but a reload, or Daily
// then Beat, opens today's deal instead and the result never shows, though the record still holds it.
for (const how of ['reload', 'tabs'] as const) {
  test(`Beat: ${how === 'reload' ? 'a reload in the wait' : 'Back in the wait, then Daily and Beat'}, then the Beat tab and Play show "Won in 2" before any new game`, async ({ page }) => {
    await beatWait(page, 'win');
    if (how === 'reload') await reloadPage(page);
    else { await page.goBack(); await at(page, 'beat-poster'); await page.waitForTimeout(450); await btn(page, 'Daily').tap(); await at(page, 'daily-poster'); }
    await page.waitForTimeout(450);
    await btn(page, 'Beat').tap();
    await at(page, 'beat-poster');
    await page.waitForTimeout(450);
    await btn(page, /^(Play|Carry on)/).tap();
    await at(page, /beat-(won|board)/);
    expect(await screen(page)).toBe('beat-won');
  });
}

test('Beat: no loop. After Back, Forward, Back in the wait, Back walks out to the Daily and Forward walks back without bouncing', async ({ page }) => {
  await beatWait(page, 'win');
  const length = await page.evaluate(() => history.length);
  for (const go of ['goBack', 'goForward', 'goBack', 'goForward'] as const) { await page[go](); await page.waitForTimeout(250); }
  await at(page, 'beat-won');
  expect(await page.evaluate(() => history.length)).toBe(length);
  const back = await walk(page, 'goBack', 5);
  expect(back).toEqual(['beat-poster', 'daily-poster']);
  const fwd = await walk(page, 'goForward', 3);
  expect(fwd).toEqual(['beat-poster', 'beat-won', 'beat-won']); // the last press has nowhere to go
});

test('The Run: after "Fell at five" has shown, New run and the Run tab deal round one of a new run', async ({ page }) => {
  await runWait(page);
  await at(page, 'run-end');
  await expect(headline(page)).toHaveAccessibleName(/Fell at five/);
  await btn(page, 'New run').tap();
  await at(page, /run-(start|round)/);
  await expect(btn(page, /^Start the run/)).toBeVisible();
  const fresh = (await stored(page))!.current!;
  expect(fresh.round).toBe(1);
  expect(fresh.seed).not.toBe(ROUNDS.lose.seed);
  await btn(page, 'Daily').tap();
  await btn(page, 'Run').tap();
  await expect(btn(page, /^Start the run/)).toBeVisible();
});

test('The Run: a reload on "Fell at five" itself, then the Run tab, deals a new run', async ({ page }) => {
  await runWait(page);
  await at(page, 'run-end');
  await page.waitForTimeout(300);
  await reloadPage(page);
  await btn(page, 'Run').tap();
  await at(page, /run-(start|round)/);
  await expect(btn(page, /^Start the run/)).toBeVisible();
});

test('The Run: reload in the wait, then Beat, then Run still shows "Fell at five" once, then a new run', async ({ page }) => {
  await runWait(page);
  await reloadPage(page);
  await btn(page, 'Beat').tap();
  await at(page, 'beat-poster');
  await btn(page, 'Run').tap();
  await at(page, 'run-end');
  await expect(headline(page)).toHaveAccessibleName(/Fell at five/);
  await page.goBack();
  await at(page, 'beat-poster');
  await page.waitForTimeout(450);
  await btn(page, 'Run').tap();
  await at(page, /run-(start|round)/);
});

for (const [kind, how] of [['stalemate', 'goBack'], ['repetition', 'reload'], ['fifty', 'goBack']] as const) {
  test(`The Run drawn by ${kind}: ${how} in the wait still shows the end of the run`, async ({ page }) => {
    await start(page, record(savedRun(ROUNDS[kind])));
    await openRound(page);
    await move(page, ROUNDS[kind].last);
    await expect(headline(page)).toHaveText(/Nobody\s*wins/, { timeout: 4000 }); // after their reply, for fifty moves
    expect(await screen(page)).toBe('run-board');
    if (how === 'goBack') await page.goBack(); else { await reloadPage(page); await btn(page, 'Run').tap(); }
    await at(page, 'run-end');
    await expect(headline(page)).toHaveAccessibleName(/^Fell at/);
  });
}

test('The Run with storage full: Back in the wait still shows "Fell at five"', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(full);
  await start(page, record(savedRun(ROUNDS.lose)));
  await openRound(page);
  await page.evaluate(() => { (window as unknown as { full: boolean }).full = true; });
  await move(page, ROUNDS.lose.last);
  await expect(headline(page)).toHaveText(/Checkmate/, { timeout: 4000 });
  await page.goBack();
  await at(page, 'run-end');
  await expect(headline(page)).toHaveAccessibleName(/Fell at five/);
  expect(errors).toEqual([]);
});

test('The Run: no loop. Back in the wait, then Back walks out to the Daily, and Forward does not revive the run', async ({ page }) => {
  await runWait(page);
  await page.goBack();
  await at(page, 'run-end');
  expect(await walk(page, 'goBack', 4)).toEqual(['daily-poster']);
  const fwd = await walk(page, 'goForward', 3);
  expect(fwd).not.toContain('run-board');
  expect(fwd.filter((s) => s === 'run-end').length).toBeLessThanOrEqual(1);
});

test('the Daily is unaffected: solved, Back in the wait, Forward shows "First try", and a reload keeps the day solved', async ({ page }) => {
  await openOn(page, '2027-01-04T12:00:00');
  await solveIt(page).tap();
  const p = puzzleFor(2027, 1, 4);
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
  const [f, t] = (await matesOnScreen(page))[0]!;
  await tapMove(page, f, t);
  await page.waitForTimeout(150);
  await page.goBack();
  await at(page, 'daily-poster');
  await page.goForward();
  await at(page, 'daily-solved');
  await reloadPage(page);
  await expect(seeResult(page)).toBeVisible();
});

// ---- 2. Land: the longer loss ----

test('a Beat loss with motion: a touch on Same deal late in the longer Land (650 ms) still counts', async ({ page }) => {
  await resume(page, GAMES.lose, undefined, 'no-preference');
  await page.waitForTimeout(900);
  await move(page, GAMES.lose.last);
  await expect.poll(() => layers(page), { timeout: 4000, intervals: [5] }).toBe(1);
  await page.waitForTimeout(600); // past the old 0.65 s, inside the new 0.76 s
  const b = (await btn(page, 'Same deal').boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await at(page, 'beat-board');
  await clean(page);
});

test('a Beat loss with motion: a touch at once ends it early on the result, and nothing is left', async ({ page }) => {
  const errors = watchErrors(page);
  await resume(page, GAMES.lose, undefined, 'no-preference');
  await page.waitForTimeout(900);
  await move(page, GAMES.lose.last);
  await expect.poll(() => layers(page), { timeout: 4000, intervals: [5] }).toBe(1);
  await page.touchscreen.tap(195, 300); // on the poster, not a button
  await at(page, 'beat-lost');
  await clean(page);
  // The page's own colour is the loss colour, not one caught half way.
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('.frame') ?? document.body).backgroundColor);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.frame') ?? document.body).backgroundColor)).toBe(bg);
  expect(errors).toEqual([]);
});

test('a Run loss with motion: Land runs to "Fell at five" and leaves nothing; with reduced motion there is no layer at all', async ({ page }) => {
  for (const motion of ['no-preference', 'reduce'] as const) {
    await page.evaluate(() => localStorage.clear()).catch(() => {});
    await start(page, record(savedRun(ROUNDS.lose)), motion);
    await openRound(page);
    await page.waitForTimeout(900);
    let most = 0;
    const watch = setInterval(() => { void layers(page).then((n) => { most = Math.max(most, n); }).catch(() => {}); }, 15);
    await move(page, ROUNDS.lose.last);
    await at(page, 'run-end');
    await page.waitForTimeout(1200);
    clearInterval(watch);
    await clean(page);
    expect(most, motion).toBe(motion === 'reduce' ? 0 : 1);
  }
});

test('a Beat loss with motion: Back in the middle of the longer Land leaves no layer', async ({ page }) => {
  await resume(page, GAMES.lose, undefined, 'no-preference');
  await page.waitForTimeout(900);
  await move(page, GAMES.lose.last);
  await expect.poll(() => layers(page), { timeout: 4000, intervals: [5] }).toBe(1);
  await page.waitForTimeout(500);
  await page.goBack();
  await clean(page);
  await page.waitForTimeout(500);
  expect(await layers(page)).toBe(0);
});

// ---- 3. Loading ----

const SCRIPT = '**/assets/index-*.js';
const SLOW = 'Still dealing. Your connection is slow.';
/** The tiles' layout boxes (not their motion) at every frame, from now until the loading screen goes. */
const watchTiles = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { boxes: string[] };
  w.boxes = [];
  const tick = () => {
    const tiles = [...document.querySelectorAll<HTMLElement>('#loading .t')];
    if (!tiles.length) return;
    const key = tiles.map((t) => `${t.offsetLeft},${t.offsetTop},${t.offsetWidth},${t.offsetHeight}`).join(' ');
    if (w.boxes.at(-1) !== key) w.boxes.push(key);
    requestAnimationFrame(tick);
  };
  tick();
});
const tileBoxes = (page: Page) => page.evaluate(() => (window as unknown as { boxes: string[] }).boxes);

for (const [width, height] of [[390, 844], [320, 568], [844, 390]] as const) {
  test(`loading at ${width} x ${height}: the slow line, then the deal arrives: the tiles never move, and the first screen comes`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    let send = () => {};
    const held = new Promise<void>((go) => { send = go; });
    await page.route(SCRIPT, async (r) => { await held; await r.continue(); });
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.getByText(SLOW)).toBeVisible({ timeout: 12_000 });
    await page.waitForTimeout(300);
    await watchTiles(page);
    send();
    await loaded(page);
    await expect(headline(page)).toBeVisible();
    expect(await tileBoxes(page)).toHaveLength(1);
  });
}

test('loading: the failure, Try again, then the deal arrives', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let fail = true;
  await page.route(SCRIPT, (r) => (fail ? r.abort() : r.continue()));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).tap();
  await loaded(page);
  await expect(headline(page)).toBeVisible();
  await expectScreen(page, 'daily-poster');
  expect(errors).toEqual([]);
});

test('loading: the failure, Try again into a slow connection: the slow line comes again below the tiles, then the deal arrives', async ({ page }) => {
  test.setTimeout(60_000);
  let mode: 'fail' | 'hold' = 'fail', send = () => {};
  const held = new Promise<void>((go) => { send = go; });
  await page.route(SCRIPT, async (r) => { if (mode === 'fail') return r.abort(); await held; await r.continue(); });
  await page.goto('/');
  const again = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(again).toBeVisible();
  mode = 'hold';
  await again.tap();
  await expect(page.getByText(SLOW)).toBeVisible({ timeout: 14_000 });
  const b = await page.evaluate(() => ({ say: document.querySelector('#loading .say')!.getBoundingClientRect().top, art: Math.max(...[...document.querySelectorAll('#loading .t')].map((t) => t.getBoundingClientRect().bottom)) }));
  expect(b.art).toBeLessThanOrEqual(b.say + 0.5);
  await watchTiles(page);
  send();
  await loaded(page);
  await expect(headline(page)).toBeVisible();
  expect(await tileBoxes(page)).toHaveLength(1);
});

test('loading: Try again tapped twice quickly loads once', async ({ page }) => {
  let fail = true, asked = 0;
  await page.route(SCRIPT, (r) => { asked++; return fail ? r.abort() : r.continue(); });
  await page.goto('/');
  const again = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(again).toBeVisible();
  fail = false;
  asked = 0;
  const box = (await again.boundingBox())!;
  await page.touchscreen.tap(box.x + 20, box.y + 20);
  await page.touchscreen.tap(box.x + 20, box.y + 20).catch(() => {});
  await loaded(page);
  await expect(headline(page)).toBeVisible();
  await expect(page.locator('h1')).toHaveCount(1);
  expect(asked).toBeLessThanOrEqual(2);
});
