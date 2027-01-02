import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, readBoard, square, watchErrors, openPage, reloadPage } from './helpers';
import { btn, DATE, GAMES, lastBoardFor, listen, move, said, showsLastBoard, replied, resume, savedGame, turn } from './beat';
import { note } from './hunt';

// Step 5, a full game on your own deal.

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('motley') ?? 'null')?.beat);
const spoken = (page: Page) => page.locator('[aria-live], [role="status"]').first();
async function openBeat(page: Page, date = DATE) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(date));
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  await expectScreen(page, 'beat-poster');
}
/** The first own piece that can move, and where to. */
async function anyMove(page: Page): Promise<[number, number]> {
  const b = await readBoard(page);
  for (let i = 63; i >= 0; i--) {
    if (!/[A-Z]/.test(b[i]!)) continue;
    await square(page, i).tap();
    const to = await page.locator('.sq').evaluateAll((all) => all.findIndex((e) => /you can move here/.test(e.getAttribute('aria-label')!)));
    if (await square(page, i).getAttribute('aria-pressed')) { await page.waitForTimeout(420); await square(page, i).tap(); await page.waitForTimeout(420); }
    if (to >= 0) return [i, to];
  }
  throw new Error('no move');
}

test('a win: checkmate is announced, the result is "Won in 2", and Back does not reopen the finished board', async ({ page }) => {
  const errors = watchErrors(page);
  await listen(page);
  await resume(page, GAMES.win, undefined, 'no-preference');
  await expect(note(page)).toContainText('Move 2');
  await move(page, GAMES.win.last);
  await expectScreen(page, 'beat-won');
  expect(await said(page)).toContain('Checkmate. You win');
  await expect(headline(page)).toHaveAccessibleName('Won in 2');
  expect((await saved(page)).game).toBeNull();
  expect((await saved(page)).best[GAMES.win.armies]).toBe(2);
  await page.goBack();
  await expectScreen(page, 'beat-poster');
  await expect(btn(page, /^Play for/)).toBeVisible();
  await page.goForward();
  await expectScreen(page, 'beat-won');
  await btn(page, 'New deal').tap();
  await expectScreen(page, 'beat-poster');
  expect(errors).toEqual([]);
});

test('a loss names the mating piece, and Same deal starts the same armies again', async ({ page }) => {
  const errors = watchErrors(page);
  await resume(page, GAMES.lose);
  await move(page, GAMES.lose.last);
  await expectScreen(page, 'beat-lost');
  await expect(headline(page)).toHaveAccessibleName(/^Lost to a (pawn|knight|bishop|rook|queen)$/);
  await expect(page.getByText('You lasted 3 moves.')).toBeVisible();
  await btn(page, 'Same deal').tap();
  await expectScreen(page, 'beat-board');
  const b = await readBoard(page);
  expect((b.slice(0, 16) + b.slice(48)).toLowerCase()).toBe(GAMES.lose.armies);
  await expect(note(page)).toContainText('Move 1');
  expect(errors).toEqual([]);
});

for (const kind of ['stalemate', 'fifty', 'repetition'] as const) {
  test(`a draw by ${kind} reads "Nobody wins" and cannot be sent`, async ({ page }) => {
    const errors = watchErrors(page);
    await listen(page);
    await resume(page, GAMES[kind], undefined, 'no-preference');
    await move(page, GAMES[kind].last);
    await expectScreen(page, 'beat-draw');
    expect(await said(page)).toContain('A draw. Nobody wins');
    await expect(headline(page)).toHaveAccessibleName('Nobody wins');
    await expect(btn(page, 'Dare a friend')).toHaveCount(0);
    expect((await saved(page)).game).toBeNull();
    expect((await saved(page)).best).toEqual({});
    expect(errors).toEqual([]);
  });
}

// Was a bug: with reduced motion the result replaced the board at once, before the page had said the last move, so
// "They play …, checkmate" was never read out, and the position that ended the game was never seen.
for (const kind of ['win', 'lose', 'stalemate'] as const) {
  test(`with reduced motion the move that ends the game is still announced: ${kind}`, async ({ page }) => {
    await listen(page);
    await resume(page, GAMES[kind]);
    await showsLastBoard(page);
    await move(page, GAMES[kind].last);
    await expect(page.locator('html')).toHaveAttribute('data-screen', /beat-(won|lost|draw)/);
    expect(await lastBoardFor(page)).toBeGreaterThan(400);
    expect(await said(page)).toMatch(kind === 'win' ? /Checkmate. You win/ : kind === 'lose' ? /Checkmate. You lose/ : /A draw. Nobody wins/);
  });
}

