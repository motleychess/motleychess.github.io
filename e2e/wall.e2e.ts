import { test, expect, type Locator, type Page } from '@playwright/test';
import { dayNumber, expectScreen, headline, seeResult, solveIt, solvePuzzle, watchErrors, openPage } from './helpers';
import { button, hunts, settle, solveHunt, streak } from './hunt';

// Step 4, the poster wall: past days playable, missed Sundays dark.

const NOON = '2027-01-20T12:00:00';
const jan = (d: number) => dayNumber(2027, 1, d);
const tile = (page: Page, date: string) => page.getByRole('button', { name: new RegExp(`^${date},`) });
const days = (page: Page) => page.getByRole('listitem');
const line = (page: Page) => page.locator('main p');

/** Opens the site with saved days (tries by day number), then the wall. */
async function openWall(page: Page, iso = NOON, saved: Record<number, number> = {}, streakSaved = { current: 0, best: 0, lastDay: null as number | null }) {
  const daily = Object.fromEntries(Object.entries(saved).map(([day, tries]) => [day, { tries, solved: true }]));
  await page.addInitScript((v) => {
    if (sessionStorage.getItem('set')) return;
    sessionStorage.setItem('set', '1');
    localStorage.setItem('motley', v);
  }, JSON.stringify({ v: 1, daily, streak: streakSaved }));
  await page.clock.setFixedTime(new Date(iso));
  await openPage(page, '/');
  await expect(headline(page)).toBeVisible();
  await button(page, 'Poster wall').tap();
  await expectScreen(page, 'wall');
  await settle(page);
}

/** How a tile is painted: its background, the fills of its art, and whether it shows a result. */
const paint = (t: Locator) => t.evaluate((b) => ({
  bg: getComputedStyle(b).backgroundColor,
  fills: [...new Set([...b.querySelectorAll('.tile-art path')].map((p) => getComputedStyle(p).fill))].sort(),
  shut: b.querySelectorAll('.tile-art [data-shut]').length,
  result: b.querySelector('.tile-result')?.textContent ?? '',
}));
// The Black set's background, the front piece (the kit's dark tile) and the two greys of the stripes behind it.
const BLACK_BG = 'rgb(17, 17, 20)', FRONT = 'rgb(43, 43, 50)', STRIPES = ['rgb(24, 24, 28)', 'rgb(69, 69, 78)'], GREYS = [BLACK_BG, FRONT, ...STRIPES].sort();

for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test(`at ${size.width} x ${size.height}, the weekdays not solved yet use only the dark greys, stripes and all`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await openWall(page, NOON, { [jan(18)]: 1, [jan(19)]: 2 });
    const all = await page.locator('.tile').evaluateAll((tiles) => tiles.filter((t) => /not solved yet$/.test(t.getAttribute('aria-label') ?? ''))
      .flatMap((t) => [...t.querySelectorAll('.tile-art [data-shut]')].map((p) => getComputedStyle(p).fill)));
    expect(all.length).toBeGreaterThan(0);
    expect([...new Set(all)].sort()).toEqual(GREYS); // and so none falls back to black
    expect(errors).toEqual([]);
  });
}

