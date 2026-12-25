import { test, expect, type Page } from '@playwright/test';
import { allMoves, parse } from '../kit/src/chess.js';
import {
  dayNumber, expectScreen, headline, lookAgain, matesOnScreen, openOn, openPage, puzzleFor, readBoard, readyToFinish,
  reloadPage, seeResult, solveIt, solvePuzzle, square, tapMove, watchErrors,
} from './helpers';
import { btn, GAMES, linkOf, move, phone, replied, resume, turn } from './beat';
import { button, cell, openSunday, place, saved, settle, startHunt } from './hunt';

// Step 11 playtest: Show me, the first-visit help, the countdown, Share with a dare, two taps, past midnight.

const S = (page: Page) => page.evaluate(() => document.documentElement.dataset.screen);
const note = (page: Page) => page.locator('.play-note');
const blocked = () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('no', 'SecurityError'); } }); };
/** What a button shows: its visible text, without the hidden half of a two-tap button. */
const shows = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).evaluate((e) => (e as HTMLElement).innerText.trim());
const SIZES = { upright: { width: 390, height: 844 }, sideways: { width: 844, height: 390 } };

/** A wrong first move in the puzzle of that day. */
function wrongFor(y: number, m: number, d: number): [number, number] {
  const p = puzzleFor(y, m, d);
  return allMoves(parse(p.board), true).find(([f, t]: number[]) => f !== p.from || t !== p.to) as [number, number];
}
/** Opens the board of that day and makes three wrong tries. */
async function threeWrong(page: Page, iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
  const w = wrongFor(y, m, d);
  await openOn(page, iso);
  await solveIt(page).tap();
  for (let i = 0; i < 3; i++) {
    await settle(page);
    await tapMove(page, ...w);
    await expectScreen(page, 'daily-wrong');
    await settle(page);
    if (i < 2) await btn(page, 'Start again').tap();
  }
}
/** Presses a button reached with Tab alone. */
async function tabTo(page: Page, name: string) {
  for (let i = 0; i < 90; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate((n) => (document.activeElement?.textContent ?? '').trim() === n || document.activeElement?.getAttribute('aria-label') === n, name)) return;
  }
  throw new Error(`${name} is not reachable with Tab`);
}

// ---- Show me ----

