import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { allMoves, parse } from '../kit/src/chess.js';
import { expectScreen, headline, matesOnScreen, openOn, puzzleFor, readBoard, readyToFinish, seeResult, solveIt, solvePuzzle, square, squareName, tapMove, watchErrors, reloadPage } from './helpers';
import { lastBoardFor, listen, said, showsLastBoard } from './beat';

// Step 2, Daily. "Done when": Monday to Saturday can be solved, wrong moves slide
// back, and a reload keeps progress.

const MONDAY = '2027-01-04T12:00:00';
const WEEK = [4, 5, 6, 7, 8, 9]; // Monday 4 to Saturday 9 January 2027
const STREAK = ['one day', 'two days', 'three days', 'four days', 'five days', 'six days'];
const monday = puzzleFor(2027, 1, 4); // h8 to g8
const WRONG: [number, number] = [7, 15]; // h8 to h7

const live = (page: Page) => page.locator('[aria-live]');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function toFinish(page: Page) {
  await solveIt(page).tap();
  await tapMove(page, monday.from, monday.to);
  await readyToFinish(page);
}

/** Moves the board's focus to a square with the arrow keys alone. */
async function arrowTo(page: Page, target: number) {
  const at = async () => {
    const label = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');
    expect(label).toMatch(/^[a-h][1-8],/);
    return (8 - Number(label[1])) * 8 + 'abcdefgh'.indexOf(label[0]!);
  };
  for (let now = await at(); now !== target; now = await at()) {
    const dy = (target >> 3) - (now >> 3);
    const dx = (target % 8) - (now % 8);
    await page.keyboard.press(dy > 0 ? 'ArrowDown' : dy < 0 ? 'ArrowUp' : dx > 0 ? 'ArrowRight' : 'ArrowLeft');
    expect(await at()).not.toBe(now);
  }
}

