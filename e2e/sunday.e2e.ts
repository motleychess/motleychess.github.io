import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, matesOnScreen, openOn, puzzleFor, readyToFinish, solveIt, solvePuzzle, tapMove, watchErrors, openPage, reloadPage } from './helpers';
import { FIRST_SUNDAY, NUMBER, PIECE, armyOf, attacks, button, cell, decoys, hunts, label, note, openSunday, place, placeAll,
  saved, settle, slot, solveHunt, startHunt, streak, sundayDate, tray } from './hunt';

// Step 3, Sunday special. "Done when": four different Sundays can be solved by
// touch and by keyboard.

// Three pieces, three with a king, two knights, two rooks, and four with a king.
const SUNDAYS = [0, 2, 4, 5, 6];
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const live = (page: Page) => page.locator('[aria-live]');
const headText = async (page: Page) => (await headline(page).innerText()).replace(/\s+/g, ' ').trim();

for (const week of SUNDAYS) {
  const h = hunts[week]!;
  test(`Sunday ${sundayDate(week)} (${h.pieces}) by touch`, async ({ page }) => {
    const errors = watchErrors(page);
    const truth = attacks(armyOf(h));
    await openSunday(page, week);
    await expect(headline(page)).toHaveAccessibleName(`${cap(NUMBER[h.pieces.length]!)} hidden`);
    await button(page, 'Find them').tap();
    await expectScreen(page, 'sunday-rules');
    await settle(page);
    await button(page, 'Got it').tap();
    await expectScreen(page, 'sunday-start');
    await settle(page);

    // Only the four given squares are open, and their numbers are true.
    for (let i = 0; i < 36; i++) {
      expect(await label(page, i), `square ${i}`).toBe(h.open.includes(i) ? `open, ${truth[i]} ${truth[i] === 1 ? 'attacks' : 'attack'}` : 'closed');
    }
    expect(await tray(page).count()).toBe(h.pieces.length);

    const look = decoys(h)[3]!;
    await cell(page, look).tap();
    await expectScreen(page, 'sunday-open');
    expect(await label(page, look)).toContain(`open, ${truth[look]} `);
    await expect(note(page)).toContainText('One look');
    await solveHunt(page, h);
    await expectScreen(page, 'sunday-found');
    await expect(headline(page)).toHaveAccessibleName('Found in one');
    await expect(page.getByText(`Par was ${NUMBER[h.par]}.`)).toBeVisible();
    await expect(page.getByText('Streak: one day.')).toBeVisible();
    await page.goBack();
    await expectScreen(page, 'sunday-back');
    await settle(page);
    await button(page, 'See result').tap();
    await expectScreen(page, 'sunday-found');
    expect(errors).toEqual([]);
  });

  test(`Sunday ${sundayDate(week)} (${h.pieces}) by keyboard only`, async ({ page }) => {
    const errors = watchErrors(page);
    const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || '');
    const tabTo = async (want: RegExp, key = 'Tab') => {
      for (let n = 0; n < 14; n++) {
        if (want.test(await focused())) return;
        await page.keyboard.press(key);
      }
      throw new Error(`Could not reach ${want} with ${key}, focus is on "${await focused()}"`);
    };
    const arrowTo = async (target: number) => {
      for (let n = 0; n < 12; n++) {
        const m = (await focused()).match(/^row (\d), column (\d)/);
        expect(m, 'focus is on the board').not.toBeNull();
        const dr = Math.floor(target / 6) - (Number(m![1]) - 1);
        const dc = (target % 6) - (Number(m![2]) - 1);
        if (!dr && !dc) return;
        await page.keyboard.press(dr > 0 ? 'ArrowDown' : dr < 0 ? 'ArrowUp' : dc > 0 ? 'ArrowRight' : 'ArrowLeft');
      }
    };
    await openSunday(page, week);
    await tabTo(/^Find them$/);
    await page.keyboard.press('Enter');
    await expectScreen(page, 'sunday-rules');
    await expect(headline(page)).toBeFocused();
    await settle(page);
    await tabTo(/^Got it$/);
    await page.keyboard.press('Space');
    await expectScreen(page, 'sunday-start');
    await expect(headline(page)).toBeFocused();
    await settle(page);
    await tabTo(/^row/);
    const look = decoys(h)[3]!;
    await arrowTo(look);
    await page.keyboard.press('Enter');
    await expect(cell(page, look)).toBeFocused();
    await expectScreen(page, 'sunday-open');
    for (const [i, s] of h.at.entries()) {
      await tabTo(new RegExp(`^${PIECE[h.pieces[i]!]}, to place$`));
      await page.keyboard.press(i % 2 ? 'Enter' : 'Space');
      await expectScreen(page, 'sunday-pick');
      await tabTo(/^row/, 'Shift+Tab');
      await arrowTo(s);
      await page.keyboard.press(i % 2 ? 'Space' : 'Enter');
      await expect(cell(page, s)).toBeFocused();
      expect(await label(page, s)).toBe(`your ${PIECE[h.pieces[i]!]}`);
    }
    await tabTo(/^Check$/);
    await page.keyboard.press('Enter');
    await expectScreen(page, 'sunday-found');
    await expect(headline(page)).toBeFocused();
    await expect(headline(page)).toHaveAccessibleName('Found in one');
    expect(errors).toEqual([]);
  });
}