test('a weekday not solved yet is dark like a Sunday not found, and brightens once solved', async ({ page }) => {
  const errors = watchErrors(page);
  await openWall(page, NOON, { [jan(18)]: 1, [jan(19)]: 2 });
  for (const [date, what] of [['Saturday 9 January', 'six knights'], ['Friday 15 January', 'three rooks'], ['Tuesday 12 January', ''], ['Monday 11 January', '']] as const) {
    const t = tile(page, date);
    if (what) await expect(t).toHaveAccessibleName(`${date}, ${what}, not solved yet`);
    await expect(t).toHaveAccessibleName(/not solved yet$/);
    const p = await paint(t);
    expect(p.bg, date).toBe(BLACK_BG);
    expect(p.shut, date).toBeGreaterThan(0);
    for (const f of p.fills) expect(GREYS, `${date}: ${f}`).toContain(f);
    expect(p.result, date).toBe('');
  }
  const solved = await paint(tile(page, 'Monday 18 January'));
  expect(solved.shut).toBe(0);
  expect(solved.bg).not.toBe(BLACK_BG);
  expect(solved.result).toBe('First');
  // The knights of the 9th have tiles (step 10 day rule): dark squares with the pieces cut out of them in the background, as on a Sunday not found.
  expect((await paint(tile(page, 'Saturday 9 January'))).fills).toEqual([BLACK_BG, FRONT]);
  const tiles = await tile(page, 'Saturday 9 January').evaluate((b) => [...b.querySelectorAll('.tile-art [data-shut]')].map((e) => e.getAttribute('data-shut')));
  expect(tiles.length).toBeGreaterThan(0);
  expect(tiles.filter((_, i) => i % 2 === 0).every((v) => v === '0'), 'squares').toBe(true);
  expect(tiles.filter((_, i) => i % 2 === 1).every((v) => v === 'bg'), 'pieces').toBe(true);
  await tile(page, 'Saturday 9 January').tap();
  await expectScreen(page, 'daily-poster');
  await settle(page);
  await solveIt(page).tap();
  await solvePuzzle(page, 2027, 1, 9);
  await settle(page);
  await button(page, 'Your posters').tap();
  await expectScreen(page, 'wall');
  const now = await paint(tile(page, 'Saturday 9 January'));
  expect(now.shut).toBe(0);
  expect(now.bg).not.toBe(BLACK_BG);
  expect(now.result).toBe('First');
  expect(errors).toEqual([]);
});

async function lookAgain(page: Page) {
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
  });
}

test('a past weekday can be solved and opened again, and leaves the streak alone', async ({ page }) => {
  const errors = watchErrors(page);
  await openWall(page, NOON, { [jan(18)]: 1, [jan(19)]: 2 }, { current: 2, best: 6, lastDay: jan(19) });
  await expect(line(page)).toHaveText('Streak two days. Best 6.');
  await expect(tile(page, 'Friday 15 January')).toHaveAccessibleName('Friday 15 January, three rooks, not solved yet');
  await tile(page, 'Friday 15 January').tap();
  await expectScreen(page, 'daily-poster');
  await expect(page.getByText('Friday 15 January')).toBeVisible();
  await settle(page);
  await solveIt(page).tap();
  await solvePuzzle(page, 2027, 1, 15);
  expect(await streak(page)).toBe(2);
  await settle(page);
  await button(page, 'Your posters').tap();
  await expectScreen(page, 'wall');
  await expect(tile(page, 'Friday 15 January')).toHaveAccessibleName('Friday 15 January, three rooks, solved on the first try');
  await expect(tile(page, 'Friday 15 January')).toContainText('First');
  await expect(line(page)).toHaveText('Streak two days. Best 6.');
  await settle(page);
  await tile(page, 'Friday 15 January').tap();
  await seeResult(page).tap();
  await expectScreen(page, 'daily-solved');
  expect(errors).toEqual([]);
});

test('a missed Sunday is dark on the wall until it is found, and leaves the streak alone', async ({ page }) => {
  const errors = watchErrors(page);
  await openWall(page);
  const sunday = tile(page, 'Sunday 10 January');
  const colours = () => sunday.evaluate((el) => [...new Set([...el.querySelectorAll('svg *')].map((n) => getComputedStyle(n).fill))].sort().join(' '));
  await expect(sunday).toHaveAccessibleName('Sunday 10 January, three hidden, not found yet');
  const dark = await colours();
  await sunday.tap();
  await expectScreen(page, 'sunday-poster');
  await settle(page);
  await button(page, 'Find them').tap();
  await expectScreen(page, 'sunday-rules');
  await settle(page);
  await button(page, 'Got it').tap();
  await expectScreen(page, 'sunday-start');
  await settle(page);
  await solveHunt(page, hunts[1]!);
  expect(await streak(page)).toBe(0);
  await settle(page);
  await button(page, 'Your posters').tap();
  await expect(sunday).toHaveAccessibleName(/^Sunday 10 January, three hidden, found in/);
  expect(await colours()).not.toBe(dark);
  expect(errors).toEqual([]);
});