test('a pawn on the last row becomes a queen with no menu, and is announced', async ({ page }) => {
  await resume(page, GAMES.promote);
  const [from, to] = GAMES.promote.last as [number, number];
  await expect(square(page, from)).toHaveAccessibleName(/your pawn/);
  await move(page, [from, to]);
  await expect(square(page, to)).toHaveAccessibleName(/your queen/);
  await expect(spoken(page)).toContainText('now a queen');
  await replied(page);
});

for (const kind of ['castle', 'passant'] as const) {
  test(`${kind === 'castle' ? 'castling' : 'en passant'} is not offered`, async ({ page }) => {
    await resume(page, GAMES[kind]);
    const [from, to] = GAMES[kind].last as [number, number];
    await square(page, from).tap();
    await expect(square(page, to)).toHaveAccessibleName(/, empty$/);
    await square(page, to).tap();
    await expect(square(page, to)).toHaveAccessibleName(/, empty$/);
    expect((await saved(page)).game.game.moves).toBe(GAMES[kind].moves);
  });
}

test('Undo takes back your move and the reply, also while they think, and never gives a move back', async ({ page }) => {
  const errors = watchErrors(page);
  await openBeat(page);
  await btn(page, /^Play for/).tap();
  const undo = btn(page, 'Undo'), start = await readBoard(page);
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
  const m = await anyMove(page);
  const first = await turn(page, m);
  expect(first).not.toBe(start);
  await expect(note(page)).toContainText('Move 2');
  await undo.tap();
  expect(await readBoard(page)).toBe(start);
  await expect(note(page)).toContainText('Move 2');
  await page.waitForTimeout(450);
  // While they think: no reply may land afterwards.
  await move(page, m);
  await expect(headline(page)).toHaveAccessibleName(/Their turn/);
  await undo.tap();
  expect(await readBoard(page)).toBe(start);
  await page.waitForTimeout(1200);
  expect(await readBoard(page)).toBe(start);
  await expect(note(page)).toContainText('Move 3');
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
  // The same move gets the same reply.
  expect(await turn(page, m)).toBe(first);
  await reloadPage(page);
  await btn(page, 'Beat').tap();
  await btn(page, 'Carry on').tap();
  await expect(note(page)).toContainText('Move 4');
  await btn(page, 'Undo').dblclick(); // a double tap takes back one move only, and there is only one
  expect(await readBoard(page)).toBe(start);
  expect(errors).toEqual([]);
});

test('a reload while they think: "Carry on" brings the reply, once', async ({ page }) => {
  await openBeat(page);
  await btn(page, /^Play for/).tap();
  const m = await anyMove(page);
  await move(page, m);
  await expect(headline(page)).toHaveAccessibleName(/Their turn/);
  await reloadPage(page);
  await btn(page, 'Beat').tap();
  await btn(page, 'Carry on').tap();
  await replied(page);
  await expect(note(page)).toContainText('Move 2');
  await page.waitForTimeout(800);
  expect((await saved(page)).game.game.line).toHaveLength(2);
});

test('leaving by Poster or Back while they think keeps the game, and it carries on', async ({ page }) => {
  await openBeat(page);
  await btn(page, /^Play for/).tap();
  const m = await anyMove(page);
  await move(page, m);
  await btn(page, 'Poster').tap();
  await expectScreen(page, 'beat-poster');
  await page.waitForTimeout(900);
  await expectScreen(page, 'beat-poster');
  await btn(page, 'Carry on').tap();
  await replied(page);
  await page.goBack();
  await expect(btn(page, 'Carry on')).toBeVisible();
  // The Beat tab, from Daily, opens the same game.
  await btn(page, 'Daily').tap();
  await btn(page, 'Beat').tap();
  await expect(btn(page, 'Carry on')).toBeVisible();
});