// All 52, each played differently: some squares opened, some pieces woken, some
// wrong checks. The looks are counted here and compared with every place they show.
for (let part = 0; part < 4; part++) {
  test(`all 52 Sundays, part ${part + 1}: the looks are right on screen, in the saved data and in the result`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    const seen = async (n: number, week: number, where: string) => {
      const words = n === 0 ? /no looks/i : n <= 20 ? new RegExp(`\\b${NUMBER[n]} looks?\\b`, 'i') : new RegExp(`\\b${n} looks\\b`);
      await expect(note(page), where).toHaveText(words);
      expect((await saved(page, week))?.tries ?? 0, where).toBe(n);
    };
    for (let week = part; week < 52; week += 4) {
      const h = hunts[week]!;
      const where = `week ${week} ${sundayDate(week)} ${h.pieces}`;
      const truth = attacks(armyOf(h));
      const spare = decoys(h);
      const opens = week % 5;
      const wakes = Math.floor(week / 4) % (h.pieces.length + 1);
      const wrongs = wakes === h.pieces.length ? 0 : Math.floor(week / 3) % 3;
      let looks = 0;
      await openSunday(page, week);
      await expect(headline(page), where).toHaveAccessibleName(`${cap(NUMBER[h.pieces.length]!)} hidden`);
      await startHunt(page);
      await expectScreen(page, 'sunday-start');
      for (const i of h.open) expect(await label(page, i), where).toContain(`open, ${truth[i]} `);
      for (const i of spare.slice(0, opens)) {
        await cell(page, i).tap();
        looks += 1;
        expect(await label(page, i), where).toContain(`open, ${truth[i]} `);
        await seen(looks, week, where);
      }
      for (const i of h.at.slice(0, wakes)) {
        await cell(page, i).tap();
        looks += 4;
        expect(await label(page, i), where).toBe(`${PIECE[armyOf(h).get(i)!]}, woken`);
        expect((await saved(page, week))!.tries, where).toBe(looks);
      }
      if (wrongs) {
        // Everything right except the last piece, which stands on a decoy.
        const last = h.at.length - 1;
        for (let i = wakes; i < last; i++) await place(page, h.pieces[i]!, h.at[i]!);
        let stand = spare[opens]!;
        await place(page, h.pieces[last]!, stand);
        for (let n = 0; n < wrongs; n++) {
          await seen(looks, week, where);
          await button(page, 'Check').tap();
          await expectScreen(page, 'sunday-wrong');
          looks += 1;
          expect((await saved(page, week))!.tries, where).toBe(looks);
          const guess = armyOf(h);
          guess.delete(h.at[last]!);
          guess.set(stand, h.pieces[last]!);
          const now = attacks(guess);
          for (const i of [...h.open, ...spare.slice(0, opens)]) {
            expect((await label(page, i)).includes('does not fit'), `${where} square ${i}`).toBe(now[i] !== truth[i]);
          }
          const next = n + 1 < wrongs ? spare[opens + 1 + n]! : h.at[last]!;
          await cell(page, stand).tap();
          await cell(page, next).tap();
          stand = next;
          await settle(page);
        }
      } else {
        await placeAll(page, h);
      }
      await expectScreen(page, 'sunday-all');
      expect((await saved(page, week))?.tries, where).toBe(looks);
      await button(page, 'Check').tap();
      await expectScreen(page, looks > h.par ? 'sunday-over-par' : 'sunday-found');
      const title = await headline(page).evaluate((el) => el.querySelector('[role="img"]')?.getAttribute('aria-label') ?? el.textContent);
      expect(title, where).toBe(looks === 0 ? 'Got there' : `Found in ${NUMBER[looks] ?? looks}`);
      if (looks > h.par) await expect(page.getByText(`${cap(NUMBER[looks - h.par] ?? String(looks - h.par))} over par.`), where).toBeVisible();
      else await expect(page.getByText(`Par was ${NUMBER[h.par]}.`), where).toBeVisible();
      const s = (await saved(page, week))!;
      expect(s.solved, where).toBe(true);
      expect(s.tries, where).toBe(looks);
      expect(s.hunt.woken.length, where).toBe(wakes);
      expect(s.hunt.wrong, where).toBe(wrongs);
    }
    expect(errors).toEqual([]);
  });
}

