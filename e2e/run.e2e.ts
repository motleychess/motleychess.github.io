import { test, expect, type Page } from '@playwright/test';
import { allMoves, apply, ending, matesNow, mateInTwo, parse, points } from '../kit/src/chess.js';
import { btn, move, said } from './beat';
import { headline, readBoard, square, squareName, watchErrors, openPage, reloadPage } from './helpers';
import { afterReply, at, flipMove, flipped, MATES, openBefore, openRound, pause, PLAY, record, ROUNDS, runPhone, runTurn, savedRun, sorted, start, stored, strip, strongMove } from './run';

// Step 7, The Run. "Done when": a run survives closing the page mid-game, and the opponent never misses a mate in two.

const { win, lose, loseAlone, promoted, stalemate, repetition, fifty } = ROUNDS;
const none = (page: Page) => btn(page, 'Take none, score double');
const mine = (board: string) => sorted(board.replace(/[^QRBNP]/g, '').toLowerCase());
const seven = { round: 7, score: 26 };

// --- Done when ------------------------------------------------------------------------------

test('done when, 1: the run survives closing the page at every stage', async ({ page, context }) => {
  test.setTimeout(90_000);
  await start(page, null);
  await btn(page, 'Run').tap();
  await at(page, 'run-start');
  const armies = [await strip(page, 'You'), await strip(page, 'Them')];
  let now = page;
  const reopen = async () => {
    await now.close();
    now = await context.newPage();
    await now.emulateMedia({ reducedMotion: 'reduce' });
    await openPage(now, '/');
    await pause(now);
  };
  await reopen(); // before the first move
  await btn(now, 'Run').tap();
  await at(now, 'run-start');
  expect([await strip(now, 'You'), await strip(now, 'Them')]).toEqual(armies);
  await pause(now);
  await btn(now, 'Start the run').tap();
  await at(now, 'run-board');
  let board = await readBoard(now);
  for (let i = 0; i < 3; i++) { // closed after a reply
    board = (await runTurn(now, strongMove(board)))!;
    await reopen();
    await openRound(now);
    expect(await readBoard(now)).toBe(board);
  }
  // Closed at once after a move, while they think: the reply comes on the way back, once.
  const m = strongMove(board), moved = apply(parse(board), m[0], m[1]).map((p) => p ?? '.').join('');
  await move(now, m);
  await reopen();
  expect((await stored(now))!.current!.game!.line).toHaveLength(7);
  await openRound(now);
  board = (await afterReply(now, moved))!;
  await now.waitForTimeout(800);
  expect(await readBoard(now)).toBe(board);
  expect((await stored(now))!.current!.game!.line).toHaveLength(8);
});

// Compared with the kit, which looks at the board from the other side.
for (let part = 0; part < 6; part++) {
  test(`done when, 2: the opponent gives every mate in one and in two, part ${part + 1}`, async ({ browser }) => {
    test.setTimeout(240_000);
    let ones = 0, twos = 0;
    for (const [i, fix] of MATES.entries()) {
      if (i % 6 !== part) continue;
      const page = await runPhone(browser);
      await start(page, record(savedRun(fix)));
      const b = fix.line.reduce((x, c) => apply(x, Math.floor(c / 64), c % 64), parse(fix.start)), text = b.map((p) => p ?? '.').join('');
      const now = matesNow(flipped(b)).map(flipMove), two = now.length ? [] : mateInTwo(flipped(b)).map(flipMove);
      expect(now.length + two.length, `position ${i} has a mate`).toBeGreaterThan(0);
      await openRound(page);
      let after = await afterReply(page, text);
      const { line } = (await stored(page))!.current?.game ?? {};
      if (now.length) {
        ones++;
        expect(after, `position ${i}: mate now`).toBeNull();
        await at(page, 'run-end');
        await expect(page.getByText(/finished it/)).toBeVisible();
      } else {
        twos++;
        const code = line!.at(-1)!;
        expect(two, `position ${i}: ${squareName(code >> 6)}${squareName(code % 64)} forces mate`).toContainEqual([code >> 6, code % 64]);
        const moves = allMoves(parse(after!), true) as [number, number][];
        after = await runTurn(page, moves[(i * 7) % moves.length]!);
        expect(after, `position ${i}: then mate`).toBeNull();
        await at(page, 'run-end');
        await expect(page.getByText(/finished it/)).toBeVisible();
      }
      await page.context().close();
    }
    console.log(`part ${part + 1}: ${ones} mates in one, ${twos} mates in two, all given`);
  });
}

// --- Whole runs -------------------------------------------------------------------------------