test('Monday to Saturday by touch: a wrong move slides back, then each day is solved and the streak grows', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  for (const [i, d] of WEEK.entries()) {
    const p = puzzleFor(2027, 1, d);
    await openOn(page, `2027-01-0${d}T12:00:00`);
    await solveIt(page).tap();
    await expectScreen(page, 'daily-board');
    expect(await readBoard(page)).toBe(p.board);

    const wrong = allMoves(parse(p.board), true).filter(([f, t]: number[]) => f !== p.from || t !== p.to);
    const [f, t] = wrong[(d * 7) % wrong.length] as [number, number];
    await tapMove(page, f, t);
    await expectScreen(page, 'daily-wrong');
    await expect(headline(page)).toHaveAccessibleName('Not that one');
    await expect(page.getByText('One try so far.').first()).toBeVisible();
    expect(await readBoard(page), 'the piece is back').toBe(p.board);

    await solvePuzzle(page, 2027, 1, d);
    await expect(headline(page)).toHaveAccessibleName('Second try');
    await expect(page.getByText(`Streak: ${STREAK[i]}.`)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('Monday to Saturday by keyboard only', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  for (const [i, d] of WEEK.entries()) {
    const p = puzzleFor(2027, 1, d);
    await openOn(page, `2027-01-0${d}T12:00:00`);
    for (let n = 0; n < 7; n++) await page.keyboard.press('Tab');
    await expect(solveIt(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(headline(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await arrowTo(page, p.from);
    await page.keyboard.press('Enter');
    await expectScreen(page, 'daily-selected');
    await arrowTo(page, p.to);
    await page.keyboard.press('Space');
    await readyToFinish(page);
    const [from, to] = (await matesOnScreen(page))[0]!;
    await arrowTo(page, from); // focus was kept on the board
    await page.keyboard.press('Space');
    await arrowTo(page, to);
    await page.keyboard.press('Enter');
    await expectScreen(page, 'daily-solved');
    await expect(headline(page)).toHaveAccessibleName('First try');
    await expect(headline(page)).toBeFocused();
    await expect(page.getByText(`Streak: ${STREAK[i]}.`)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('every mating move is accepted', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openOn(page, MONDAY);
  await toFinish(page);
  const mates = await matesOnScreen(page);
  expect(mates.length).toBeGreaterThan(0);
  for (const [from, to] of mates) {
    await page.evaluate(() => localStorage.clear());
    await reloadPage(page);
    await toFinish(page);
    await tapMove(page, from, to);
    await expectScreen(page, 'daily-solved');
  }
});

test('a finishing move that does not mate slides back and counts a try', async ({ page }) => {
  await openOn(page, MONDAY);
  await toFinish(page);
  const before = await readBoard(page);
  await tapMove(page, 6, 7); // g8 back to h8
  await expect(headline(page)).toHaveAccessibleName('Not that one');
  expect(await readBoard(page)).toBe(before);
  const [from, to] = (await matesOnScreen(page))[0]!;
  await tapMove(page, from, to);
  await expectScreen(page, 'daily-solved');
  await expect(headline(page)).toHaveAccessibleName('Second try');
});

test('the result names the number of tries, "Got there" from six', async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const titles = ['First try', 'Second try', 'Third try', 'Fourth try', 'Fifth try', 'Got there', 'Got there'];
  for (const [wrongs, title] of titles.entries()) {
    await openOn(page, MONDAY);
    await page.evaluate(() => localStorage.clear());
    await reloadPage(page);
    await solveIt(page).tap();
    for (let n = 0; n < wrongs; n++) {
      await tapMove(page, ...WRONG);
      await expect(page.locator('.play-note')).toContainText(n === 0 ? 'One try' : 'tries so far');
      await button(page, 'Start again').tap(); // must not refund the try
      await expectScreen(page, 'daily-board');
    }
    await solvePuzzle(page, 2027, 1, 4);
    await expect(headline(page)).toHaveAccessibleName(title);
  }
});

test('a reload keeps progress at every stage', async ({ page }) => {
  await openOn(page, MONDAY);
  const again = async (main = solveIt) => {
    await reloadPage(page);
    await expectScreen(page, 'daily-poster');
    await main(page).tap();
  };
  await solveIt(page).tap();
  await again();
  await expectScreen(page, 'daily-board');
  await tapMove(page, ...WRONG); // reload while it is still sliding back
  await again();
  expect(await readBoard(page)).toBe(monday.board);
  await tapMove(page, monday.from, monday.to); // reload during the reply wait
  await again();
  await expectScreen(page, 'daily-finish');
  const waiting = await readBoard(page);
  await again();
  expect(await readBoard(page)).toBe(waiting);
  const [from, to] = (await matesOnScreen(page))[0]!;
  await tapMove(page, from, to); // reload while the king falls
  await again(seeResult);
  await expectScreen(page, 'daily-solved');
  await expect(headline(page)).toHaveAccessibleName('Second try');
  await expect(page.getByText('Streak: one day.')).toBeVisible();
});

for (const leave of ['Poster', 'Back'] as const) {
  test(`leaving with ${leave} during the reply wait, then returning, resumes after the reply`, async ({ page }) => {
    const errors = watchErrors(page);
    await openOn(page, MONDAY);
    await solveIt(page).tap();
    await tapMove(page, monday.from, monday.to);
    await expect(headline(page)).toHaveAccessibleName('Their turn');
    if (leave === 'Poster') await button(page, 'Poster').tap(); else await page.goBack();
    await expectScreen(page, 'daily-poster');
    await page.waitForTimeout(1200); // the reply must not pull the player back
    await expectScreen(page, 'daily-poster');
    await solveIt(page).tap();
    await expectScreen(page, 'daily-finish');
    expect((await matesOnScreen(page)).length).toBeGreaterThan(0);
    const [from, to] = (await matesOnScreen(page))[0]!;
    await tapMove(page, from, to);
    await expectScreen(page, 'daily-solved');
    await expect(headline(page)).toHaveAccessibleName('First try');
    expect(errors).toEqual([]);
  });
}

test('taps while the opponent is thinking are ignored', async ({ page }) => {
  const errors = watchErrors(page);
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  await tapMove(page, monday.from, monday.to);
  for (const i of [2, 3, 6, 7, 60, 4]) await square(page, i).tap();
  await readyToFinish(page);
  const [from, to] = (await matesOnScreen(page))[0]!;
  await tapMove(page, from, to);
  await expectScreen(page, 'daily-solved');
  await expect(headline(page)).toHaveAccessibleName('First try');
  expect(errors).toEqual([]);
});

test('double taps on squares never count twice', async ({ page }) => {
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  const twice = async (i: number) => {
    const b = (await square(page, i).boundingBox())!;
    for (let n = 0; n < 2; n++) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  };
  await square(page, WRONG[0]).tap();
  await twice(WRONG[1]);
  await expectScreen(page, 'daily-wrong');
  await expect(page.locator('.play-note')).toContainText('One try so far.');
  await square(page, monday.from).tap();
  await twice(monday.to);
  await readyToFinish(page);
  const [from, to] = (await matesOnScreen(page))[0]!;
  await square(page, from).tap();
  await twice(to);
  await expectScreen(page, 'daily-solved');
  await expect(headline(page)).toHaveAccessibleName('Second try');
});

test('after mate, Back goes to the poster and See result shows the result again', async ({ page }) => {
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  await solvePuzzle(page, 2027, 1, 4);
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  await seeResult(page).tap();
  await expectScreen(page, 'daily-solved');
});

test('the streak restarts after a missed day', async ({ page }) => {
  for (const [d, text] of [[4, 'one day'], [5, 'two days'], [7, 'one day']] as const) {
    await openOn(page, `2027-01-0${d}T12:00:00`);
    await solveIt(page).tap();
    await solvePuzzle(page, 2027, 1, d);
    await expect(page.getByText(`Streak: ${text}.`)).toBeVisible();
  }
});

// Since step 11 a puzzle started on its date and solved before the end of the next day counts for the day it was started.
test('a puzzle finished after midnight is kept and counts towards the streak for the day it was started', async ({ page }) => {
  await openOn(page, '2027-01-04T23:59:00');
  await toFinish(page);
  await page.clock.setFixedTime(new Date('2027-01-05T00:01:00'));
  const [from, to] = (await matesOnScreen(page))[0]!;
  await tapMove(page, from, to);
  await expectScreen(page, 'daily-solved');
  await expect(page.getByText('4 January')).toBeVisible();
  await expect(page.locator('main')).toContainText('Streak: one day.');
});

for (const [label, setup] of Object.entries({
  blocked: () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }); },
  full: () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; },
})) {
  test(`with storage ${label} the puzzle can be solved and is remembered until the page closes`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(setup);
    await openOn(page, MONDAY);
    await solveIt(page).tap();
    await tapMove(page, ...WRONG);
    await expectScreen(page, 'daily-wrong');
    await button(page, 'Poster').tap();
    await solveIt(page).tap();
    await solvePuzzle(page, 2027, 1, 4);
    await expect(headline(page)).toHaveAccessibleName('Second try');
    await page.goBack();
    await seeResult(page).tap();
    await expectScreen(page, 'daily-solved');
    expect(errors).toEqual([]);
  });
}

const record = (daily: unknown, streak: unknown = { current: 0, best: 0, lastDay: null }) => JSON.stringify({ v: 1, daily, streak });
for (const [label, saved] of Object.entries({
  'not JSON': '{oops',
  'a list': '[]',
  'a later version': '{"v":2,"daily":{"20822":{"tries":3,"solved":true}}}',
  'no days': record(null),
  'a day that is text': record({ 20822: 'x' }),
  'HTML in the tries': record({ 20822: { tries: '<img src=x onerror=alert(1)>', solved: false } }),
  'negative tries': record({ 20822: { tries: -5, solved: false } }),
  'a broken streak': record({}, { current: '<b>x</b>', best: -1, lastDay: 20821 }),
  'a streak from the future': record({}, { current: 5, best: 5, lastDay: 30000 }),
})) {
  test(`damaged saved data (${label}) does not stop the puzzle`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript((v) => {
      if (!sessionStorage.getItem('set')) { sessionStorage.setItem('set', '1'); localStorage.setItem('motley', v); }
    }, saved);
    await openOn(page, MONDAY);
    await solveIt(page).tap();
    await solvePuzzle(page, 2027, 1, 4);
    await expect(headline(page)).toHaveAccessibleName('First try');
    await expect(page.getByText('Streak: one day.')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('a solved day with an impossible mate saved still shows a result', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript((v) => localStorage.setItem('motley', v), record({ 20822: { tries: 2, solved: true, mate: [99, 'x'] } }));
  await openOn(page, MONDAY);
  await seeResult(page).tap();
  await expectScreen(page, 'daily-solved');
  await expect(headline(page)).toHaveAccessibleName('Second try');
  expect(errors).toEqual([]);
});

test('squares have labels and moves are announced', async ({ page }) => {
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  await expect(page.getByRole('button', { name: 'a1, your pawn', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'd8, their knight', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'a8, empty', exact: true })).toBeVisible();
  await square(page, monday.from).tap();
  await expect(live(page)).toHaveText(/Queen on h8 picked up/);
  await expect(square(page, 6)).toHaveAccessibleName('g8, their pawn, you can take it');
  await expect(square(page, 15)).toHaveAccessibleName('h7, empty, you can move here');
  await square(page, WRONG[1]).tap();
  await expect(live(page)).toHaveText(/Queen to h7\. Not that one\. One try so far/);
  await tapMove(page, monday.from, monday.to);
  await expect(live(page)).toHaveText(/Queen to g8, check\. Right first move/);
  await expect(live(page)).toHaveText(/They play king to e7/);
  await readyToFinish(page);
  const [from, to] = (await matesOnScreen(page))[0]!;
  await tapMove(page, from, to);
  await expect(live(page)).toHaveText(new RegExp(`to ${squareName(to)}\\. Checkmate`));
});

test('with reduced motion nothing on the board animates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const w = window as unknown as { __moving: number };
    w.__moving = 0;
    const look = () => { w.__moving = Math.max(w.__moving, document.getAnimations().length); requestAnimationFrame(look); };
    look();
  });
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  await tapMove(page, ...WRONG);
  await expectScreen(page, 'daily-wrong');
  await solvePuzzle(page, 2027, 1, 4);
  expect(await page.evaluate(() => (window as unknown as { __moving: number }).__moving)).toBe(0);
});

for (const vp of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) {
  // 195 px is a 390 px phone zoomed to 200%.
  test(`Daily and Help at ${vp.width} px: nothing off screen, buttons at least 44 px, no text under 16 px`, async ({ page }) => {
    await page.setViewportSize(vp);
    await openOn(page, MONDAY);
    const problems: string[] = [];
    const check = async (where: string) => {
      problems.push(...(await page.evaluate((at) => {
        const out: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) out.push(`${at}: scrolls sideways`);
        for (const el of document.querySelectorAll<HTMLElement>('main button, main p:not(.visually-hidden), main h1')) {
          const r = el.getBoundingClientRect();
          const name = el.getAttribute('aria-label') ?? el.innerText.trim();
          if (r.right > innerWidth + 0.5 || r.left < -0.5) out.push(`${at}: "${name}" is off screen`);
          if (el.innerText.trim() && parseFloat(getComputedStyle(el).fontSize) < 16) out.push(`${at}: "${name}" is under 16 px`);
          // Eight squares across a narrow phone cannot reach 44 px, so only other buttons count.
          if (el.tagName === 'BUTTON' && !/^[a-h][1-8],/.test(name) && Math.min(r.width, r.height) < 44) {
            out.push(`${at}: "${name}" is ${Math.round(r.width)} x ${Math.round(r.height)}`);
          }
        }
        return out;
      }, where)));
    };
    await button(page, 'Help').tap();
    await expectScreen(page, 'help');
    await check('help');
    await page.goBack();
    await solveIt(page).tap();
    await check('board');
    await tapMove(page, ...WRONG);
    await expectScreen(page, 'daily-wrong');
    await check('wrong');
    await tapMove(page, monday.from, monday.to);
    await readyToFinish(page);
    await check('finish');
    const [from, to] = (await matesOnScreen(page))[0]!;
    await tapMove(page, from, to);
    await expectScreen(page, 'daily-solved');
    await check('solved');
    expect(problems).toEqual([]);
  });
}

// ---- Bugs found in step 2, kept as regression tests ----

const savedDay = (page: Page) => page.evaluate(() => {
  const r = JSON.parse(localStorage.getItem('motley')!);
  return { solved: r.daily['20822'].solved, tries: r.daily['20822'].tries, best: r.streak.best }; // since step 11 only the best is stored
});

/** Opens the board in a second tab. */
async function secondBoard(context: BrowserContext): Promise<Page> {
  const other = await context.newPage();
  await openOn(other, MONDAY);
  await solveIt(other).tap();
  return other;
}

// Each tab used to write its own old copy of the record over the other's.
test('a second tab cannot wipe a solved day and the streak, and an open board shows the result', async ({ page, context }) => {
  const errors = watchErrors(page);
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  const other = await secondBoard(context);
  await tapMove(page, ...WRONG); // the first tab writes after the second one opened
  await expectScreen(page, 'daily-wrong');
  await square(page, monday.from).tap(); // and is left with a piece picked up
  await solvePuzzle(other, 2027, 1, 4);

  await expectScreen(page, 'daily-solved');
  for (const tab of [page, other]) {
    await expect(headline(tab)).toHaveAccessibleName('Second try');
    await expect(tab.getByText('Streak: one day.')).toBeVisible();
  }
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  for (const tab of [page, other]) {
    await reloadPage(tab);
    await seeResult(tab).tap();
    await expectScreen(tab, 'daily-solved');
    await expect(headline(tab)).toHaveAccessibleName('Second try');
    await expect(tab.getByText('Streak: one day.')).toBeVisible();
  }
  expect(errors).toEqual([]);
});

/** The other tab gives mate while this one waits for the reply. */
async function solvedElsewhereMidMove(page: Page, context: BrowserContext) {
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  const other = await secondBoard(context);
  await tapMove(other, monday.from, monday.to);
  await readyToFinish(other);
  const [from, to] = (await matesOnScreen(other))[0]!;
  await square(other, from).tap();
  await tapMove(page, monday.from, monday.to);
  await square(other, to).tap();
  await expect.poll(async () => (await savedDay(page)).solved).toBe(true);
  await expect(headline(page), 'the update must land in the middle of the move').toHaveAccessibleName('Their turn');
}

test('a day solved in another tab during a move stays solved, whatever this tab does next', async ({ page, context }) => {
  await solvedElsewhereMidMove(page, context);
  await page.waitForTimeout(1200);
  if (await page.locator('html').getAttribute('data-screen') === 'daily-finish') {
    await tapMove(page, 6, 7); // a move that does not mate
    await page.waitForTimeout(600);
  }
  expect(await savedDay(page)).toEqual({ solved: true, tries: 1, best: 1 });
  await reloadPage(page);
  await seeResult(page).tap();
  await expectScreen(page, 'daily-solved');
  await expect(headline(page)).toHaveAccessibleName('First try');
  await expect(page.getByText('Streak: one day.')).toBeVisible();
});

// BUG (low): an update that arrives while a move or the reply is running is
// dropped, so the solved day stays playable until the tab is hidden and shown.
test('a board shows the result after its move ends when another tab solved the day meanwhile', async ({ page, context }) => {
  await solvedElsewhereMidMove(page, context);
  await expectScreen(page, 'daily-solved');
});

// "Start again" appears under the finger where "Solve it" was, so
// the second tap used to throw away the right first move.
test('double tapping Solve it on returning keeps the right first move', async ({ page }) => {
  await openOn(page, MONDAY);
  await toFinish(page);
  await reloadPage(page);
  const b = (await solveIt(page).boundingBox())!;
  for (let n = 0; n < 2; n++) {
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(80);
  }
  await expectScreen(page, 'daily-finish');
});

// The Poster button used to lead to yesterday's poster after midnight, and it stayed.
test('Poster after midnight leads to the new day once the page is looked at again', async ({ page }) => {
  await openOn(page, '2027-01-04T23:59:00');
  await solveIt(page).tap();
  await page.clock.setFixedTime(new Date('2027-01-05T00:01:00'));
  await button(page, 'Poster').tap();
  await expectScreen(page, 'daily-poster');
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page.getByText('Tuesday 5 January')).toBeVisible();
});