test('the wall by keyboard only: open, last month, a past day, and back', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-02-03T12:00:00'));
  await openPage(page, '/');
  await expect(headline(page)).toBeVisible();
  const tabTo = async (name: RegExp) => {
    for (let n = 0; n < 45; n++) {
      await page.keyboard.press('Tab');
      if (name.test(await page.evaluate(() => document.activeElement!.getAttribute('aria-label') ?? document.activeElement!.textContent!))) return;
    }
    throw new Error(`${name} cannot be reached with Tab`);
  };
  await tabTo(/^Poster wall$/);
  await page.keyboard.press('Enter');
  await expectScreen(page, 'wall');
  await expect(headline(page)).toBeFocused();
  await tabTo(/^January$/);
  await settle(page);
  await page.keyboard.press('Space');
  await expect(headline(page)).toHaveAccessibleName('January');
  await tabTo(/^Friday 29 January/);
  await expect(tile(page, 'Friday 29 January')).toBeInViewport({ ratio: 0.9 });
  await page.keyboard.press('Enter');
  await expectScreen(page, 'daily-poster');
  await expect(page.getByText('Friday 29 January')).toBeVisible();
  await page.goBack();
  await expect(headline(page)).toHaveAccessibleName('January');
});

for (const vp of [{ width: 390, height: 844 }, { width: 390, height: 500 }, { width: 195, height: 422 }]) {
  test(`Back from a past day returns to the same month and place at ${vp.width} x ${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await openWall(page, '2027-03-20T12:00:00');
    await button(page, 'February').tap();
    await expect(headline(page)).toHaveAccessibleName('February');
    await settle(page);
    const day = tile(page, 'Friday 12 February');
    await day.scrollIntoViewIfNeeded();
    const y = (await day.boundingBox())!.y;
    await day.tap();
    await expectScreen(page, 'daily-poster');
    await page.goBack();
    await expect(headline(page)).toHaveAccessibleName('February');
    await expect.poll(async () => Math.abs((await day.boundingBox())!.y - y)).toBeLessThan(2);
  });
}

// The wall scrolls inside a box in tall windows and as a whole page in short ones.
// Turning the phone switches between them, and the place used to be lost.
test('turning the phone keeps the same posters in view on the wall', async ({ page }) => {
  await openWall(page, '2027-03-20T12:00:00');
  await button(page, 'February').tap();
  await expect(headline(page)).toHaveAccessibleName('February');
  const day = tile(page, 'Friday 12 February');
  await day.scrollIntoViewIfNeeded();
  await expect(day).toBeInViewport();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(400);
  await expect(day).toBeInViewport();
  await day.tap(); // turned back while the poster is open
  await expectScreen(page, 'daily-poster');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goBack();
  await expectScreen(page, 'wall');
  await page.waitForTimeout(400);
  await expect(day).toBeInViewport();
});

test('Back right after tapping a poster keeps the place', async ({ page }) => {
  await openWall(page, '2027-03-20T12:00:00');
  const day = tile(page, 'Wednesday 10 March');
  await day.scrollIntoViewIfNeeded();
  await settle(page);
  const y = (await day.boundingBox())!.y;
  await day.tap();
  await page.goBack();
  await expectScreen(page, 'wall');
  await settle(page);
  expect(Math.abs((await day.boundingBox())!.y - y)).toBeLessThan(2);
});

test('double taps open one screen only, so one Back returns', async ({ page }) => {
  await openWall(page, '2027-03-20T12:00:00');
  const twice = async (b: ReturnType<typeof button>) => {
    const r = (await b.boundingBox())!;
    for (let n = 0; n < 2; n++) await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    await settle(page);
  };
  await twice(button(page, 'February'));
  await expect(headline(page)).toHaveAccessibleName('February');
  await tile(page, 'Friday 5 February').scrollIntoViewIfNeeded();
  await twice(tile(page, 'Friday 5 February'));
  await expectScreen(page, 'daily-poster');
  await page.goBack();
  await expect(headline(page)).toHaveAccessibleName('February');
  await page.goBack();
  await expect(headline(page)).toHaveAccessibleName('March');
});

test('from the last day of the files back to January, every month is whole', async ({ page }) => {
  const errors = watchErrors(page);
  await openWall(page, '2027-12-31T12:00:00');
  await expect(days(page)).toHaveCount(31);
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November'];
  for (let m = 11; m >= 1; m--) {
    await button(page, months[m - 1]!).tap();
    await expect(headline(page)).toHaveAccessibleName(months[m - 1]!);
    await expect(days(page)).toHaveCount(new Date(Date.UTC(2027, m, 0)).getUTCDate());
    await settle(page);
  }
  await expect(button(page, 'December')).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const [iso, month, count, last] of [
  ['2026-12-23T12:00:00', 'January', 1, 'Friday 1 January'], ['2027-01-01T00:00:05', 'January', 1, 'Friday 1 January'],
  ['2027-02-01T12:00:00', 'February', 1, 'Monday 1 February'], ['2028-01-01T12:00:00', 'January', 1, 'Saturday 1 January'],
  ['2028-02-29T12:00:00', 'February', 29, 'Tuesday 29 February'],
] as const) {
  test(`the wall on ${iso.slice(0, 10)}`, async ({ page }) => {
    const errors = watchErrors(page);
    await openWall(page, iso);
    await expect(headline(page)).toHaveAccessibleName(month);
    await expect(days(page)).toHaveCount(count);
    await expect(tile(page, last)).toBeVisible();
    expect(errors).toEqual([]);
  });
}

for (const [from, to, month, count] of [['2027-01-05T23:59:50', '2027-01-06T00:00:05', 'January', 6],
  ['2027-01-31T23:59:50', '2027-02-01T00:00:05', 'February', 1], ['2027-12-31T23:59:50', '2028-01-01T00:00:05', 'January', 1]] as const) {
  test(`the wall left open over midnight, ${from.slice(0, 10)}, gains the new day`, async ({ page }) => {
    await openWall(page, from);
    await page.clock.setFixedTime(new Date(to));
    await lookAgain(page);
    await expect(headline(page)).toHaveAccessibleName(month);
    await expect(days(page)).toHaveCount(count);
  });
}

test('a day solved in another tab changes on an open wall', async ({ page, context }) => {
  await openWall(page);
  const other = await context.newPage();
  await openWall(other);
  await tile(other, 'Friday 15 January').tap();
  await settle(other);
  await solveIt(other).tap();
  await solvePuzzle(other, 2027, 1, 15);
  await expect(tile(page, 'Friday 15 January')).toHaveAccessibleName(/solved on the first try/);
});

for (const [kind, setup] of Object.entries({
  blocked: () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }); },
  full: () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; },
  damaged: () => {
    if (!sessionStorage.getItem('bad')) {
      sessionStorage.setItem('bad', '1');
      localStorage.setItem('motley', '{"v":1,"daily":{"20833":"x","20832":{"tries":"<img src=x onerror=alert(1)>","solved":true}},"streak":{"current":"<b>9</b>"}}');
    }
  },
})) {
  test(`with storage ${kind} a past day is lit on the wall after solving it`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(setup);
    await page.clock.setFixedTime(new Date(NOON));
    await openPage(page, '/');
    await button(page, 'Poster wall').tap();
    await expect(line(page)).toHaveText('Solve today’s puzzle to start a streak.');
    await settle(page);
    await tile(page, 'Friday 15 January').tap();
    await settle(page);
    await solveIt(page).tap();
    await solvePuzzle(page, 2027, 1, 15);
    await settle(page);
    await button(page, 'Your posters').tap();
    await expect(tile(page, 'Friday 15 January')).toHaveAccessibleName(/solved on the first try/);
    expect(errors).toEqual([]);
  });
}

for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 195, height: 422 }, { width: 844, height: 390 }]) {
  test(`long results fit their posters at ${vp.width} x ${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await openWall(page, '2027-01-31T12:00:00', { [jan(3)]: 27, [jan(10)]: 60, [jan(17)]: 61, [jan(20)]: 40, [jan(30)]: 6, [jan(31)]: 1_000_000 },
      { current: 365, best: 365, lastDay: jan(31) });
    await expect(tile(page, 'Sunday 3 January')).toHaveAccessibleName(/found in 27 looks$/);
    const problems = await page.evaluate(() => {
      const out: string[] = [];
      if (document.documentElement.scrollWidth > innerWidth) out.push('scrolls sideways');
      for (const li of document.querySelectorAll('li')) {
        const b = li.querySelector('button')!;
        const box = b.getBoundingClientRect();
        const words = [...b.querySelectorAll('*')].filter((e) => !e.closest('svg') && !e.children.length && e.textContent!.trim());
        const rects = words.map((e) => {
          const range = document.createRange();
          range.selectNodeContents(e);
          const size = parseFloat(getComputedStyle(e).fontSize);
          if (size < 16) out.push(`${e.textContent}: ${size} px`);
          return range.getBoundingClientRect();
        });
        for (const r of rects) if (r.left < box.left || r.right > box.right + 0.5) out.push(`${b.getAttribute('aria-label')}: text runs out`);
        const [a, c] = rects;
        if (a && c && a.right > c.left && a.bottom > c.top + 1) out.push(`${b.getAttribute('aria-label')}: texts overlap`);
      }
      return out;
    });
    expect(problems).toEqual([]);
  });
}