test('a whole run by touch: survivors, taking, doubling, the score, "Fell at" and a new run', async ({ page }) => {
  test.setTimeout(400_000);
  const errors = watchErrors(page);
  await page.addInitScript(() => { Math.random = () => 0.2773; }); // the same run every time
  await start(page, null);
  await btn(page, 'Run').tap();
  await at(page, 'run-start');
  let score = 0, double = false, army = (await strip(page, 'You')).alive.replace('k', ''), colours = '', round = 1;
  expect(army).toHaveLength(15);
  for (; ; round++) {
    await at(page, round === 1 ? 'run-start' : 'run-round');
    const you = await strip(page, 'You'), them = await strip(page, 'Them');
    expect(you.alive.replace('k', '')).toBe(sorted(army));
    expect([them.points, them.alive.length]).toEqual([16 + 4 * round, 15]);
    const colour = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(colour).toBe(colours ||= colour);
    if (round > 1) await expect(page.getByText(double ? /^Round \w+, double$/ : /^Round \w+$/)).toBeVisible();
    await pause(page);
    await btn(page, PLAY).tap();
    await at(page, 'run-board');
    let board: string | null = await readBoard(page), last = board;
    expect(mine(board)).toBe(sorted(army));
    const seen = new Set<string>();
    for (let k = 0; board && k < 120; k++) {
      let m: readonly number[] = strongMove(board);
      if (seen.has(board)) { const all = allMoves(parse(board), true) as [number, number][]; m = all[(k * 7) % all.length]!; }
      seen.add(board);
      last = apply(parse(board), m[0]!, m[1]!).map((p) => p ?? '.').join('');
      board = await runTurn(page, m);
    }
    await at(page, /run-(pick|end)/);
    if (await page.evaluate(() => document.documentElement.dataset.screen === 'run-end')) break;
    score += round * (double ? 2 : 1);
    army = mine(last); // it gave mate, so nothing was taken after it
    expect((await stored(page))!.current).toMatchObject({ round, score, game: null });
    expect(sorted((await stored(page))!.current!.army)).toBe(army);
    await pause(page);
    double = round % 2 === 0;
    if (double) await none(page).tap();
    else {
      const panels = page.getByRole('button', { name: /^Take the / });
      await expect(panels).toHaveCount(3);
      const piece = (await panels.first().getAttribute('aria-label'))!.slice(9);
      await panels.first().tap();
      if (army.length > 14) army = army.replace(['p', 'n', 'b', 'r', 'q'].find((p) => army.includes(p))!, '');
      army += { knight: 'n', bishop: 'b', rook: 'r', queen: 'q' }[piece]!;
    }
  }
  expect(round).toBeGreaterThan(2);
  await expect(page.getByText(`Score ${score}.`)).toBeVisible();
  await expect(page.getByText(/^Best: \w+$/)).toBeVisible();
  expect(await stored(page)).toEqual({ current: null, best: round });
  await pause(page);
  await btn(page, 'New run').tap();
  await at(page, 'run-start');
  expect((await stored(page))!.current).toMatchObject({ round: 1, score: 0 });
  console.log(`a run of ${round} rounds, score ${score}`);
  expect(errors).toEqual([]);
});

test('by keyboard only: a round won, a panel, a round lost, Share, and a new run', async ({ page }) => {
  test.setTimeout(60_000);
  await start(page, record(savedRun(win)));
  const focused = () => page.evaluate(() => { const a = document.activeElement!; return a.getAttribute('aria-label') ?? a.textContent!.trim(); });
  const press = async (name: string | RegExp) => {
    for (let i = 0; i < 90; i++) {
      const f = await focused();
      if (typeof name === 'string' ? f === name : name.test(f)) {
        const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement!); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; });
        expect(ring, `focus ring on ${f}`).toBe(true);
        return page.keyboard.press(i % 2 ? 'Enter' : 'Space');
      }
      await page.keyboard.press('Tab');
    }
    throw new Error(`cannot reach ${name}`);
  };
  // Tab reaches the board once; the arrows walk over it.
  const walk = async (to: number) => {
    for (let i = 0; !/^[a-h][1-8],/.test(await focused()); i++) { expect(i).toBeLessThan(6); await page.keyboard.press('Tab'); }
    for (let i = 0; i < 20; i++) {
      const f = await focused(), x = 'abcdefgh'.indexOf(f[0]!), y = 8 - +f[1]!, X = to % 8, Y = to >> 3;
      if (x === X && y === Y) return page.keyboard.press('Enter');
      await page.keyboard.press(x < X ? 'ArrowRight' : x > X ? 'ArrowLeft' : y < Y ? 'ArrowDown' : 'ArrowUp');
    }
    throw new Error(`cannot walk to ${squareName(to)}`);
  };
  const play = async ([f, t]: readonly number[]) => { await walk(f!); await walk(t!); };
  await press('Run');
  await at(page, 'run-round');
  await expect(headline(page)).toBeFocused();
  await press('Carry on');
  await at(page, 'run-board');
  await play(win.last);
  await at(page, 'run-pick');
  await expect(headline(page)).toBeFocused();
  await press(/^Take the/);
  await at(page, 'run-round');
  await expect(headline(page)).toBeFocused();
  await press(/^Play round five/);
  await at(page, 'run-board');
  // Badly, until it is over: into a mate where there is one.
  for (let i = 0, b: string | null = await readBoard(page); b; i++) {
    const all = allMoves(parse(b), true) as [number, number][];
      await play(all.find(([f, t]) => matesNow(flipped(apply(parse(b!), f, t))).length) ?? all[(i * 13) % all.length]!);
    b = await afterReply(page, b);
  }
  if (await page.evaluate(() => document.documentElement.dataset.screen === 'run-end')) {
    await expect(headline(page)).toBeFocused();
    await press('Share');
    await expect(page.locator('dialog[open]')).toBeVisible(); // it opens once the picture is ready
    await page.keyboard.press('Escape');
    await press('New run');
    await at(page, 'run-start');
    await expect(headline(page)).toBeFocused();
  }
});