// ---- The rules of the hunt, on 7 February 2027: two rooks, a bishop and a knight ----

const WEEK = 5;
const h5 = hunts[WEEK]!; // rooks 25 and 30, bishop 13, knight 27; open 1, 31, 21, 6

async function hunt(page: Page) {
  await openSunday(page, WEEK);
  await startHunt(page);
}

test('placing, picking up, putting down and switching are free', async ({ page }) => {
  await hunt(page);
  await slot(page, 'b').tap();
  await expect(headline(page)).toHaveText(/Bishop\s*to place/);
  await slot(page, 'n').tap();
  await expect(headline(page)).toHaveText(/Knight\s*to place/);
  await settle(page);
  await button(page, 'knight, picked up').tap();
  await expectScreen(page, 'sunday-start');
  await place(page, 'r', 2);
  await expect(headline(page)).toHaveText(/Rook\s*placed/);
  await expect(note(page)).toContainText('Three to go');
  await slot(page, 'b').tap();
  await cell(page, 2).tap(); // taken
  await expect(live(page)).toHaveText('There is a piece here.');
  await cell(page, 1).tap(); // open
  await expect(live(page)).toHaveText('Already open.');
  await cell(page, 3).tap();
  expect(await label(page, 2)).toBe('your rook');
  expect(await label(page, 3)).toBe('your bishop');
  await settle(page);
  await cell(page, 3).tap();
  await expectScreen(page, 'sunday-pick');
  await cell(page, 13).tap();
  expect(await label(page, 3)).toBe('closed');
  expect(await label(page, 13)).toBe('your bishop');
  await expect(note(page)).toContainText('No looks');
  expect((await saved(page, WEEK))!.tries).toBe(0);
});

test('waking a kind that is fully placed sends back the last misplaced one, and never a right one', async ({ page }) => {
  await hunt(page);
  await place(page, 'r', 25); // right
  await place(page, 'r', 0); // wrong
  await cell(page, 30).tap();
  await expectScreen(page, 'sunday-woke');
  await expect(headline(page)).toHaveText(/Woke\s*a rook/);
  await expect(note(page)).toHaveText(/One look,\s*plus three\./);
  expect(await label(page, 25)).toBe('your rook');
  expect(await label(page, 0)).toBe('closed');
  expect(await label(page, 30)).toBe('rook, woken');
  await cell(page, 30).tap(); // a woken piece stays
  expect(await label(page, 30)).toBe('rook, woken');
  expect((await saved(page, WEEK))!.tries).toBe(4);
  await solveHunt(page, h5);
  await expect(page.getByText('Four looks, and a rook woken.')).toBeVisible();
});

test('Check waits until every piece is placed', async ({ page }) => {
  await hunt(page);
  for (const [i, k] of [...'rrb'].entries()) await place(page, k, [0, 2, 3][i]!);
  await expect(button(page, 'Check')).toBeDisabled();
  await button(page, 'Check').tap({ force: true });
  await expect(live(page)).toHaveText('Place all four first.');
  await expectScreen(page, 'sunday-place');
  await expect(note(page)).toContainText('No looks');
  await place(page, 'n', 4);
  await expect(button(page, 'Check')).toBeEnabled();
  await settle(page);
  await cell(page, 4).tap();
  await expect(button(page, 'Check')).toBeDisabled();
});

test('a wrong check with every number fitting says so', async ({ page }) => {
  // Rook on 19 instead of 25 and knight on 20 instead of 27 fits all four given numbers.
  const guess = new Map([[19, 'r'], [30, 'r'], [13, 'b'], [20, 'n']]);
  for (const i of h5.open) expect(attacks(guess)[i]).toBe(attacks(armyOf(h5))[i]);
  await hunt(page);
  for (const [s, k] of guess) await place(page, k, s);
  await button(page, 'Check').tap();
  await expectScreen(page, 'sunday-wrong');
  await expect(note(page)).toHaveText(/One extra look\.\s*Every number fits\./);
  await expect(page.getByRole('button', { name: /does not fit/ })).toHaveCount(0);
  expect((await saved(page, WEEK))!.tries).toBe(1);
});