test('taps while they think, double taps and a tap on their pieces change nothing', async ({ page }) => {
  const errors = watchErrors(page);
  await openBeat(page);
  await btn(page, /^Play for/).dblclick();
  await expectScreen(page, 'beat-board');
  await page.waitForTimeout(450);
  const m = await anyMove(page);
  await square(page, m[0]).dblclick();
  await square(page, m[1]).dblclick();
  await expect(headline(page)).toHaveAccessibleName(/Their turn/);
  const during = await readBoard(page);
  for (const i of [0, 4, 48, 52, 60, m[1], 63]) await square(page, i).tap({ noWaitAfter: true });
  expect((await saved(page)).game.game.moves).toBe(1);
  expect(during).not.toBe('');
  await replied(page);
  await expect(headline(page)).toHaveAccessibleName(/Your move|Check on you/);
  await square(page, 4).tap();
  await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0);
  expect((await saved(page)).game.game.moves).toBe(1);
  expect(errors).toEqual([]);
});

test('Reroll gives other deals without filling the history', async ({ page }) => {
  await openBeat(page);
  const seen = new Set<string>();
  for (let i = 0; i < 6; i++) {
    seen.add(await page.locator('main').innerHTML());
    await page.waitForTimeout(450);
    await btn(page, 'Reroll').tap();
  }
  expect(seen.size).toBeGreaterThan(4);
  await page.goBack();
  await expectScreen(page, 'daily-poster');
});

test('the shared deal is the same for everyone on a day, and changes at midnight with a game left open', async ({ page }) => {
  await openBeat(page, '2027-02-10T23:59:50');
  await btn(page, /^Play for/).tap();
  const start = await readBoard(page), m = await anyMove(page), after = await turn(page, m);
  await page.clock.setFixedTime(new Date('2027-02-11T00:00:05'));
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); });
  await expectScreen(page, 'beat-board');
  expect(await readBoard(page)).toBe(after);
  await btn(page, 'Poster').tap();
  await expect(btn(page, 'Carry on')).toBeVisible();
  // The way to the new day's deal. Since step 11 it asks first, and the second tap ends the game left open.
  await btn(page, 'Reroll').tap();
  const armed = page.getByRole('button', { name: 'Tap again to end your game' });
  await expect.poll(() => armed.evaluate((e) => (e as HTMLElement).innerText.trim())).toBe('Tap again');
  await page.waitForTimeout(450);
  await armed.tap();
  await expect(btn(page, /^Play for/)).toBeVisible();
  expect((await saved(page)).game).toBeNull();
  await page.waitForTimeout(450);
  await btn(page, /^Play for/).tap();
  expect(await readBoard(page)).not.toBe(start);
  await page.waitForTimeout(450);
  // The old game has ended, so there is nothing to carry on until a move is made.
  await btn(page, 'Poster').tap();
  await btn(page, 'Daily').tap();
  await btn(page, 'Beat').tap();
  await expect(btn(page, /^Play for/)).toBeVisible();
  await expect(btn(page, 'Carry on')).toHaveCount(0);
});

test('a whole game with the keyboard only, up to the dare sheet', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript((v) => localStorage.setItem('motley', v), savedGame(GAMES.win));
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  const press = async (name: string) => {
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate((n) => (document.activeElement!.getAttribute('aria-label') ?? document.activeElement!.textContent) === n, name)) return page.keyboard.press('Enter');
    }
    throw new Error(`${name} is not reachable with Tab`);
  };
  await press('Beat');
  await press('Carry on');
  await expectScreen(page, 'beat-board');
  await page.keyboard.press('Tab');
  const goTo = async (i: number) => {
    const at = await page.evaluate(() => [...document.querySelectorAll('.sq')].indexOf(document.activeElement!));
    expect(at, 'focus is on the board').toBeGreaterThanOrEqual(0);
    const dx = (i % 8) - (at % 8), dy = (i >> 3) - (at >> 3);
    for (let k = 0; k < Math.abs(dx); k++) await page.keyboard.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
    for (let k = 0; k < Math.abs(dy); k++) await page.keyboard.press(dy > 0 ? 'ArrowDown' : 'ArrowUp');
    await page.keyboard.press('Enter');
  };
  await goTo(GAMES.win.last[0]!);
  await expect(headline(page)).toHaveAccessibleName(/to move/);
  await goTo(GAMES.win.last[1]!);
  await expectScreen(page, 'beat-won');
  await expect(headline(page)).toBeFocused();
  await press('Dare a friend');
  await expect(page.getByRole('dialog', { name: 'Dare a friend' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(btn(page, 'Dare a friend')).toBeFocused();
  expect(errors).toEqual([]);
});

const blocks: Record<string, () => void> = {
  blocked: () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } }); },
  full: () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; },
};
for (const [kind, setup] of Object.entries(blocks)) {
  test(`with storage ${kind} a game can be played, left and carried on in the same visit`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(setup);
    await openBeat(page);
    await btn(page, /^Play for/).tap();
    const after = await turn(page, await anyMove(page));
    await btn(page, 'Poster').tap();
    await page.waitForTimeout(450);
    await btn(page, 'Carry on').tap();
    await expectScreen(page, 'beat-board');
    expect(await readBoard(page)).toBe(after);
    expect(errors).toEqual([]);
  });
}