// Every round won used to leave one more step in the history, each showing the same poster of the round now.
test('Back on the poster of round four leaves The Run at once, not after one press for each round won', async ({ page }) => {
  test.setTimeout(60_000);
  await start(page, record(savedRun(win, { round: 2, score: 1 })));
  await btn(page, 'Run').tap();
  for (let won = 0; won < 3; won++) {
    // The next round, one move before its win.
    if (won) await page.evaluate((v) => localStorage.setItem('motley', v), record(savedRun(win, { round: 2 + won, score: ((2 + won) * (1 + won)) / 2 })));
    await at(page, 'run-round');
    await pause(page);
    await btn(page, PLAY).tap();
    await at(page, 'run-board');
    await move(page, win.last);
    await at(page, 'run-pick');
    await pause(page);
    await none(page).tap();
    await at(page, 'run-round');
  }
  let backs = 0;
  for (; backs < 8 && !(await page.evaluate(() => document.documentElement.dataset.screen === 'daily-poster')); backs++) {
    await page.goBack();
    await page.waitForTimeout(200);
  }
  expect(backs, 'presses of Back to leave').toBe(1);
});

test('one Back leaves The Run after Take one, a reload and New run, and from a board it goes to its poster', async ({ page }) => {
  const errors = watchErrors(page);
  await openBefore(page, win);
  await page.goBack(); // within a round
  await at(page, 'run-round');
  await page.goForward();
  await at(page, 'run-board');
  await move(page, win.last);
  await at(page, 'run-pick');
  await pause(page);
  await page.getByRole('button', { name: /^Take the / }).first().tap();
  await at(page, 'run-round');
  await page.goForward(); // "Take one" is over: still the poster, and no step more
  await page.waitForTimeout(300);
  await at(page, 'run-round');
  await expect(headline(page)).toBeFocused();
  await page.goBack();
  await at(page, 'daily-poster');

  await btn(page, 'Run').tap();
  await at(page, 'run-round');
  await pause(page);
  await btn(page, PLAY).tap();
  await at(page, 'run-board');
  await reloadPage(page); // opens today's poster
  await at(page, 'daily-poster');
  await btn(page, 'Run').tap();
  await at(page, 'run-round');
  await page.goBack();
  await at(page, 'daily-poster');

  await openBefore(page, lose, seven, 9);
  await move(page, lose.last);
  await at(page, 'run-end');
  await pause(page);
  await btn(page, 'New run').tap();
  await at(page, 'run-start');
  await pause(page);
  await btn(page, 'Start the run').tap();
  await at(page, 'run-board');
  await page.goBack();
  await at(page, 'run-start');
  await page.goBack();
  await at(page, 'daily-poster');
  expect(errors).toEqual([]);
});

// --- Endings ------------------------------------------------------------------------------------

test('a win adds the round to the score, keeps the survivors, and cannot be played or chosen twice', async ({ page }) => {
  const errors = watchErrors(page);
  await openBefore(page, win);
  const b = await readBoard(page), alive = mine(apply(parse(b), win.last[0], win.last[1]).map((p) => p ?? '.').join(''));
  await move(page, win.last);
  await at(page, 'run-pick');
  expect(await said(page)).toMatch(/Checkmate\. You win\./);
  await expect(headline(page)).toHaveAccessibleName('Take one');
  await expect(page.getByText('Round four won')).toBeVisible();
  const won = (await stored(page))!.current!;
  expect(won).toMatchObject({ round: 4, score: 10, game: null });
  expect(sorted(won.army)).toBe(alive);
  // Back from "Take one" goes to the poster before the board, which gives its place to where the run stands.
  await page.goBack();
  await at(page, 'run-pick');
  await page.goForward();
  await at(page, 'run-pick');
  const offers = () => page.getByRole('button', { name: /^Take the / }).evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')));
  const three = await offers();
  await reloadPage(page);
  await btn(page, 'Run').tap();
  await at(page, 'run-pick');
  expect(await offers()).toEqual(three);
  await pause(page);
  await page.getByRole('button', { name: three[1]! }).tap();
  await at(page, 'run-round');
  const five = (await stored(page))!.current!, taken = { knight: 'n', bishop: 'b', rook: 'r', queen: 'q' }[three[1]!.slice(9)]!;
  expect(five).toMatchObject({ round: 5, score: 10, double: false });
  expect(sorted(five.army)).toBe(sorted(alive + taken));
  for (const go of ['goBack', 'goForward', 'goBack'] as const) { await page[go](); await page.waitForTimeout(150); }
  expect((await stored(page))!.current).toEqual(five);
  expect(errors).toEqual([]);
});

