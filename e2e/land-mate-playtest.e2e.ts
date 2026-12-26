import { test, expect, type Page } from '@playwright/test';
import { allMoves, parse } from '../kit/src/chess.js';
import {
  expectScreen, headline, lookAgain, matesOnScreen, openOn, openPage, puzzleFor, readBoard, readyToFinish, reloadPage,
  seeResult, solveIt, square, tapMove, watchErrors,
} from './helpers';
import { btn, DATE, GAMES, listen, move, resume, said, savedGame } from './beat';
import { at, openRound, pause, PLAY, record, ROUNDS, savedRun, start, stored } from './run';

// Playtest of Land, checkmate to result (src/ui/to-result.ts, growToResult), and of The Run's "Leave for now", which
// opens The Run's poster. Motion is on unless said. land-mate.e2e.ts has the main cases; these try to break them.

const layers = (page: Page) => page.locator('#app > div[aria-hidden]').count();
const running = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
const screen = (page: Page) => page.evaluate(() => document.documentElement.dataset.screen);
const blocked = () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('no', 'SecurityError'); } }); };
/** Every change of screen, layer count and focus, with the time since this was called. */
const track = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { tr: { ms: number; screen: string; layers: number; focus: string }[] };
  w.tr = [];
  const t0 = performance.now();
  let last = '';
  new MutationObserver(() => {
    const e = { ms: performance.now() - t0, screen: document.documentElement.dataset.screen ?? '', layers: document.querySelectorAll('#app > div[aria-hidden]').length, focus: document.activeElement?.tagName ?? '' };
    const key = `${e.screen} ${e.layers} ${e.focus}`;
    if (key !== last) { last = key; w.tr.push(e); }
  }).observe(document, { childList: true, subtree: true, attributes: true });
});
const trail = (page: Page) => page.evaluate(() => (window as unknown as { tr: { ms: number; screen: string; layers: number; focus: string }[] }).tr);
/** Nothing of Land is left: no layer, nothing moving. */
async function clean(page: Page) {
  await expect.poll(() => layers(page), { timeout: 3000 }).toBe(0);
  await expect.poll(() => running(page), { timeout: 3000 }).toBe(0);
}
/** Beat with this game saved, motion on, the poster to board Land over. */
async function beatBefore(page: Page, kind: keyof typeof GAMES, dare?: { name: string; moves: number }) {
  await resume(page, GAMES[kind], dare, 'no-preference');
  await page.waitForTimeout(900);
}
/** The Daily of 4 January at its finishing move, then motion on. */
async function dailyAtFinish(page: Page) {
  await openOn(page, '2027-01-04T12:00:00');
  await solveIt(page).tap();
  const p = puzzleFor(2027, 1, 4);
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}
async function mateDaily(page: Page) {
  const [f, t] = (await matesOnScreen(page))[0]!;
  await tapMove(page, f, t);
}

// ---- Checkmate to result ----