// 390 x 664 is about a 390 px iPhone with Safari's bars. The queen used to lose her crown.
test('the mating piece on the result is whole at 390 x 664', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  await solvePuzzle(page, 2027, 1, 4);
  const cut = await page.evaluate(() => {
    const svg = document.querySelector('h1 svg')!;
    const piece = svg.querySelector('path')!.getBoundingClientRect();
    return svg.getBoundingClientRect().top - piece.top;
  });
  expect(cut, 'pixels of the piece above its picture').toBeLessThanOrEqual(1);
});

// The note used to keep saying "One more to mate."
test('the note under Checkmate no longer asks for a mate', async ({ page }) => {
  await openOn(page, MONDAY);
  await toFinish(page);
  const [from, to] = (await matesOnScreen(page))[0]!;
  await tapMove(page, from, to);
  await expect(headline(page)).toHaveText(/Check\s*mate/, { timeout: 2000 });
  expect(await page.locator('.play-note').innerText()).not.toContain('One more to mate');
});

// The headline used to change about 100 ms before the board took taps.
test('the board takes a tap as soon as it says Now finish it', async ({ page }) => {
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  await tapMove(page, monday.from, monday.to);
  await expect(headline(page)).toHaveAccessibleName('Their turn');
  await page.evaluate(() => new Promise<void>((done) => {
    const look = () => {
      if (document.documentElement.dataset.screen !== 'daily-finish') { requestAnimationFrame(look); return; }
      document.querySelector<HTMLElement>('button[aria-label^="c8,"]')!.click();
      done();
    };
    look();
  }));
  await expect(square(page, 2)).toHaveAccessibleName(/picked up/);
});