test('taking none doubles the next round, and only that one', async ({ page }) => {
  await openBefore(page, win, { double: true });
  await move(page, win.last);
  await at(page, 'run-pick');
  expect((await stored(page))!.current).toMatchObject({ score: 6 + 8, double: false });
  await pause(page);
  await none(page).tap();
  await at(page, 'run-round');
  await expect(page.getByText('Round five, double')).toBeVisible();
  expect((await stored(page))!.current).toMatchObject({ score: 14, double: true, round: 5 });
});

test('a promoted queen goes on as a queen', async ({ page }) => {
  await openBefore(page, promoted);
  const b = await readBoard(page), army = mine(apply(parse(b), promoted.last[0], promoted.last[1]).map((p) => p ?? '.').join(''));
  expect(army.split('q').length).toBeGreaterThan(promoted.army.split('q').length - 0);
  await move(page, promoted.last);
  await at(page, 'run-pick');
  await pause(page);
  await none(page).tap();
  await at(page, 'run-round');
  expect((await strip(page, 'You')).alive.replace('k', '')).toBe(army);
  await pause(page);
  await btn(page, PLAY).tap();
  await at(page, 'run-board');
  expect(mine(await readBoard(page))).toBe(army);
});

test('a loss: "Fell at seven", what finished it, who still stands, the best round; Back and Forward do not revive it', async ({ page }) => {
  await openBefore(page, lose, seven, 9);
  await move(page, lose.last);
  await at(page, 'run-end');
  expect(await said(page)).toMatch(/They play .*Checkmate\. You lose\./);
  await expect(headline(page)).toHaveAccessibleName('Fell at seven');
  await expect(page.getByText(/^Score 26\. (The king|A \w+) finished it, with \w+ (pawn|knight|bishop|rook|queen)s? still standing\.$/)).toBeVisible();
  await expect(page.getByText('Best: nine', { exact: true })).toBeVisible();
  expect(await stored(page)).toEqual({ current: null, best: 9 });
  await page.goBack(); // the poster of a round that is over: a new run stands there
  await at(page, 'run-start');
  const fresh = (await stored(page))!.current!;
  expect(fresh).toMatchObject({ round: 1, score: 0 });
  await page.goForward();
  await at(page, 'run-end');
  await expect(page.getByText(/^Score 26\./)).toBeVisible();
  await pause(page);
  await btn(page, 'New run').tap();
  await at(page, 'run-start');
  expect((await stored(page))!.current).toEqual(fresh);
  await reloadPage(page);
  await at(page, 'daily-poster');
});

test('a loss with nobody left, a new best, and past round fifteen', async ({ browser }) => {
  let page = await runPhone(browser);
  await openBefore(page, loseAlone, seven, 3);
  await move(page, loseAlone.last);
  await at(page, 'run-end');
  await expect(page.getByText(/with only your king standing\.$/)).toBeVisible();
  await expect(page.getByText('Best: seven', { exact: true })).toBeVisible();
  await page.context().close();
  page = await runPhone(browser);
  await openBefore(page, lose, { round: 17, score: 140 });
  await expect(page.getByText('Round 17')).toBeVisible();
  await move(page, lose.last);
  await at(page, 'run-end');
  await expect(headline(page)).toHaveAccessibleName('Got there');
  await expect(page.getByText(/^Round 17, score 140\. (The king|A \w+) finished it\.$/)).toBeVisible();
  await page.context().close();
});

for (const [kind, fix] of Object.entries({ stalemate, repetition, 'fifty moves': fifty })) {
  test(`a draw by ${kind} ends the run`, async ({ page }) => {
    await openBefore(page, fix, seven);
    await move(page, fix.last);
    await at(page, 'run-end');
    expect(await said(page)).toMatch(/A draw\. Nobody wins\./);
    await expect(headline(page)).toHaveAccessibleName('Fell at seven');
    await expect(page.getByText(/^Score 26\. A draw ended it, with .* standing\.$/)).toBeVisible();
    expect(await stored(page)).toEqual({ current: null, best: 7 });
  });
}