test('a double tap on the mating square: one result, one layer, and it goes', async ({ page }) => {
  const errors = watchErrors(page);
  await beatBefore(page, 'win');
  await track(page);
  await square(page, GAMES.win.last[0]!).tap();
  await square(page, GAMES.win.last[1]!).tap();
  await square(page, GAMES.win.last[1]!).tap();
  await expectScreen(page, 'beat-won');
  await clean(page);
  const t = await trail(page);
  expect(t.filter((e) => e.layers > 1)).toEqual([]);
  expect(t.filter((e) => e.screen === 'beat-won' && e.layers === 1)).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('started twice: a mate played while poster to board is still landing', async ({ page }) => {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript((v) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', v); }, savedGame(GAMES.win));
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  await page.waitForTimeout(500);
  await track(page);
  await btn(page, 'Carry on').tap();
  await move(page, GAMES.win.last);
  await expectScreen(page, 'beat-won');
  await clean(page);
  expect((await trail(page)).every((e) => e.layers <= 1)).toBe(true);
  expect(errors).toEqual([]);
});

test('by keyboard alone: the mate, a stray Enter in the wait, Land, and focus on the result headline', async ({ page }) => {
  await beatBefore(page, 'win');
  await track(page);
  await square(page, GAMES.win.last[0]!).focus();
  await page.keyboard.press('Enter');
  await square(page, GAMES.win.last[1]!).focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter'); // in the 450 ms wait
  await expectScreen(page, 'beat-won');
  await expect(headline(page)).toBeFocused();
  await clean(page);
  const first = (await trail(page)).find((e) => e.screen === 'beat-won')!;
  expect(first.layers).toBe(1); // the Enter in the wait did not end it before it began
  expect(first.focus).toBe('H1');
});

test('a real touch where a result button will be, during Land, presses it', async ({ page }) => {
  await beatBefore(page, 'win');
  await move(page, GAMES.win.last);
  await expect.poll(() => layers(page), { timeout: 3000, intervals: [10] }).toBe(1);
  const b = (await btn(page, 'New deal').boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await expectScreen(page, 'beat-poster');
  await clean(page);
});

test('two quick touches on Dare a friend during Land open the sheet once', async ({ page }) => {
  const errors = watchErrors(page);
  await beatBefore(page, 'win');
  await move(page, GAMES.win.last);
  await expect.poll(() => layers(page), { timeout: 3000, intervals: [10] }).toBe(1);
  const b = (await btn(page, 'Dare a friend').boundingBox())!;
  for (let i = 0; i < 2; i++) { await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(60); }
  await expectScreen(page, 'beat-won');
  await expect(page.locator('[role=dialog], dialog[open]')).toHaveCount(1);
  await clean(page);
  expect(errors).toEqual([]);
});

test('the Daily: Back in the 450 ms wait keeps the day solved and shows no result or layer later', async ({ page }) => {
  await dailyAtFinish(page);
  await mateDaily(page);
  await page.waitForTimeout(250);
  expect(await layers(page)).toBe(0);
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  await page.waitForTimeout(1000);
  await expectScreen(page, 'daily-poster');
  expect(await layers(page)).toBe(0);
  await expect(seeResult(page)).toBeVisible();
});

test('the Daily: Back in the middle of Land leaves nothing', async ({ page }) => {
  await dailyAtFinish(page);
  await mateDaily(page);
  await expect.poll(() => layers(page), { timeout: 3000, intervals: [10] }).toBe(1);
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  await clean(page);
  await page.waitForTimeout(800);
  expect(await layers(page)).toBe(0);
});

test('the Daily: Back then Forward in the wait opens the result, with no layer', async ({ page }) => {
  await dailyAtFinish(page);
  await mateDaily(page);
  await page.waitForTimeout(200);
  await page.goBack();
  await page.goForward();
  await expectScreen(page, 'daily-solved');
  await page.waitForTimeout(1000);
  await clean(page);
});

test('the Daily resumed after a reload at the last move grows into "First try"', async ({ page }) => {
  await dailyAtFinish(page);
  await reloadPage(page);
  await solveIt(page).tap();
  await expectScreen(page, 'daily-finish');
  await page.waitForTimeout(1000);
  await track(page);
  await mateDaily(page);
  await expectScreen(page, 'daily-solved');
  await clean(page);
  expect((await trail(page)).find((e) => e.screen === 'daily-solved')!.layers).toBe(1);
});

test('the Daily with storage blocked: Land runs and goes', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(blocked);
  await dailyAtFinish(page);
  await track(page);
  await mateDaily(page);
  await expectScreen(page, 'daily-solved');
  await clean(page);
  expect((await trail(page)).find((e) => e.screen === 'daily-solved')!.layers).toBe(1);
  expect(errors).toEqual([]);
});

test('the Daily: midnight passing during Land leaves the result and nothing else', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2027-01-04T23:59:58'));
  await openPage(page, '/');
  await solveIt(page).tap();
  const p = puzzleFor(2027, 1, 4);
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await mateDaily(page);
  await expect.poll(() => layers(page), { timeout: 3000, intervals: [10] }).toBe(1);
  await page.clock.setFixedTime(new Date('2027-01-05T00:00:01'));
  await lookAgain(page);
  await clean(page);
  await expectScreen(page, 'daily-solved');
});

test('Show me with motion grows into "Shown it"; Back during it leaves no layer and the poster says See result', async ({ page }) => {
  const p = puzzleFor(2027, 1, 4);
  const wrong = (allMoves(parse(p.board), true) as number[][]).find(([f, t]) => f !== p.from || t !== p.to)!;
  await openOn(page, '2027-01-04T12:00:00');
  await solveIt(page).tap();
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(400);
    await tapMove(page, wrong[0]!, wrong[1]!);
    await expectScreen(page, 'daily-wrong');
    await page.waitForTimeout(400);
    if (i < 2) await btn(page, 'Start again').tap();
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await track(page);
  await btn(page, 'Show me').tap();
  await expect.poll(() => layers(page), { timeout: 6000, intervals: [10] }).toBe(1);
  await expect(headline(page)).toHaveAccessibleName('Shown it');
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  await clean(page);
  await expect(seeResult(page)).toBeVisible();
});

test('a reload during Land: no layer, and the won game is over', async ({ page }) => {
  await beatBefore(page, 'win');
  await move(page, GAMES.win.last);
  await expect.poll(() => layers(page), { timeout: 3000, intervals: [10] }).toBe(1);
  await reloadPage(page);
  expect(await layers(page)).toBe(0);
  await btn(page, 'Beat').tap();
  await expectScreen(page, 'beat-poster');
  await expect(btn(page, 'Carry on')).toHaveCount(0);
});

test('a dare won changes plainly to "Dare won", which shows no mating piece', async ({ page }) => {
  const errors = watchErrors(page);
  await beatBefore(page, 'win', { name: 'Sam', moves: 24 });
  await track(page);
  await move(page, GAMES.win.last);
  await expectScreen(page, 'dare-won');
  await page.waitForTimeout(800);
  expect((await trail(page)).every((e) => e.layers === 0)).toBe(true);
  expect(errors).toEqual([]);
});

test('a dare lost by mate grows into the result', async ({ page }) => {
  const errors = watchErrors(page);
  await beatBefore(page, 'lose', { name: 'Sam', moves: 24 });
  await track(page);
  await move(page, GAMES.lose.last);
  await expectScreen(page, 'beat-lost');
  await clean(page);
  expect((await trail(page)).find((e) => e.screen === 'beat-lost')!.layers).toBe(1);
  expect(errors).toEqual([]);
});

test('turning the phone in the 450 ms wait: Land still comes, at the new size, and goes', async ({ page }) => {
  await beatBefore(page, 'win');
  await track(page);
  await move(page, GAMES.win.last);
  await page.waitForTimeout(250);
  await page.setViewportSize({ width: 844, height: 390 });
  await expectScreen(page, 'beat-won');
  await clean(page);
  const box = await page.locator('#app > div').first().boundingBox();
  expect(box!.width).toBeGreaterThan(390);
});

for (const kind of ['win', 'lose'] as const) test(`a ${kind}: the same words for screen readers and focus on the headline, with motion and without`, async ({ browser }) => {
  const seen: { said: string; focus: string }[] = [];
  for (const reducedMotion of ['reduce', 'no-preference'] as const) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    await listen(page);
    await resume(page, GAMES[kind], undefined, reducedMotion);
    await page.waitForTimeout(900);
    await track(page);
    await move(page, GAMES[kind].last);
    await expectScreen(page, kind === 'win' ? 'beat-won' : 'beat-lost');
    await page.waitForTimeout(1200);
    const first = (await trail(page)).find((e) => /won|lost/.test(e.screen))!;
    seen.push({ said: await said(page), focus: first.focus });
    await context.close();
  }
  expect(seen[1]).toEqual(seen[0]);
  expect(seen[0]!.focus).toBe('H1'); // at the change of screen, not at the end of Land
  expect(seen[0]!.said).toMatch(/Checkmate\. You (win|lose)\./);
});

test('the mate sound plays once and Land adds no sound', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { starts: number }; w.starts = 0;
    const Real = AudioContext;
    const note = <T extends AudioScheduledSourceNode>(n: T): T => { const s = n.start.bind(n) as (...a: number[]) => void; n.start = (...a: number[]) => { w.starts++; s(...a); }; return n; };
    window.AudioContext = class extends Real { override createOscillator() { return note(super.createOscillator()); } override createBufferSource() { return note(super.createBufferSource()); } };
  });
  const notes: number[] = [];
  for (const motion of ['reduce', 'no-preference'] as const) {
    await page.evaluate(() => localStorage.clear()).catch(() => {});
    await resume(page, GAMES.win, undefined, motion);
    await page.waitForTimeout(1500);
    await page.evaluate(() => { (window as unknown as { starts: number }).starts = 0; });
    await move(page, GAMES.win.last);
    await page.waitForTimeout(3500);
    notes.push(await page.evaluate(() => (window as unknown as { starts: number }).starts));
  }
  expect(notes[0]).toBeGreaterThan(10);
  expect(notes[1]).toBe(notes[0]);
});