// The player has only one king.
test('the result says "the king" when the king gives mate', async ({ page }) => {
  await openOn(page, '2027-09-25T12:00:00');
  await solveIt(page).tap();
  const p = puzzleFor(2027, 9, 25);
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
  const king = (await readBoard(page)).indexOf('K');
  const [from, to] = (await matesOnScreen(page)).find(([f]) => f === king)!;
  await tapMove(page, from, to);
  await expectScreen(page, 'daily-solved');
  await expect(page.getByText(/then the king gives mate/)).toBeVisible();
});

test('Start again works soon after the board opens, and at once after a square is pressed', async ({ page }) => {
  await openOn(page, MONDAY);
  await toFinish(page);
  await button(page, 'Poster').tap();
  await solveIt(page).tap();
  await expectScreen(page, 'daily-finish');
  await page.waitForTimeout(450);
  await button(page, 'Start again').tap();
  await expectScreen(page, 'daily-board');
  expect(await readBoard(page)).toBe(monday.board);
});

test('the result keeps its piece whole and clear of the headline through rotation and Back and Forward', async ({ page }) => {
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  await solvePuzzle(page, 2027, 1, 4);
  const look = () => page.evaluate(() => {
    const svg = document.querySelector('h1 svg')!;
    const box = (q: string) => svg.querySelector(q)!.getBoundingClientRect();
    const piece = box('path');
    const words = [...svg.querySelectorAll('text')].map((t) => t.getBoundingClientRect());
    return {
      whole: piece.top >= svg.getBoundingClientRect().top - 1 && piece.left >= -1 && piece.right <= innerWidth + 1,
      // Above the words, or at their left on a phone held sideways. The first line's text box starts about a fifth above its letters.
      clear: piece.bottom <= words[0]!.top + words[0]!.height * 0.25 || words.every((w) => piece.right <= w.left),
      size: Math.round(piece.height), sideways: document.documentElement.scrollWidth > innerWidth,
    };
  });
  const first = await look();
  for (const [width, height] of [[844, 390], [390, 844], [390, 664], [320, 568], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100); // the page fits itself again just after a turn
    await expect.poll(look, `${width} x ${height}`).toMatchObject({ whole: true, clear: true, sideways: false });
  }
  await expect.poll(look).toEqual(first);
  await page.goBack();
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goForward();
  await expectScreen(page, 'daily-solved');
  await expect.poll(look).toMatchObject({ whole: true, clear: true, sideways: false });
});