/** The list's top edge, and every row's top and bottom, in page pixels. */
const rows = (page: Page) => page.evaluate(() => {
  const list = document.querySelector('.wall-days')!.getBoundingClientRect();
  const all = [...document.querySelectorAll('.wall-days button')].map((b) => b.getBoundingClientRect());
  return { top: list.top, bottom: list.bottom, rows: all.map((r) => [r.top, r.bottom] as const) };
});
for (const [width, height] of [[320, 568], [360, 800], [375, 812]] as const) {
  test(`the wall opens on whole rows with the latest day in view at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const iso of ['2027-02-10T12:00:00', '2027-01-31T12:00:00', '2027-03-20T12:00:00']) {
      await openWall(page, iso);
      const r = await rows(page);
      const cut = r.rows.filter(([a, b]) => (a < r.top - 2 && b > r.top + 2) || (a < r.bottom - 2 && b > r.bottom + 2));
      expect(cut, iso).toEqual([]);
      expect(r.rows.at(-1)![1], iso).toBeLessThanOrEqual(r.bottom + 2);
      expect(r.rows.at(-1)![0], iso).toBeGreaterThanOrEqual(r.top);
    }
  });
}

// BUG (very low, looks only): a 1 px line of the row above shows along the top of the list.
test('no line of the row above shows when the wall opens at 360 x 800', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await openWall(page, '2027-02-10T12:00:00');
  const r = await rows(page);
  const first = Math.min(...r.rows.map(([a]) => a).filter((a) => a > r.top - 2));
  expect(first - r.top, 'px of the row above in view').toBeLessThan(0.5);
});

// SPEC "Poster system": about one day in three has tiles, each with one piece, on the poster and on the wall.
// By the step 10 day rule, 9 and 25 January 2027 have tiles.
for (const [d, words, n] of [[9, 'six knights', 6], [25, 'two queens', 2]] as const) {
  test(`a day with tiles shows ${words} on the poster and on the wall`, async ({ page }) => {
    const errors = watchErrors(page);
    const shown = (art: Locator) => art.locator('path').evaluateAll((all) => {
      const paths = all.map((p) => p.getAttribute('d')!), silhouettes = paths.filter((p) => /[Aa]|C/.test(p));
      const turned = all.filter((p) => p.getAttribute('transform')?.includes('rotate(180)'));
      return { pieces: silhouettes.length, turned: turned.length };
    });
    await openWall(page, `2027-01-${String(d).padStart(2, '0')}T12:00:00`);
    const onWall = await shown(page.locator(`.tile[data-day="${jan(d)}"] .tile-art`));
    expect(onWall.pieces).toBe(n);
    expect(onWall.turned).toBe(Math.floor(n / 2));
    await page.locator(`.tile[data-day="${jan(d)}"]`).tap();
    await expectScreen(page, 'daily-poster');
    await expect(headline(page)).toHaveAccessibleName(new RegExp(`^${words}$`, 'i'));
    expect(await shown(page.locator('.poster-art'))).toMatchObject({ pieces: n, turned: Math.floor(n / 2) });
    expect(errors).toEqual([]);
  });
}