// --- Rough use --------------------------------------------------------------------------------------

test('double taps on the Run tab, Play, a panel, none, Leave and New run do one thing', async ({ page }) => {
  const errors = watchErrors(page);
  const twice = async (b: ReturnType<typeof btn>) => { const r = (await b.boundingBox())!; const x = r.x + r.width / 2, y = r.y + r.height / 2; await page.touchscreen.tap(x, y); await page.waitForTimeout(60); await page.touchscreen.tap(x, y); await page.waitForTimeout(600); };
  await start(page, record(savedRun(win, { game: null, score: 10 })));
  await twice(btn(page, 'Run'));
  await at(page, 'run-pick');
  for (const b of [none(page), page.getByRole('button', { name: /^Take the / }).nth(1)]) {
    await twice(b);
    await at(page, 'run-round');
    expect((await stored(page))!.current).toMatchObject({ round: 5, game: { line: [] } });
    await page.evaluate((v) => localStorage.setItem('motley', v), record(savedRun(win, { game: null, score: 10 })));
    await openPage(page, '/');
    await btn(page, 'Run').tap();
    await at(page, 'run-pick');
    await pause(page);
  }
  await none(page).tap();
  await at(page, 'run-round');
  await pause(page);
  await twice(btn(page, PLAY));
  await at(page, 'run-board');
  await expect(headline(page)).toHaveText(/Your\s*move/);
  await twice(btn(page, 'Leave for now'));
  await at(page, 'run-round'); // one step down, not two
  await page.goBack();
  await at(page, 'daily-poster');
  expect(errors).toEqual([]);
});

test('two different panels tapped at once: the first one counts', async ({ page }) => {
  await start(page, record(savedRun(win, { game: null, score: 10, army: 'qrnn' })));
  await btn(page, 'Run').tap();
  await at(page, 'run-pick');
  await pause(page);
  const first = await page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLButtonElement>('.offers button')], name = all[0]!.getAttribute('aria-label')!;
    for (const b of all) b.click();
    return name;
  });
  await at(page, 'run-round');
  const run = (await stored(page))!.current!;
  expect(run.round).toBe(5);
  expect(sorted(run.army)).toBe(sorted('qrnn' + { knight: 'n', bishop: 'b', rook: 'r', queen: 'q' }[first.slice(9)]!));
});

test('taps and leaving while they think change nothing, and the reply comes once', async ({ page }) => {
  const errors = watchErrors(page);
  await openBefore(page, win);
  const b = await readBoard(page), all = allMoves(parse(b), true) as [number, number][], m = strongMove(b)[0] === win.last[0] ? all.find(([f, t]) => ending(apply(parse(b), f, t), false) === '')! : strongMove(b);
  const n = win.line.length;
  await move(page, m);
  const moved = await readBoard(page);
  for (const [f, t] of (allMoves(parse(moved), true) as [number, number][]).slice(0, 4)) { await square(page, f).tap(); await square(page, t).tap(); }
  await afterReply(page, moved);
  await page.waitForTimeout(700);
  expect((await stored(page))!.current!.game!.line).toHaveLength(n + 2);
  const m2 = strongMove(await readBoard(page));
  await move(page, m2);
  const waiting = await readBoard(page);
  await btn(page, 'Leave for now').tap();
  await at(page, 'run-round');
  await page.waitForTimeout(1200);
  expect((await stored(page))!.current!.game!.line).toHaveLength(n + 3); // no reply while away
  await btn(page, PLAY).tap();
  await at(page, 'run-board');
  await afterReply(page, waiting);
  expect((await stored(page))!.current!.game!.line).toHaveLength(n + 4);
  expect(errors).toEqual([]);
});

test('Leave for now goes to The Run’s poster, Play there brings back the same board, and Back leaves The Run', async ({ page }) => {
  const errors = watchErrors(page);
  for (const poster of ['run-start', 'run-round'] as const) {
    if (poster === 'run-start') { await start(page, null); await openRound(page); } else await openBefore(page, win);
    const before = await readBoard(page), quiet = (allMoves(parse(before), true) as [number, number][]).find(([f, t]) => ending(apply(parse(before), f, t), false) === '')!;
    const b = (await runTurn(page, quiet))!;
    const line = (await stored(page))!.current!.game!.line;
    await btn(page, 'Leave for now').tap();
    await at(page, poster);
    await expect(btn(page, PLAY)).toHaveAccessibleName(/^Carry on/);
    await pause(page);
    await btn(page, PLAY).tap();
    await at(page, 'run-board');
    expect(await readBoard(page)).toBe(b);
    expect((await stored(page))!.current!.game!.line).toEqual(line);
    await btn(page, 'Leave for now').tap();
    await at(page, poster);
    await page.goBack();
    await at(page, 'daily-poster');
  }
  expect(errors).toEqual([]);
});