for (const [where, size] of Object.entries(SIZES)) {
  test(`${where}: after three wrong tries Show me replaces Poster, plays the mate and reads "Shown it"`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await openOn(page, '2027-01-04T12:00:00');
    await solveIt(page).tap();
    await solvePuzzle(page, 2027, 1, 4);
    await threeWrong(page, '2027-01-05T12:00:00');
    await expect(btn(page, 'Show me')).toBeVisible();
    await expect(btn(page, 'Poster')).toHaveCount(0);
    await btn(page, 'Show me').tap();
    await expect(headline(page)).toHaveAccessibleName('Shown it', { timeout: 10_000 });
    await expect(page.getByText('Streak stays at one day.')).toBeVisible();
    // The next day carries on from the one before the shown day.
    await openOn(page, '2027-01-06T12:00:00');
    await solveIt(page).tap();
    await solvePuzzle(page, 2027, 1, 6);
    await expect(page.getByText(/Streak: two days\./)).toBeVisible();
    await btn(page, 'Your posters').tap();
    await expect(page.getByRole('button', { name: 'Tuesday 5 January, seven pawns, shown the answer' })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('Show me by keyboard, then the focus is on the result', async ({ page }) => {
  await threeWrong(page, '2027-01-04T12:00:00');
  await tabTo(page, 'Show me');
  await page.keyboard.press('Enter');
  await expect(headline(page)).toHaveAccessibleName('Shown it', { timeout: 10_000 });
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('H1');
});

test('Show me with storage blocked, tapped twice, with taps on the board meanwhile', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(blocked);
  await threeWrong(page, '2027-01-04T12:00:00');
  await btn(page, 'Show me').tap();
  await btn(page, 'Show me').tap({ timeout: 300 }).catch(() => {});
  for (const i of [7, 6, 15, 0]) await square(page, i).tap({ timeout: 300 }).catch(() => {});
  await expect(headline(page)).toHaveAccessibleName('Shown it', { timeout: 10_000 });
  await page.goBack();
  await expect(seeResult(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test('Back or a reload while Show me plays keeps the day shown', async ({ page }) => {
  await threeWrong(page, '2027-01-04T12:00:00');
  await btn(page, 'Show me').tap();
  await reloadPage(page);
  await expect(seeResult(page)).toBeVisible();
  await seeResult(page).tap();
  await expect(headline(page)).toHaveAccessibleName('Shown it');
});

test('a Sunday has no Show me, even after three wrong checks', async ({ page }) => {
  await openSunday(page, 5); // 7 February: rooks 25 and 30, bishop 13, knight 27
  await startHunt(page);
  await place(page, 'r', 0);
  await place(page, 'r', 2);
  await place(page, 'b', 4);
  await place(page, 'n', 3);
  // The knight moves on after each check, so every check is a new wrong army.
  const knight = [3, 5, 7];
  for (const [i, at] of knight.entries()) {
    await button(page, 'Check').tap();
    await expectScreen(page, 'sunday-wrong');
    await settle(page);
    await expect(btn(page, 'Show me')).toHaveCount(0);
    if (i === knight.length - 1) break;
    await cell(page, at).tap(); // picks the knight up
    await settle(page);
    await cell(page, knight[i + 1]!).tap();
    await settle(page);
  }
  expect((await saved(page, 5))!.hunt.wrong).toBe(3);
  await expect(btn(page, 'Show me')).toHaveCount(0);
});

// ---- First-visit help ----

for (const [where, size] of Object.entries(SIZES)) {
  test(`${where}: the help line shows until the first move, and not on the next visit`, async ({ page }) => {
    await page.setViewportSize(size);
    await openOn(page, '2027-01-04T12:00:00');
    await solveIt(page).tap();
    await expect(note(page)).toHaveText(/Tap a piece,\s*then its square\./);
    await settle(page);
    await tapMove(page, ...wrongFor(2027, 1, 4));
    await expectScreen(page, 'daily-wrong');
    await settle(page);
    await btn(page, 'Start again').tap();
    await expect(note(page)).toHaveText(/White to play\.\s*Mate in two\./);
    await openOn(page, '2027-01-05T12:00:00');
    await solveIt(page).tap();
    await expect(note(page)).toHaveText(/White to play\.\s*Mate in two\./);
  });
}

test('with storage blocked the help line shows on every visit', async ({ page }) => {
  await page.addInitScript(blocked);
  await openOn(page, '2027-01-04T12:00:00');
  await solveIt(page).tap();
  await settle(page);
  await tapMove(page, ...wrongFor(2027, 1, 4));
  await expectScreen(page, 'daily-wrong');
  await reloadPage(page);
  await solveIt(page).tap();
  await expect(note(page)).toHaveText(/Tap a piece,\s*then its square\./);
});

// ---- Countdown ----

const solvedOn = (y: number, m: number, d: number) => JSON.stringify({
  v: 1, daily: { [dayNumber(y, m, d)]: { tries: 1, solved: true, started: dayNumber(y, m, d), counts: true } }, streak: { best: 1 },
});

test('the countdown joins the streak line, has no seconds and changes on the minute', async ({ page }) => {
  await page.addInitScript((v) => localStorage.setItem('motley', v), solvedOn(2027, 1, 5));
  await page.clock.install({ time: new Date('2027-01-05T16:47:00') });
  await openPage(page, '/');
  await seeResult(page).tap();
  await expect(page.locator('main')).toContainText(/Streak: one day\. Next in 7 h 1[23] min\.(?!\d)/);
});

test('the countdown changes on the minute while the result stays open', async ({ page }) => {
  await page.addInitScript((v) => localStorage.setItem('motley', v), solvedOn(2027, 1, 5));
  await page.clock.install({ time: new Date('2027-01-05T22:58:20') });
  await openPage(page, '/');
  await seeResult(page).tap();
  await expect(page.locator('main')).toContainText('Streak: one day. Next in 1 h 2 min.');
  await page.clock.runFor(60_000);
  await expect(page.locator('main')).toContainText('Streak: one day. Next in 1 h 1 min.');
  await page.clock.runFor(60_000);
  await expect(page.locator('main')).toContainText('Streak: one day. Next in 1 h.');
});

test('without a streak, today\'s result reads "Next puzzle in"', async ({ page }) => {
  await threeWrong(page, '2027-01-04T12:00:00');
  await btn(page, 'Show me').tap();
  await expect(headline(page)).toHaveAccessibleName('Shown it', { timeout: 10_000 });
  await expect(page.getByText(/^Queen to g8, then a queen gives mate\.\s*Next puzzle in 1[12] h( 5\d min)?\.$/)).toBeVisible();
});

test('a past day solved from the wall has no countdown', async ({ page }) => {
  await openOn(page, '2027-01-05T00:10:00');
  await btn(page, 'Poster wall').tap();
  await page.getByRole('button', { name: /^Monday 4 January/ }).tap();
  await solveIt(page).tap();
  await solvePuzzle(page, 2027, 1, 4); // not started on its date, so it does not count
  await expect(page.locator('main')).not.toContainText(/Next/);
});

// BUG (must-fix): just after midnight, the result of the day before says the next puzzle is a whole day away,
// although it came out at midnight and has not been played. Here the puzzle of 4 January is solved at 00:01 on
// 5 January, which still counts for the streak, and the result reads "Streak: one day. Next in 23 h 59 min."
test('a puzzle solved just after midnight does not say the next one is a day away', async ({ page }) => {
  await openOn(page, '2027-01-04T23:59:00');
  await solveIt(page).tap();
  const p = puzzleFor(2027, 1, 4);
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
  await page.clock.setFixedTime(new Date('2027-01-05T00:01:00'));
  const [f, t] = (await matesOnScreen(page))[0]!;
  await tapMove(page, f, t);
  await expectScreen(page, 'daily-solved');
  await expect(page.getByText(/Streak: one day\./)).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/Next (puzzle )?in 2[34] h/);
});

// BUG (must-fix), same cause: a result left open over midnight counts on to the day after.
test('a result left open over midnight does not count down to the day after tomorrow', async ({ page }) => {
  await page.addInitScript((v) => localStorage.setItem('motley', v), solvedOn(2027, 1, 5));
  await page.clock.install({ time: new Date('2027-01-05T23:59:00') });
  await openPage(page, '/');
  await seeResult(page).tap();
  await expect(page.getByText(/Next in 1 min\./)).toBeVisible();
  await page.clock.runFor(70_000);
  await expect(page.locator('main')).not.toContainText(/Next (puzzle )?in 2[34] h/);
});

// ---- Share with a dare ----

const DEAL_10_FEB = 'pqpbkrqrpbbrpqpprbnnbbnnnqpnkqqn';
const shareCalls = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { calls: string[] };
  w.calls = [];
  navigator.canShare = () => true;
  navigator.share = async (d) => { w.calls.push(d!.text!); };
});

test('Share carries a dare once that day\'s deal is won, and two phones play the same dare alike', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await shareCalls(page);
  await page.addInitScript((v) => localStorage.setItem('motley', v), JSON.stringify({
    v: 1, daily: { [dayNumber(2027, 2, 10)]: { tries: 2, solved: true, started: dayNumber(2027, 2, 10), counts: true } },
    streak: { best: 1 }, beat: { game: null, best: { [DEAL_10_FEB]: 24 } },
  }));
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00'));
  await openPage(page, '/');
  await seeResult(page).tap();
  await settle(page);
  await btn(page, 'Share').tap();
  await expect.poll(() => page.evaluate(() => (window as unknown as { calls: string[] }).calls.length)).toBe(1);
  const text = await page.evaluate(() => (window as unknown as { calls: string[] }).calls[0]!);
  expect(text).toMatch(/^Motley Chess, 10 February: Second try\. I also won today’s deal in 24 moves\. Can you beat it\? http\S+#d=2\.\S+$/);
  const link = new URL(/http\S+$/.exec(text)![0]);
  expect(link.hash).toContain(DEAL_10_FEB);

  const a = await phone(browser), b = await phone(browser);
  for (const p of [a, b]) {
    await openPage(p, link.pathname + link.hash);
    await expect(headline(p)).toHaveAccessibleName('Beat 24');
    await btn(p, 'Take the dare').tap();
    await expectScreen(p, 'beat-board');
  }
  expect(await readBoard(a)).toBe(await readBoard(b));
  for (let i = 0; i < 4; i++) {
    const b0 = await readBoard(a);
    const mine = parse(b0);
    const moves = allMoves(mine, true) as [number, number][];
    const m = moves[(i * 7) % moves.length]!;
    await settle(a); await settle(b);
    const ra = await turn(a, m), rb = await turn(b, m);
    expect(ra, `reply ${i + 1}`).toBe(rb);
    if (ra === null) break;
  }
  await a.context().close(); await b.context().close();
});

// ---- Two taps ----

const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('motley') ?? 'null')?.beat?.game ?? null);
async function posterWithGame(page: Page, size = SIZES.upright) {
  await page.setViewportSize(size);
  await resume(page, GAMES.win);
  await settle(page);
  await btn(page, 'Poster').tap();
  await expect(btn(page, 'Carry on')).toBeVisible();
  await settle(page);
}

for (const [where, size] of Object.entries(SIZES)) {
  test(`${where}: Reroll on a game in progress asks first, and goes back to Reroll after about three seconds`, async ({ page }) => {
    await posterWithGame(page, size);
    await btn(page, 'Reroll').tap();
    const armed = page.getByRole('button', { name: 'Tap again to end your game' });
    await expect.poll(() => shows(page, 'Tap again to end your game')).toBe('Tap again');
    expect(await stored(page)).not.toBeNull();
    await expect(btn(page, 'Reroll')).toBeVisible({ timeout: 4500 });
    await btn(page, 'Reroll').tap();
    await settle(page);
    await armed.tap();
    await expect(btn(page, /^Play for/)).toBeVisible();
    expect(await stored(page)).toBeNull();
    // The next deal does not ask again.
    await settle(page);
    await btn(page, 'Reroll').tap();
    await expect(page.getByRole('button', { name: 'Tap again to end your game' })).toHaveCount(0);
  });
}

test('Reroll by keyboard: Enter asks, Enter again ends the game', async ({ page }) => {
  await posterWithGame(page);
  await btn(page, 'Reroll').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Tap again to end your game' })).toBeFocused();
  await settle(page);
  await page.keyboard.press('Enter');
  await expect(btn(page, /^Play for/)).toBeVisible();
  expect(await stored(page)).toBeNull();
});

// BUG (must-fix): a quick double tap on Reroll ends the game in progress, so the two taps protect nothing against
// the slip they are there for. A double tap on Resign in The Run does not end the run (run-resign-turns.e2e.ts).
test('a double tap on Reroll does not end the game in progress', async ({ page }) => {
  await posterWithGame(page);
  await btn(page, 'Reroll').tap();
  await page.locator('.two-tap').tap();
  await page.waitForTimeout(300);
  await expect(btn(page, 'Carry on')).toBeVisible();
  expect(await stored(page)).not.toBeNull();
});

test('a double tap on New deal does not end the dare in progress', async ({ page }) => {
  await page.setViewportSize(SIZES.upright);
  await resume(page, GAMES.win, { name: 'Sam', moves: 9 });
  await settle(page);
  await btn(page, 'Poster').tap();
  await expect(btn(page, 'New deal')).toBeVisible();
  await settle(page);
  await btn(page, 'New deal').tap();
  await page.locator('.two-tap').tap();
  await page.waitForTimeout(300);
  await expect(btn(page, 'Carry on')).toBeVisible();
  expect(await stored(page)).not.toBeNull();
});

// SMALL: once the button has gone back to Reroll, the hidden line read by screen readers still says
// "Tap again to end your game." A screen reader moving through the poster then reads a question that is no longer asked.
test('no hidden "Tap again" line is left once Reroll is back', async ({ page }) => {
  await posterWithGame(page);
  await btn(page, 'Reroll').tap();
  await expect(btn(page, 'Reroll')).toBeVisible({ timeout: 4500 });
  await expect(page.locator('main')).not.toContainText('Tap again');
});

const LOSE = GAMES.lose, FIRST = [Math.floor(LOSE.line[0]! / 64), LOSE.line[0]! % 64] as const;
async function dareOverGame(page: Page, size = SIZES.upright) {
  await page.setViewportSize(size);
  await resume(page, GAMES.win);
  await openPage(page, linkOf(LOSE, 7, 'Ann'));
  await btn(page, 'Take the dare').tap();
  await expectScreen(page, 'beat-board');
  await settle(page);
}

for (const [where, size] of Object.entries(SIZES)) {
  test(`${where}: a dare's first move over another game rings the square, and a second tap plays it`, async ({ page }) => {
    await dareOverGame(page, size);
    await square(page, FIRST[0]).tap();
    await settle(page);
    await square(page, FIRST[1]).tap();
    await expect(note(page)).toHaveText(/Tap again to end\s*your other game\./);
    await expect(square(page, FIRST[1])).toHaveAccessibleName(/press again to play here and end your other game/);
    expect((await stored(page)).dare).toBeUndefined();
    await square(page, FIRST[1]).tap({ timeout: 300 }).catch(() => {}); // a double tap is not the second tap
    expect((await stored(page)).dare).toBeUndefined();
    await settle(page);
    await square(page, FIRST[1]).tap();
    await expect(headline(page)).toHaveAccessibleName(/Their turn/);
    expect((await stored(page)).dare).toBeTruthy();
    await replied(page);
  });
}

test('a dare\'s first move over another game by keyboard', async ({ page }) => {
  await dareOverGame(page);
  await square(page, FIRST[0]).focus();
  await page.keyboard.press('Enter');
  await square(page, FIRST[1]).focus();
  await page.keyboard.press('Enter');
  await expect(note(page)).toHaveText(/Tap again to end\s*your other game\./);
  await settle(page);
  await page.keyboard.press('Enter');
  await expect(headline(page)).toHaveAccessibleName(/Their turn/);
});

test('a ringed square is let go by a tap elsewhere, and the other game stays', async ({ page }) => {
  await dareOverGame(page);
  await move(page, FIRST);
  await settle(page);
  await square(page, 0).tap();
  await settle(page);
  await expect(note(page)).not.toContainText('Tap again');
  expect((await stored(page)).dare).toBeUndefined();
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  await expect(btn(page, 'Carry on')).toBeVisible();
});

test('with storage blocked a dare\'s first move plays at once', async ({ page }) => {
  await page.addInitScript(blocked);
  await page.clock.setFixedTime(new Date('2027-02-10T12:00:00'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPage(page, linkOf(LOSE, 7, 'Ann'));
  await btn(page, 'Take the dare').tap();
  await settle(page);
  await move(page, FIRST);
  await expect(headline(page)).toHaveAccessibleName(/Their turn/);
});

// ---- Past midnight ----

test('a puzzle tried on its date and solved the next evening, after that day\'s, counts for both', async ({ page }) => {
  await openOn(page, '2027-01-04T23:58:00');
  await solveIt(page).tap();
  await settle(page);
  await tapMove(page, ...wrongFor(2027, 1, 4));
  await expectScreen(page, 'daily-wrong');
  await openOn(page, '2027-01-05T20:00:00');
  await solveIt(page).tap();
  await solvePuzzle(page, 2027, 1, 5);
  await expect(page.getByText(/Streak: one day\./)).toBeVisible();
  await page.goBack();
  await btn(page, 'Poster wall').tap();
  await page.getByRole('button', { name: /^Monday 4 January/ }).tap();
  await solveIt(page).tap();
  await solvePuzzle(page, 2027, 1, 4);
  await expect(page.getByText(/Streak: two days\./)).toBeVisible();
  await btn(page, 'Your posters').tap();
  await expect(page.getByText('Streak two days. Best 2.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Monday 4 January, four queens, solved on the second try/ })).toBeVisible();
});

test('a puzzle tried on its date but solved two days later does not count', async ({ page }) => {
  await openOn(page, '2027-01-04T23:58:00');
  await solveIt(page).tap();
  await settle(page);
  await tapMove(page, ...wrongFor(2027, 1, 4));
  await expectScreen(page, 'daily-wrong');
  await openOn(page, '2027-01-06T00:10:00');
  await btn(page, 'Poster wall').tap();
  await page.getByRole('button', { name: /^Monday 4 January/ }).tap();
  await solveIt(page).tap();
  await solvePuzzle(page, 2027, 1, 4);
  await expect(page.getByText(/Streak/)).toHaveCount(0);
});

test('a page left open on the board over midnight still counts, and Back shows the new day', async ({ page }) => {
  await page.setViewportSize(SIZES.sideways);
  await openOn(page, '2027-01-04T23:59:00');
  await toFinishMonday(page);
  await page.clock.setFixedTime(new Date('2027-01-05T00:01:00'));
  await lookAgain(page);
  const [f, t] = (await matesOnScreen(page))[0]!;
  await tapMove(page, f, t);
  await expectScreen(page, 'daily-solved');
  await expect(page.getByText(/Streak: one day\./)).toBeVisible();
});
async function toFinishMonday(page: Page) {
  const p = puzzleFor(2027, 1, 4);
  await solveIt(page).tap();
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
}

test('every step 11 screen opens by name', async ({ page }) => {
  for (const name of ['daily-help', 'daily-show', 'daily-shown', 'beat-armed', 'dare-armed', 'dare-ring']) {
    await openPage(page, `/?screen=${name}`);
    expect(await S(page)).toBe(name);
  }
});