test('The Run lost by mate: a touch where Leave for now was, during Land, lands on the result, which stays', async ({ page }) => {
  await start(page, record(savedRun(ROUNDS.lose)), 'no-preference');
  await openRound(page);
  await page.waitForTimeout(900);
  const leave = (await btn(page, 'Leave for now').boundingBox())!;
  await move(page, ROUNDS.lose.last);
  await expect.poll(() => layers(page), { timeout: 4000, intervals: [5] }).toBe(1);
  await page.touchscreen.tap(leave.x + 20, leave.y + 20); // Share, on the result
  await expectScreen(page, 'run-end');
  await clean(page);
});

// ---- Leave for now ----

test('Leave for now in the wait after their mate is ignored: the run ends and shows "Fell at five"', async ({ page }) => {
  await start(page, record(savedRun(ROUNDS.lose)), 'no-preference');
  await openRound(page);
  await page.waitForTimeout(900);
  await move(page, ROUNDS.lose.last);
  await expect(headline(page)).toHaveText(/Checkmate/, { timeout: 4000 });
  await btn(page, 'Leave for now').tap({ timeout: 300 }).catch(() => {});
  await expectScreen(page, 'run-end');
  await expect(headline(page)).toHaveAccessibleName(/Fell at five/);
  await clean(page);
});