test('storage that fills up halfway still remembers the solve until the page closes', async ({ page }) => {
  const errors = watchErrors(page);
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  await tapMove(page, ...WRONG);
  await expectScreen(page, 'daily-wrong');
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await solvePuzzle(page, 2027, 1, 4);
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  await seeResult(page).tap();
  await expectScreen(page, 'daily-solved');
  await expect(headline(page)).toHaveAccessibleName('Second try');
  expect(errors).toEqual([]);
});

// A second tap on the same piece used to put it down again.
test('a quick double or triple tap on a piece leaves it picked up, a slow second tap puts it down', async ({ page }) => {
  await openOn(page, MONDAY);
  await solveIt(page).tap();
  await expectScreen(page, 'daily-board');
  await page.waitForTimeout(450);
  await square(page, monday.from).dblclick();
  await expect(square(page, monday.from)).toHaveAccessibleName(/picked up/);
  await page.waitForTimeout(450);
  await square(page, monday.from).tap();
  await expect(square(page, monday.from)).not.toHaveAccessibleName(/picked up/);
  await page.waitForTimeout(450);
  await square(page, monday.from).click({ clickCount: 3 });
  await expect(square(page, monday.from)).toHaveAccessibleName(/picked up/);
  await square(page, monday.to).dblclick();
  await readyToFinish(page);
  await expect(square(page, monday.to)).toHaveAccessibleName(/your/);
});