test('looks equal to par is found, one more is over par, and both count for the streak', async ({ page }) => {
  for (const extra of [0, 1]) {
    await openSunday(page, WEEK);
    await page.evaluate(() => localStorage.clear());
    await hunt(page);
    for (const i of decoys(h5).slice(0, h5.par + extra)) await cell(page, i).tap();
    await solveHunt(page, h5);
    await expectScreen(page, extra ? 'sunday-over-par' : 'sunday-found');
    await expect(headline(page)).toHaveAccessibleName(`Found in ${NUMBER[h5.par + extra]}`);
    await expect(page.getByText(/Streak/)).toHaveCount(extra ? 0 : 1);
    expect(await streak(page)).toBe(1);
  }
});

test('over par names the pieces woken and the wrong guesses', async ({ page }) => {
  await hunt(page);
  await place(page, 'r', 0);
  await place(page, 'r', 2);
  await place(page, 'b', 4);
  await place(page, 'n', 3);
  await button(page, 'Check').tap();
  await expectScreen(page, 'sunday-wrong');
  for (const i of [25, 13, 27]) await cell(page, i).tap();
  await cell(page, 0).tap();
  await cell(page, 30).tap();
  await settle(page);
  await button(page, 'Check').tap();
  await expect(headline(page)).toHaveAccessibleName('Found in thirteen');
  await expect(page.getByText('Seven over par. You woke all but a rook and guessed wrong once.')).toBeVisible();
});

// ---- Leaving and returning ----

test('a reload, Back, Forward or Poster at any stage keeps the hunt', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await hunt(page);
  const board = async () => Promise.all([...Array(36).keys()].map((i) => label(page, i)));
  const leave: [string, () => Promise<void>][] = [
    ['reload', async () => { await reloadPage(page); await expectScreen(page, 'sunday-poster'); await startHunt(page); }],
    ['Back and Forward', async () => { await page.goBack(); await expectScreen(page, 'sunday-poster'); await page.goForward(); await settle(page); }],
    ['Poster', async () => { await button(page, 'Poster').tap(); await expectScreen(page, 'sunday-poster'); await startHunt(page); }],
  ];
  const steps: [string, () => Promise<void>, string][] = [
    ['open', () => cell(page, 0).tap(), 'sunday-start'],
    ['place', () => place(page, 'r', 2), 'sunday-start'],
    ['wake', () => cell(page, 13).tap(), 'sunday-start'],
    ['all placed', async () => { await place(page, 'r', 3); await place(page, 'n', 4); }, 'sunday-all'],
    ['wrong', async () => { await button(page, 'Check').tap(); await expectScreen(page, 'sunday-wrong'); }, 'sunday-wrong'],
  ];
  for (const [step, act, screen] of steps) {
    await act();
    const before = await board(); // the red numbers too
    const record = await saved(page, WEEK);
    for (const [how, go] of leave) {
      await go();
      await expectScreen(page, screen);
      expect(await board(), `${step}, ${how}`).toEqual(before);
      expect(await saved(page, WEEK), `${step}, ${how}`).toEqual(record);
    }
  }
  // A piece in the hand is not lost: it goes back to the tray.
  await cell(page, 4).tap();
  await expectScreen(page, 'sunday-pick');
  await reloadPage(page);
  await startHunt(page);
  await expect(slot(page, 'n')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the rules show once, stay reachable from help, and Got it leads back there', async ({ page }) => {
  await openSunday(page, WEEK);
  await button(page, 'Find them').tap();
  await expectScreen(page, 'sunday-rules');
  await reloadPage(page); // left without Got it, so they show again
  await button(page, 'Find them').tap();
  await expectScreen(page, 'sunday-rules');
  await settle(page);
  await button(page, 'Got it').tap();
  await expectScreen(page, 'sunday-start');
  await page.goBack();
  await expectScreen(page, 'sunday-poster');
  await settle(page);
  await button(page, 'Find them').tap();
  await expectScreen(page, 'sunday-start');
  await openSunday(page, WEEK + 1);
  await button(page, 'Find them').tap();
  await expectScreen(page, 'sunday-start');
  await openOn(page, '2027-02-10T12:00:00'); // a Wednesday
  await button(page, 'Help').tap();
  await expectScreen(page, 'help');
  await settle(page);
  await button(page, 'hunt a hidden army').tap();
  await expectScreen(page, 'sunday-rules');
  await settle(page);
  await button(page, 'Got it').tap();
  await expectScreen(page, 'help');
  await page.goBack();
  await expectScreen(page, 'daily-poster');
});