test('Leave during the last move does not lose the win or the end', async ({ browser }) => {
  for (const [fix, screen] of [[win, 'run-pick'], [stalemate, 'run-end']] as const) {
    const page = await runPhone(browser);
    await openBefore(page, fix, fix === win ? {} : seven);
    await move(page, fix.last);
    await btn(page, 'Leave for now').tap();
    await at(page, screen);
    await page.context().close();
  }
});

test('Back and reload during the move that wins lead to "Take one"', async ({ browser }) => {
  for (const how of ['goBack', 'reload'] as const) {
    const page = await runPhone(browser);
    await openBefore(page, win);
    await move(page, win.last);
    await page[how]();
    if (how === 'reload') await btn(page, 'Run').tap();
    await at(page, 'run-pick');
    await page.waitForTimeout(1200);
    await at(page, 'run-pick');
    await page.context().close();
  }
});

test('two tabs: a round won in one moves the other on, and nothing is won twice', async ({ page, context }) => {
  const errors = watchErrors(page);
  await openBefore(page, win);
  const other = await context.newPage();
  await other.emulateMedia({ reducedMotion: 'reduce' });
  await openPage(other, '/');
  await openRound(other);
  await move(page, win.last);
  await at(page, 'run-pick');
  await pause(page);
  await none(page).tap();
  await at(page, 'run-round');
  const now = (await stored(page))!.current;
  // The round is over. The other tab has seen it by itself, or does when a move is tried.
  if (await other.evaluate(() => document.documentElement.dataset.screen === 'run-board')) await move(other, win.last).catch(() => {});
  await at(other, 'run-round');
  expect((await stored(other))!.current).toEqual(now);
  expect(errors).toEqual([]);
});

const block = (kind: string) => {
  if (kind === 'blocked') Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('no', 'SecurityError'); } });
  else if (kind === 'full') Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
};
for (const kind of ['blocked', 'full']) {
  test(`with storage ${kind} a run can be played, left and carried on in the same visit`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(block, kind);
    await start(page, null);
    await openRound(page);
    let b = (await runTurn(page, strongMove(await readBoard(page))))!;
    b = (await runTurn(page, strongMove(b)))!;
    await btn(page, 'Leave for now').tap();
    await at(page, 'run-start');
    await pause(page);
    await openRound(page);
    expect(await readBoard(page)).toBe(b);
    expect(errors).toEqual([]);
  });
}

const good = savedRun(win);
for (const [kind, run] of Object.entries({
  'not a run': 7, 'an empty object': {}, 'a list': [], 'a newer version': { ...good, v: 2 }, 'no colours': { ...good, look: null }, 'colours that do not exist': { ...good, look: { paletteIndex: 99, flip: false, low: false } },
  'another army': { ...good, army: 'qqqqq' }, 'HTML as the army': { ...good, army: '<img src=x onerror=alert(1)>' }, 'an illegal move': { ...good, game: { ...good.game, line: [0], moves: 1 } }, 'a round of zero': { ...good, round: 0 },
  'an impossible score': { ...good, score: 9999 }, 'a game that is text': { ...good, game: 'x' }, 'a negative seed': { ...good, seed: -1 }, 'no army at "Take one"': { ...good, army: '', game: null },
})) {
  test(`a saved run with ${kind} counts as none`, async ({ page }) => {
    const errors = watchErrors(page);
    await start(page, record(run, 6));
    await btn(page, 'Run').tap();
    await at(page, 'run-start');
    await expect(headline(page)).toHaveAccessibleName('Round one');
    expect(await stored(page)).toMatchObject({ current: { round: 1, score: 0 }, best: 6 });
    expect(errors).toEqual([]);
  });
}

test('midnight during a run, also onto a Sunday, changes nothing', async ({ page }) => {
  const errors = watchErrors(page);
  await openBefore(page, win);
  const b = await readBoard(page);
  await page.clock.setFixedTime(new Date('2027-02-14T00:00:01'));
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); });
  await page.waitForTimeout(300);
  await at(page, 'run-board');
  expect(await readBoard(page)).toBe(b);
  await pause(page);
  await btn(page, 'Leave for now').tap();
  await at(page, 'run-round'); // The Run's poster, not Sunday's
  await pause(page);
  await btn(page, PLAY).tap();
  await at(page, 'run-board');
  expect(await readBoard(page)).toBe(b);
  await move(page, win.last);
  await at(page, 'run-pick');
  expect(errors).toEqual([]);
});

test('the samples of The Run can be played without touching the saved run', async ({ page }) => {
  await start(page, record(savedRun(win), 3));
  const before = await stored(page);
  await openPage(page, '/?screen=run-round');
  await at(page, 'run-round');
  await btn(page, PLAY).tap();
  await at(page, 'run-board');
  await runTurn(page, strongMove(await readBoard(page)));
  await openPage(page, '/?screen=run-pick');
  await none(page).tap();
  await at(page, 'run-round');
  expect(await stored(page)).toEqual(before);
});