test('Leave for now with storage blocked: The Run’s poster, Carry on brings the same board, Back leaves The Run', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(blocked);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  await openRound(page);
  const m = (allMoves(parse(await readBoard(page)), true) as number[][])[0]!;
  await move(page, m);
  await expect(headline(page)).toHaveText(/Your\s*move|Check\s*on you/, { timeout: 8000 });
  await page.waitForTimeout(300);
  const b = await readBoard(page);
  await btn(page, 'Leave for now').tap();
  await at(page, 'run-start');
  await expect(btn(page, PLAY)).toHaveAccessibleName(/^Carry on/);
  await pause(page);
  await btn(page, PLAY).tap();
  await at(page, 'run-board');
  expect(await readBoard(page)).toBe(b);
  await btn(page, 'Leave for now').tap();
  await at(page, 'run-start');
  await page.goBack();
  await at(page, 'daily-poster');
  expect(errors).toEqual([]);
});

test('Leave for now by keyboard: focus on the poster headline, then Tab reaches Carry on', async ({ page }) => {
  await start(page, record(savedRun(ROUNDS.win)));
  await openRound(page);
  await btn(page, 'Leave for now').focus();
  await page.keyboard.press('Enter');
  await at(page, 'run-round');
  await expect(headline(page)).toBeFocused();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.textContent ?? '')).toMatch(/^Carry on/);
});

test('Leave for now while the board is still landing, then Carry on: one layer at most, the same game', async ({ page }) => {
  const errors = watchErrors(page);
  const line = savedRun(ROUNDS.win).game.line;
  await start(page, record(savedRun(ROUNDS.win)), 'no-preference');
  await btn(page, 'Run').tap();
  await at(page, 'run-round');
  await pause(page);
  await btn(page, PLAY).tap();
  await page.waitForTimeout(150);
  await btn(page, 'Leave for now').tap();
  await at(page, 'run-round');
  await clean(page);
  await pause(page);
  await btn(page, PLAY).tap();
  await at(page, 'run-board');
  await clean(page);
  expect((await stored(page))!.current!.game!.line).toEqual(line);
  expect(errors).toEqual([]);
});

// ---- Bugs found, now fixed ----

// The Run lost by their mate: Back or a reload in the wait before the result skipped "Fell at five" and opened a fresh
// "Round one". The same during a winning move leads to "Take one" (run.e2e.ts), and Leave for now leads to "Fell at five".
// Fixed by keeping the ended run until run-end shows (src/game/run.ts runHome, runEndShown).
for (const how of ['goBack', 'reload'] as const) test(`The Run lost by mate, ${how} in the wait still shows "Fell at five"`, async ({ page }) => {
  await start(page, record(savedRun(ROUNDS.lose)));
  await openRound(page);
  await move(page, ROUNDS.lose.last);
  await expect(headline(page)).toHaveText(/Checkmate/, { timeout: 4000 });
  await page[how]();
  if (how === 'reload') { await expect(headline(page)).toBeVisible(); await btn(page, 'Run').tap(); }
  await at(page, 'run-end');
  await expect(headline(page)).toHaveAccessibleName(/Fell at five/);
});

// Beat: Back in the wait after the mating move, then Forward, reopened the same deal as a new game at move 1 (with Undo),
// and the result never showed. Back and Forward after the result has shown open "Won in 2", and the Daily does that too.
// Fixed by keeping how the game ended until its result shows (src/game/beat.ts endedRoute, resultShown).
test('Beat, Back then Forward in the wait opens the result, not a new game of the same deal', async ({ page }) => {
  await resume(page, GAMES.win);
  await move(page, GAMES.win.last);
  await page.waitForTimeout(200);
  await page.goBack();
  await expect(page.locator('html')).not.toHaveAttribute('data-screen', /beat-(board|check)/);
  await page.goForward();
  await page.waitForTimeout(800);
  expect(await screen(page)).toBe('beat-won');
});