test('quick double and triple taps never cost a second look', async ({ page }) => {
  await openSunday(page, WEEK);
  await button(page, 'Find them').click({ clickCount: 3 });
  await expectScreen(page, 'sunday-rules');
  await settle(page);
  await button(page, 'Got it').click({ clickCount: 3 });
  await expectScreen(page, 'sunday-start');
  await settle(page);
  expect(await saved(page, WEEK)).toBeUndefined();
  await cell(page, 0).dblclick();
  await cell(page, 2).click({ clickCount: 3 });
  expect((await saved(page, WEEK))!.tries).toBe(2);
  await cell(page, 13).click({ clickCount: 3 });
  expect((await saved(page, WEEK))!.tries).toBe(6);
  await place(page, 'r', 3);
  await place(page, 'r', 4);
  await place(page, 'n', 5);
  await settle(page);
  await button(page, 'Check').click({ clickCount: 3 });
  await expectScreen(page, 'sunday-wrong');
  expect((await saved(page, WEEK))!.tries).toBe(7);
  for (const [a, b] of [[3, 25], [4, 30], [5, 27]] as const) {
    await cell(page, a).tap();
    await cell(page, b).tap();
  }
  await settle(page);
  await button(page, 'Check').click({ clickCount: 3 });
  await expectScreen(page, 'sunday-over-par');
  await expect(button(page, 'Share')).toBeVisible(); // not "Copied"
  expect((await saved(page, WEEK))!.tries).toBe(7);
});

// ---- Midnight and the calendar ----

const lookAgain = (page: Page) => page.evaluate(() => {
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('focus'));
});

// Since step 11 a hunt started on its date and finished before the end of the next day counts for its Sunday.
test('a hunt open over midnight can be finished, and counts for the streak', async ({ page }) => {
  await openSunday(page, WEEK, '23:59:00');
  await startHunt(page);
  await cell(page, 0).tap();
  await page.clock.setFixedTime(new Date('2027-02-08T00:01:00'));
  await lookAgain(page);
  await expectScreen(page, 'sunday-open');
  await solveHunt(page, h5);
  await expect(headline(page)).toHaveAccessibleName('Found in one');
  await expect(page.getByText(/Streak: one day\./)).toBeVisible();
  expect((await saved(page, WEEK))!.solved).toBe(true);
  expect(await streak(page)).toBe(1);
  await reloadPage(page);
  await expectScreen(page, 'daily-poster');
  await expect(page.getByText('Monday 8 February')).toBeVisible();
});

test('Poster after midnight leads from the hunt to Monday, and a Saturday board leads to Sunday', async ({ page }) => {
  await hunt(page);
  await page.clock.setFixedTime(new Date('2027-02-08T00:01:00'));
  await button(page, 'Poster').tap();
  await expectScreen(page, 'daily-poster');
  await openOn(page, '2027-02-06T23:59:00');
  await solveIt(page).tap();
  await expectScreen(page, 'daily-board');
  await page.clock.setFixedTime(new Date('2027-02-07T00:01:00'));
  await lookAgain(page);
  await settle(page);
  await button(page, 'Poster').tap();
  await expectScreen(page, 'sunday-poster');
});

test('the streak runs through Saturday, an over-par Sunday and Monday', async ({ page }) => {
  await openOn(page, '2027-02-06T12:00:00');
  await solveIt(page).tap();
  await solvePuzzle(page, 2027, 2, 6);
  expect(await streak(page)).toBe(1);
  await hunt(page);
  for (const i of [25, 30]) await cell(page, i).tap();
  await solveHunt(page, h5);
  await expectScreen(page, 'sunday-over-par');
  expect(await streak(page)).toBe(2);
  await openOn(page, '2027-02-08T12:00:00');
  await solveIt(page).tap();
  const p = puzzleFor(2027, 2, 8);
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
  const [from, to] = (await matesOnScreen(page))[0]!;
  await tapMove(page, from, to);
  await expectScreen(page, 'daily-solved');
  await expect(page.getByText('Streak: three days.')).toBeVisible();
});