// --- Sharing, offline ------------------------------------------------------------------------------------

test('sharing the end with the phone’s share sheet: one picture and the message, also when tapped twice', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { calls: ShareData[] };
    w.calls = [];
    navigator.canShare = () => true;
    navigator.share = async (d) => { w.calls.push(d!); await new Promise((r) => setTimeout(r, 300)); };
  });
  await openBefore(page, lose, seven);
  await move(page, lose.last);
  await at(page, 'run-end');
  await page.waitForTimeout(500);
  await btn(page, 'Share').dblclick();
  await expect.poll(() => page.evaluate(() => (window as unknown as { calls: ShareData[] }).calls.length)).toBe(1);
  const d = await page.evaluate(async () => {
    const [c] = (window as unknown as { calls: ShareData[] }).calls, f = c!.files![0]!, p = await createImageBitmap(f);
    return { text: `${c!.text ?? ''} ${c!.url ?? ''}`, name: f.name, type: f.type, size: [p.width, p.height] };
  });
  expect(d).toMatchObject({ type: 'image/png', size: [1080, 1920], name: 'motley-chess-round-seven.png' });
  expect(d.text).toMatch(/fell at round seven\. Score 26\. ?.*http:\/\/localhost/);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => (window as unknown as { calls: ShareData[] }).calls.length)).toBe(1);
});

test('sharing the end without a share sheet: save and copy, then one Back leaves', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { (window as unknown as { copied: string }).copied = t; } } });
  });
  await openBefore(page, repetition, seven);
  await move(page, repetition.last);
  await at(page, 'run-end');
  await pause(page);
  await btn(page, 'Share').tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  await pause(page);
  const [file] = await Promise.all([page.waitForEvent('download'), btn(page, 'Save image').tap()]);
  expect(file.suggestedFilename()).toBe('motley-chess-round-seven.png');
  await btn(page, 'Copy link').tap();
  await expect(btn(page, 'Copied')).toBeVisible();
  await btn(page, 'Close').tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goBack();
  await at(page, 'run-start');
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('after the first visit a run works offline, reload included', async ({ page, context }) => {
    const errors = watchErrors(page);
    await start(page, null);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller || caches.keys().then((k) => k.length > 0))).toBeTruthy();
    await context.setOffline(true);
    await reloadPage(page);
    await openRound(page);
    const b = (await runTurn(page, strongMove(await readBoard(page))))!;
    await reloadPage(page);
    await openRound(page);
    expect(await readBoard(page)).toBe(b);
    expect(errors).toEqual([]);
  });
});

// --- Motion, words, sizes ----------------------------------------------------------------------------------

test('with reduced motion nothing slides, and the last position stays a moment', async ({ page }) => {
  await openBefore(page, lose, seven);
  await page.evaluate(() => {
    const w = window as unknown as { moving: number };
    w.moving = 0;
    const look = () => { if (document.getAnimations().some((a) => a.playState === 'running')) w.moving++; requestAnimationFrame(look); };
    look();
  });
  const began = Date.now();
  await move(page, lose.last);
  await at(page, 'run-end');
  expect(Date.now() - began).toBeGreaterThan(900); // 500 ms of thought, then the mate
  expect(await page.evaluate(() => (window as unknown as { moving: number }).moving)).toBe(0);
});

test('with motion on, the reply comes after the wait and the run ends', async ({ page }) => {
  await start(page, record(savedRun(lose, seven)), 'no-preference');
  await openRound(page);
  await move(page, lose.last);
  await at(page, 'run-end');
  await expect(headline(page)).toHaveAccessibleName('Fell at seven');
});

test('words for screen readers: armies, lost pieces, panels, moves', async ({ page }) => {
  await start(page, record(savedRun(win, { lost: 'nnppb' })));
  await btn(page, 'Run').tap();
  await at(page, 'run-round');
  const b = parse(win.start);
  expect(await strip(page, 'You')).toEqual({ points: points(b, true), alive: sorted('k' + win.army), lost: 'bnnpp' });
  await pause(page);
  await btn(page, PLAY).tap();
  await at(page, 'run-board');
  await expect(headline(page)).toBeFocused();
  await square(page, win.last[0]).tap();
  await expect.poll(() => said(page)).toMatch(/^\w+ on [a-h][1-8] picked up\. \d+ squares? to go to\.$/);
  await square(page, win.last[1]).tap();
  await at(page, 'run-pick');
  await expect(page).toHaveTitle(/^Take one/);
  await expect(page.getByRole('button', { name: /^Take the (knight|bishop|rook|queen)$/ })).toHaveCount(3);
});