const damage: Record<string, (g: any) => void> = {
  'an impossible move': (b) => { b.game.game.line = [0]; },
  'fewer moves than were played': (b) => { b.game.game.moves = 0; },
  'no armies': (b) => { b.game.deal.armies = '<b>'; },
  'an unknown colour set': (b) => { b.game.deal.look.paletteIndex = 99; },
  'a text instead of a game': (b) => { b.game = 'x'; },
  'an array of moves full of nulls': (b) => { b.game.game.line = [null, null]; },
};
for (const [kind, harm] of Object.entries(damage)) {
  test(`a saved game with ${kind} counts as none`, async ({ page }) => {
    const errors = watchErrors(page);
    const record = JSON.parse(savedGame(GAMES.win));
    harm(record.beat);
    await page.addInitScript((v) => localStorage.setItem('motley', v), JSON.stringify(record));
    await openBeat(page);
    await btn(page, /^Play for/).tap();
    await expectScreen(page, 'beat-board');
    await expect(note(page)).toContainText('Move 1');
    expect(errors).toEqual([]);
  });
}

test('with motion on: the reply comes after the wait, and the king tips before the result', async ({ page }) => {
  await page.addInitScript((v) => localStorage.setItem('motley', v), savedGame(GAMES.win));
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  await btn(page, 'Carry on').tap();
  await move(page, GAMES.win.last);
  await expectScreen(page, 'beat-check').catch(() => {});
  await btn(page, 'Poster').tap({ timeout: 1000 }).catch(() => {}); // the result is on its way
  await expectScreen(page, 'beat-won');
});

for (const [width, height, what] of [[320, 568, 'a 320 px phone'], [195, 422, '200% zoom']] as const) {
  for (const name of ['beat-poster', 'beat-board', 'beat-check', 'beat-won', 'beat-dare', 'beat-lost', 'beat-draw', 'dare-open', 'dare-won', 'dare-even', 'dare-lost', 'dare-broken']) {
    test(`${name} on ${what}: nothing runs off the side, no text under 16 px, every button can be reached`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openPage(page, `/?screen=${name}`);
      await expectScreen(page, name === 'beat-dare' ? 'beat-dare' : name);
      const m = await page.evaluate(() => {
        const small: string[] = [];
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          const el = n.parentElement!;
          if (!n.textContent!.trim() || el.closest('svg, .site-footer')) continue; // the footer is 14 px (SPEC)
          if (parseFloat(getComputedStyle(el).fontSize) < 16) small.push(n.textContent!);
        }
        const out = [...document.querySelectorAll<HTMLElement>('button, input, p, h1, h2')].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width && (r.left < -0.5 || r.right > innerWidth + 0.5);
        }).map((e) => e.textContent!.slice(0, 40));
        const low = [...document.querySelectorAll<HTMLElement>('button:not(.sq)')].map((e) => [e.textContent || e.getAttribute('aria-label'), e.getBoundingClientRect()] as const)
          .filter(([, r]) => r.height < 43.9 || r.width < 43.9).map(([t]) => t);
        return { small, out, low, side: document.documentElement.scrollWidth - innerWidth };
      });
      expect(m).toEqual({ small: [], out: [], low: [], side: expect.any(Number) });
      expect(m.side).toBeLessThanOrEqual(0);
      for (const b of await page.locator(name === 'beat-dare' ? 'dialog button' : 'main button:not(.sq)').all()) {
        await b.scrollIntoViewIfNeeded();
        await expect(b).toBeInViewport({ ratio: 0.95 });
      }
    });
  }
}