test('the last Sunday of 2027 and the first after it can both be solved, and stay apart', async ({ page }) => {
  const errors = watchErrors(page);
  await openSunday(page, 51);
  await expect(page.getByText('Sunday 26 December')).toBeVisible();
  await startHunt(page);
  await solveHunt(page, hunts[51]!);
  await openSunday(page, 52);
  await expectScreen(page, 'sunday-poster');
  await expect(page.getByText('Sunday 2 January')).toBeVisible();
  await startHunt(page);
  await solveHunt(page, hunts[0]!); // 2027 repeats
  expect((await saved(page, 51))!.solved).toBe(true);
  expect((await saved(page, 52))!.solved).toBe(true);
  expect(errors).toEqual([]);
});

// ---- Tabs and storage ----

test('two tabs on the same hunt share every look and the result', async ({ page, context }) => {
  await hunt(page);
  const other = await context.newPage();
  await openSunday(other, WEEK);
  await startHunt(other);
  await cell(page, 0).tap();
  await expect(note(other)).toContainText('One look');
  await cell(other, 2).tap();
  await expect(note(page)).toContainText('Two looks');
  await cell(page, 25).tap();
  await expect(cell(other, 25)).toHaveAccessibleName(/rook, woken/);
  await slot(page, 'n').tap(); // held here while the other tab plays on
  await place(other, 'b', 13);
  await cell(page, 27).tap();
  await expect(cell(page, 13)).toHaveAccessibleName(/your bishop/);
  await expect(cell(other, 27)).toHaveAccessibleName(/your knight/);
  await place(other, 'r', 30);
  await button(other, 'Check').tap();
  await expectScreen(other, 'sunday-found');
  await expectScreen(page, 'sunday-found');
  expect((await saved(page, WEEK))!.tries).toBe(6);
  expect(await streak(page)).toBe(1);
});

const BROKEN: Record<string, () => void> = {
  blocked: () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } }); },
  full: () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; },
};
for (const [kind, setup] of Object.entries(BROKEN)) {
  test(`with storage ${kind} the hunt works and the rules show once until the page closes`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(setup);
    await hunt(page);
    await cell(page, 0).tap();
    await button(page, 'Poster').tap();
    await expectScreen(page, 'sunday-poster');
    await settle(page);
    await button(page, 'Find them').tap();
    await expectScreen(page, 'sunday-start');
    await expect(note(page)).toContainText('One look');
    await solveHunt(page, h5);
    await expect(headline(page)).toHaveAccessibleName('Found in one');
    await page.goBack();
    await expectScreen(page, 'sunday-back');
    expect(errors).toEqual([]);
  });
}

const DAMAGED: Record<string, unknown> = {
  'no hunt': undefined,
  'null': null,
  'open is a string': { open: 'x', placed: [], woken: [], wrong: 0 },
  'squares off the board': { open: [99, -1, 1.5], placed: [[500, 0]], woken: [], wrong: 0 },
  'one piece twice': { open: [0], placed: [[2, 0], [3, 0]], woken: [], wrong: 0 },
  'a woken piece that is not there': { open: [], placed: [[2, 0]], woken: [2], wrong: 0 },
  'a piece saved as an open number': { open: [25], placed: [], woken: [], wrong: 0 },
};
for (const [kind, damage] of Object.entries(DAMAGED)) {
  test(`a damaged hunt (${kind}) starts again, keeps its looks and can be solved`, async ({ page }) => {
    const errors = watchErrors(page);
    await openSunday(page, WEEK);
    await page.evaluate(([day, hunt]) => localStorage.setItem('motley', JSON.stringify({
      v: 1, daily: { [day as number]: { tries: 5, solved: false, hunt } }, streak: { current: 0, best: 0, lastDay: null },
      beat: { game: null, best: {} }, run: { current: null, best: 0 }, seen: { rules: true },
    })), [FIRST_SUNDAY + 7 * WEEK, damage]);
    await reloadPage(page);
    await startHunt(page);
    await expect(note(page)).toContainText('Five looks');
    await expect(page.getByRole('button', { name: /^row .*(your|woken)/ })).toHaveCount(0);
    await solveHunt(page, h5);
    await expect(headline(page)).toHaveAccessibleName('Found in five');
    expect(errors).toEqual([]);
  });
}

// ---- Reading, focus, sizes ----

test('squares and pieces have labels, and what happens is announced', async ({ page }) => {
  await hunt(page);
  await cell(page, 0).tap();
  await expect(live(page)).toHaveText(/One attacks\. One look/);
  await cell(page, 25).tap();
  await expect(live(page)).toHaveText(/Woke a rook\. Two looks, plus three\./);
  await slot(page, 'b').tap();
  await expect(live(page)).toHaveText(/Bishop to place/);
  await expect(button(page, 'bishop, picked up')).toHaveAttribute('aria-pressed', 'true');
  await cell(page, 2).tap();
  await expect(live(page)).toHaveText(/Bishop placed.*Two to go/);
  await place(page, 'r', 3);
  await place(page, 'n', 4);
  await expect(live(page)).toHaveText(/All four placed/);
  await button(page, 'Check').tap();
  await expect(live(page)).toHaveText(/Not quite.*Red numbers don.t fit.*row 6, column 2/);
  await expect(button(page, 'Check')).toBeFocused();
});