test('Back and Forward move the focus to the headline on weekday screens and help, a first load does not', async ({ page }) => {
  const reach = async (screen: string) => {
    await expectScreen(page, screen);
    await expect(headline(page)).toBeFocused();
  };
  await openOn(page, MONDAY);
  await expect(page.locator('body')).toBeFocused();
  await button(page, 'Help').tap();
  await page.goBack();
  await reach('daily-poster');
  await page.goForward();
  await reach('help');
  await page.goBack();
  await reach('daily-poster');
  await page.waitForTimeout(450);
  await solveIt(page).tap();
  await page.goBack();
  await reach('daily-poster');
  await page.goForward();
  await reach('daily-board');
  await solvePuzzle(page, 2027, 1, 4);
  await page.goBack();
  await reach('daily-poster');
  await page.goForward();
  await reach('daily-solved');
});

// Was a bug, found on the Beat board: with reduced motion the result cut in before the mate was announced or seen.
test('with reduced motion the mate that ends the puzzle is announced, and stays on screen for a moment', async ({ page }) => {
  await listen(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openOn(page, '2027-01-04T12:00:00');
  await solveIt(page).tap();
  const p = puzzleFor(2027, 1, 4);
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
  const [from, to] = (await matesOnScreen(page))[0]!;
  await showsLastBoard(page);
  await tapMove(page, from, to);
  await expectScreen(page, 'daily-solved');
  expect(await lastBoardFor(page)).toBeGreaterThan(400);
  expect(await said(page)).toMatch(/mate/i);
});