// "Play round fourteen" used to run out of its button here, and "Round fourteen, double" off the screen.
test('at 200% zoom (195 CSS px) "Play round fourteen" stays in its button and nothing scrolls to the side', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 195, height: 422 });
  const bad: string[] = [];
  for (let round = 2; round <= 16; round++) {
    await start(page, record(savedRun(win, { round: round - 1, game: null, score: (round * (round - 1)) / 2 })));
    await btn(page, 'Run').tap();
    await at(page, 'run-pick');
    await pause(page);
    await none(page).tap();
    await at(page, 'run-round');
    const [button, sideways] = await btn(page, PLAY).evaluate((b) => [b.scrollWidth - b.clientWidth, document.documentElement.scrollWidth - innerWidth]);
    if (button! > 1 || sideways! > 0) bad.push(`round ${round}: ${button} px out of the button, scrolls ${sideways} px`);
  }
  expect(bad).toEqual([]);
});

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 664 }, { width: 195, height: 422 }, { width: 844, height: 390 }, { width: 568, height: 320 }]) {
  test(`real runs at ${size.width} x ${size.height}: nothing off the side, text and buttons large enough`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(size);
    const check = async (name: string) => {
      const out = await page.evaluate(() => {
        const bad: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) bad.push('scrolls to the side');
        for (const e of document.querySelectorAll<HTMLElement>('button, main p, .frame p')) {
          const r = e.getBoundingClientRect(), what = e.getAttribute('aria-label') ?? e.textContent!;
          if (r.width < 2 || r.height < 2) continue;
          if (r.left < -0.5 || r.right > innerWidth + 0.5) bad.push(`${what} off the side`);
          if (e.scrollWidth > e.clientWidth + 1) bad.push(`${what} cut off`);
          if (e.tagName === 'BUTTON' && !e.closest('.board') && Math.min(r.width, r.height) < 43.5) bad.push(`${what} is ${r.width} x ${r.height}`);
          if (parseFloat(getComputedStyle(e).fontSize) < 16) bad.push(`${what} is small`);
        }
        return bad;
      });
      expect(out, name).toEqual([]);
    };
    const pick = (more: object) => record(savedRun(win, { game: null, score: 10, ...more }));
    // The longest words: a full army, twelve of a kind, late rounds.
    for (const army of ['q', 'bbbbbbbbbbbb', 'qqqrrrbbbnnnnnn', 'qrbnppppppppppp']) {
      for (const round of size.width === 195 ? [4, 16] : [4, 13, 16]) { // the long rounds at 195 px have their own test above
        await start(page, pick({ army, round, score: (round * (round + 1)) / 2 }));
        await btn(page, 'Run').tap();
        await at(page, 'run-pick');
        await check(`run-pick ${army} ${round}`);
        await pause(page);
        await none(page).tap();
        await at(page, 'run-round');
        await check(`run-round ${army} ${round}`);
        await pause(page);
        await btn(page, PLAY).tap();
        await at(page, 'run-board');
        await check(`run-board ${army} ${round}`);
      }
    }
    for (const fix of [lose, loseAlone, stalemate]) for (const more of [seven, { round: 17, score: 250 }]) {
      await openBefore(page, fix, more);
      await pause(page); // a square may be where Play was, and a second tap there is ignored for 400 ms
      await move(page, fix.last);
      await at(page, 'run-end');
      await check(`run-end ${more.round}`);
    }
  });
}

// BUG (low): since the panels' pieces were made narrower, a line one screen pixel high in the panel's colour shows between
// a piece's foot and the page below. In Black the pieces and the page have the same colour, so it can be seen there.
for (const [width, height] of [[375, 812], [390, 844], [393, 852]] as const) {
  test(`no thin line under the pieces of "Take one" at ${width} x ${height}, on a sharp screen`, async ({ browser }) => {
    const page = await runPhone(browser, { viewport: { width, height }, deviceScaleFactor: 3 });
    await start(page, record(savedRun(win, { look: { paletteIndex: 5, flip: false, low: false }, game: null, score: 10 })));
    await btn(page, 'Run').tap();
    await at(page, 'run-pick');
    await pause(page);
    const png = (await page.screenshot()).toString('base64');
    const colours = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      [c.canvas.width, c.canvas.height] = [image.width, image.height];
      c.drawImage(image, 0, 0);
      const foot = document.querySelector('.offers')!.getBoundingClientRect().bottom;
      // From inside each piece, through its foot, into the page: one colour all the way.
      return [...document.querySelectorAll('.offer-art')].map((e) => {
        const r = e.getBoundingClientRect(), d = c.getImageData(Math.round((r.left + r.width * 0.45) * 3), Math.floor(foot * 3) - 5, 1, 10).data;
        return new Set(Array.from({ length: 10 }, (_, i) => d.slice(i * 4, i * 4 + 3).join())).size;
      });
    }, png);
    expect(colours).toEqual([1, 1, 1]);
    await page.context().close();
  });
}