const SCREENS = ['poster', 'rules', 'start', 'open', 'pick', 'place', 'woke', 'all', 'wrong', 'found', 'over-par', 'back'];
for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 195, height: 422 }, { width: 844, height: 390 }]) {
  test(`Sunday screens at ${vp.width} x ${vp.height}: samples open, nothing off screen, targets and text large enough`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(vp);
    for (const s of SCREENS) {
      await openPage(page, `/?screen=sunday-${s}`);
      await expectScreen(page, `sunday-${s}`);
      const m = await page.evaluate(() => ({
        off: [...document.querySelectorAll('button, p, h1, h2')].filter((e) => e.textContent!.trim() && !e.closest('[aria-live]'))
          // Held sideways, the box of the top row starts 2 px outside; its words stand 18 px inside.
          .filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 0.5 || r.left < (e.matches('.date-row') ? -2.5 : -0.5); }).map((e) => e.textContent),
        little: [...document.querySelectorAll('button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width < 43.9 || r.height < 43.9; }).map((e) => e.getAttribute('aria-label') ?? e.textContent),
        text: [...document.querySelectorAll<HTMLElement>('button, main p, main h2, main span, dialog p, dialog span')].filter((e) => e.innerText?.trim() && parseFloat(getComputedStyle(e).fontSize) < 16).length,
        wide: document.documentElement.scrollWidth > innerWidth,
        moving: document.getAnimations().filter((a) => a.playState === 'running').length,
        stored: localStorage.length,
      }));
      if (vp.width === 195) m.little = []; // six squares cannot be 44 px wide in 195
      expect(m, s).toEqual({ off: [], little: [], text: 0, wide: false, moving: 0, stored: 0 });
    }
    expect(errors).toEqual([]);
  });
}

test('turning the phone in the middle keeps the piece in the hand and the hunt', async ({ page }) => {
  await hunt(page);
  await cell(page, 0).tap();
  await slot(page, 'b').tap();
  await page.setViewportSize({ width: 844, height: 390 });
  await expectScreen(page, 'sunday-pick');
  await cell(page, 13).tap();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await label(page, 13)).toBe('your bishop');
  await solveHunt(page, h5);
  await expect(headline(page)).toHaveAccessibleName('Found in one');
});

// ---- Bugs found in the first round, now fixed ----

async function wrongArmy(page: Page) {
  await hunt(page);
  await place(page, 'r', 0);
  await place(page, 'r', 2);
  await place(page, 'b', 4);
  await place(page, 'n', 3);
  await button(page, 'Check').tap();
  await expectScreen(page, 'sunday-wrong');
  await settle(page);
}
const looks = async (page: Page) => (await saved(page, WEEK))!.tries;
const reds = (page: Page) => page.getByRole('button', { name: /does not fit/ });

// It used to cost a look every time, with nothing on screen to show it.
test('checking the same wrong army again is free and says so, also after a reload, Poster, Back or in another tab', async ({ page, context }) => {
  await wrongArmy(page);
  const red = await reds(page).evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')));
  expect(red.length).toBeGreaterThan(0);
  const again = async (p: Page) => {
    await settle(p);
    await button(p, 'Check').tap();
    await expect(live(p)).toHaveText('Nothing has changed since the last check.');
    await expectScreen(p, 'sunday-wrong');
    expect(await reds(p).evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')))).toEqual(red);
    expect(await looks(p)).toBe(1);
  };
  await again(page);
  await again(page);
  await reloadPage(page);
  await startHunt(page);
  await expectScreen(page, 'sunday-wrong');
  await again(page);
  await button(page, 'Poster').tap();
  await expectScreen(page, 'sunday-poster');
  await startHunt(page);
  await again(page);
  await page.goBack();
  await expectScreen(page, 'sunday-poster');
  await page.goForward();
  await expectScreen(page, 'sunday-wrong');
  await again(page);
  const other = await context.newPage();
  await openSunday(other, WEEK);
  await startHunt(other);
  await again(other);
  await again(page);
});

test('a check after any change costs a look again, once', async ({ page }) => {
  await wrongArmy(page);
  let want = 1;
  const check = async () => {
    await button(page, 'Check').tap();
    want += 1;
    await expect(live(page)).toHaveText(/^Not quite/);
    expect(await looks(page)).toBe(want);
    await settle(page);
    await button(page, 'Check').tap();
    await expect(live(page)).toHaveText('Nothing has changed since the last check.');
    expect(await looks(page)).toBe(want);
    await settle(page);
  };
  await cell(page, 3).tap(); // moved
  await cell(page, 5).tap();
  await check();
  await cell(page, 34).tap(); // opened
  want += 1;
  await check();
  await cell(page, 13).tap(); // woken, and the bishop on 4 goes back
  want += 4;
  await expectScreen(page, 'sunday-all');
  await check();
});

// It used to pick the piece up and put it down, so the next tap opened a square.
test('a quick double or triple tap on a tray piece leaves it picked up, slow taps still put it down', async ({ page }) => {
  await hunt(page);
  await slot(page, 'b').dblclick();
  await expect(button(page, 'bishop, picked up')).toBeVisible();
  await cell(page, 13).tap();
  expect(await label(page, 13)).toBe('your bishop');
  expect(await looks(page)).toBe(0);
  await slot(page, 'n').click({ clickCount: 3 });
  await expect(button(page, 'knight, picked up')).toBeVisible();
  await settle(page);
  await button(page, 'knight, picked up').tap();
  await expect(slot(page, 'n')).toBeVisible();
});

test('a quick double tap on a square leaves the piece placed', async ({ page }) => {
  await hunt(page);
  await slot(page, 'b').tap();
  await cell(page, 13).dblclick();
  expect(await label(page, 13)).toBe('your bishop');
  await expectScreen(page, 'sunday-place');
});

test('quick play on different squares and pieces is never swallowed', async ({ page }) => {
  await hunt(page);
  const at = async (l: ReturnType<typeof cell>) => { const b = (await l.boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const; };
  const squares = await Promise.all([...Array(36).keys()].map((i) => at(cell(page, i))));
  const slots = await Promise.all([0, 1, 2, 3].map((i) => at(tray(page).nth(i))));
  const check = await at(button(page, 'Check'));
  // Straight at the glass, with no waiting in between.
  for (const spot of [squares[0]!, squares[2]!, squares[3]!, slots[2]!, slots[3]!, slots[2]!, squares[13]!, // bishop, knight, bishop again
    slots[0]!, squares[25]!, slots[1]!, squares[30]!, slots[3]!, squares[27]!, check]) await page.touchscreen.tap(...spot);
  await expectScreen(page, 'sunday-found');
  await expect(headline(page)).toHaveAccessibleName('Found in three');
});

test('the keyboard at speed counts every press, and a held key counts once', async ({ page }) => {
  await hunt(page);
  await cell(page, 0).focus();
  for (const k of ['Enter', 'ArrowRight', 'ArrowRight', 'Enter', 'ArrowRight', 'Space', 'ArrowRight', 'Enter']) await page.keyboard.press(k);
  expect((await saved(page, WEEK))!.hunt.open).toEqual([0, 2, 3, 4]);
  await slot(page, 'b').focus();
  for (let n = 0; n < 12; n++) {
    await page.keyboard.down('Enter');
    await page.waitForTimeout(50);
  }
  await page.keyboard.up('Enter');
  await expect(button(page, 'bishop, picked up')).toBeFocused();
  await cell(page, 10).focus();
  for (let n = 0; n < 5; n++) await page.keyboard.down('ArrowLeft'); // holding an arrow still moves
  await page.keyboard.up('ArrowLeft');
  await expect(cell(page, 6)).toBeFocused();
});

// Back and Forward used to leave the focus on nothing.
test('Back and Forward move the focus to the headline, a first load does not', async ({ page }) => {
  const reach = async (screen: string) => {
    await expectScreen(page, screen);
    await expect(headline(page)).toBeFocused();
  };
  await openSunday(page, WEEK);
  await expect(page.locator('body')).toBeFocused();
  await settle(page);
  await button(page, 'Find them').tap();
  await page.goBack();
  await reach('sunday-poster');
  await page.goForward();
  await reach('sunday-rules');
  await settle(page);
  await button(page, 'Got it').tap();
  await page.goBack();
  await reach('sunday-poster');
  await page.goForward();
  await reach('sunday-start');
  await solveHunt(page, h5);
  await page.goBack();
  await reach('sunday-back');
  await page.goForward();
  await reach('sunday-found');
});
