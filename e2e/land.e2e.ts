import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, openPage, puzzleFor, solveIt, square, watchErrors } from './helpers';
import { btn, DATE, GAMES, savedGame } from './beat';

// Land, poster to board (src/land.ts, ui/to-board.ts, SPEC Transitions). The other tests use reduced motion; these do not.

const DAY = '2027-01-04T12:00:00'; // a Monday: "Four queens", striped
const layers = (page: Page) => page.locator('#app > div[aria-hidden]').count();
// How long the animations started by this press last, in ms, or 0 for none.
async function pressAndMeasure(page: Page, name: string): Promise<{ ms: number; layer: number }> {
  return page.evaluate((name) => {
    const before = new Set(document.getAnimations());
    [...document.querySelectorAll<HTMLButtonElement>('.actions button')].find((b) => b.textContent === name)!.click();
    const mine = document.getAnimations().filter((a) => !before.has(a));
    return { ms: Math.max(0, ...mine.map((a) => Number(a.effect!.getComputedTiming().endTime))), layer: document.querySelectorAll('#app > div[aria-hidden]').length };
  }, name);
}
async function openDay(page: Page, iso = DAY) {
  await page.clock.setFixedTime(new Date(iso));
  await openPage(page, '/');
  await expect(solveIt(page)).toBeVisible();
}

test('Solve it lands the poster on the board, about 0.65 s, and leaves no layer behind', async ({ page }) => {
  const errors = watchErrors(page);
  await openDay(page);
  const { ms, layer } = await pressAndMeasure(page, 'Solve it');
  expect(layer).toBe(1);
  expect(ms).toBeGreaterThan(550);
  expect(ms).toBeLessThan(750);
  await expectScreen(page, 'daily-board');
  await expect(headline(page)).toBeFocused(); // at the change of screen, not at the end
  await expect.poll(() => layers(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('a replay of the same board goes at half pace', async ({ page }) => {
  await openDay(page);
  const first = await pressAndMeasure(page, 'Solve it');
  await expect.poll(() => layers(page)).toBe(0);
  await btn(page, 'Poster').tap();
  await expect(solveIt(page)).toBeVisible();
  const again = await pressAndMeasure(page, 'Solve it');
  expect(again.layer).toBe(1);
  expect(again.ms / first.ms).toBeGreaterThan(0.45);
  expect(again.ms / first.ms).toBeLessThan(0.56);
});

test('a reroll goes at half pace', async ({ page }) => {
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  await btn(page, 'Reroll').tap();
  await page.waitForTimeout(600);
  const r = await pressAndMeasure(page, (await page.locator('.actions .btn-main').textContent())!);
  expect(r.layer).toBe(1);
  expect(r.ms).toBeGreaterThan(250);
  expect(r.ms).toBeLessThan(400);
});

test('a tap on a piece during it ends it and picks the piece up', async ({ page }) => {
  const p = puzzleFor(2027, 1, 4);
  await openDay(page);
  await pressAndMeasure(page, 'Solve it');
  await page.waitForTimeout(120);
  expect(await layers(page)).toBe(1);
  await square(page, p.from).tap();
  expect(await layers(page)).toBe(0);
  await expect(square(page, p.from)).toHaveAttribute('aria-pressed', 'true');
  await expectScreen(page, 'daily-selected');
});

test('a key during it ends it and still counts', async ({ page }) => {
  await openDay(page);
  await pressAndMeasure(page, 'Solve it');
  await page.keyboard.press('Tab');
  expect(await layers(page)).toBe(0);
  await expect(page.locator(':focus')).toHaveCount(1);
});

test('Back in the middle, and starting twice, leave no layer', async ({ page }) => {
  await openDay(page);
  await pressAndMeasure(page, 'Solve it');
  await page.goBack();
  await expect(solveIt(page)).toBeVisible();
  expect(await layers(page)).toBe(0);
  await pressAndMeasure(page, 'Solve it');
  await page.goBack();
  await expect(solveIt(page)).toBeVisible();
  await pressAndMeasure(page, 'Solve it');
  expect(await layers(page)).toBe(1);
  await expect.poll(() => layers(page)).toBe(0);
  // Nothing is left hidden or small on the board.
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.board .piece')].filter((e) => { const r = e.getBoundingClientRect(); return r.width < 10 || getComputedStyle(e.querySelector('path')!).visibility !== 'visible'; }).length);
  expect(hidden).toBe(0);
});

test('with reduced motion it is a plain change', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDay(page);
  const r = await pressAndMeasure(page, 'Solve it');
  expect(r).toEqual({ ms: 0, layer: 0 });
  await expectScreen(page, 'daily-board');
});

test('held sideways it lands too', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await openDay(page);
  const r = await pressAndMeasure(page, 'Solve it');
  expect(r.layer).toBe(1);
  await expect.poll(() => layers(page)).toBe(0);
});

test('a game under way with fewer of the pieces than the poster shows changes plainly', async ({ page }) => {
  // Saved games some moves in: count what the poster shows and what the board has, and expect Land only where they
  // agree. At least one of them differs.
  let differed = 0;
  for (const fix of [GAMES.win, GAMES.stalemate, GAMES.fifty]) {
    const context = await page.context().browser()!.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const tab = await context.newPage();
    await tab.addInitScript((v) => { localStorage.setItem('motley', v); }, savedGame(fix));
    await tab.clock.setFixedTime(new Date(DATE));
    await openPage(tab, '/');
    await btn(tab, 'Beat').tap();
    await expect(btn(tab, 'Carry on')).toBeVisible();
    const [shows, kind] = await tab.evaluate(() => {
      const n = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen'];
      const [count, name] = document.querySelector('.poster-art')!.getAttribute('aria-label')!.split(' ') as [string, string];
      return [n.indexOf(count), name.replace(/s$/, '')] as const;
    });
    const r = await pressAndMeasure(tab, 'Carry on');
    const has = await tab.evaluate((kind) => [...document.querySelectorAll('.sq')].filter((b) => (b.getAttribute('aria-label') ?? '').includes(`your ${kind}`)).length, kind);
    if (has !== shows) differed++;
    expect(r.layer, `${fix.armies}: shows ${shows}, has ${has}`).toBe(has === shows ? 1 : 0);
    await context.close();
  }
  expect(differed).toBeGreaterThan(0);
});

// Sound: the press makes its tap, then one place about 470 ms later, unless a tap ended Land first.
const notes = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { starts: number[] }, Real = AudioContext;
  w.starts = [];
  window.AudioContext = class extends Real {
    override createOscillator() { const n = super.createOscillator(), s = n.start.bind(n); n.start = (...a: number[]) => { w.starts.push(performance.now()); s(...a); }; return n; }
    override createBufferSource() { const n = super.createBufferSource(), s = n.start.bind(n); n.start = (...a: number[]) => { w.starts.push(performance.now()); s(...a); }; return n; }
  };
});
const startsAfter = (page: Page, from: number) => page.evaluate((from) => (window as unknown as { starts: number[] }).starts.filter((t) => t > from).length, from);

test('the pieces come down with one sound, and none when a tap ends it early', async ({ page }) => {
  await notes(page);
  await openDay(page);
  await page.mouse.click(5, 400); // a first tap, so sound may play
  await solveIt(page).tap();
  const pressed = await page.evaluate(() => performance.now());
  await page.waitForTimeout(300);
  const before = await startsAfter(page, pressed + 300);
  expect(before).toBe(0);
  await page.waitForTimeout(500);
  expect(await startsAfter(page, pressed + 300), 'place').toBeGreaterThan(0);

  await btn(page, 'Poster').tap();
  await expect(solveIt(page)).toBeVisible();
  await page.waitForTimeout(600);
  await solveIt(page).tap();
  await page.mouse.click(5, 400); // ends it: an empty spot beside the board
  const ended = await page.evaluate(() => performance.now());
  await page.waitForTimeout(700);
  expect(await startsAfter(page, ended + 50), 'nothing after it ended').toBe(0);
});

test('the rest of the poster art goes in one step, never through a colour between it and the background', async ({ page }) => {
  // Sky bands: orange and navy bands on light blue. Halfway through a fade the orange would be pink-grey.
  await openDay(page, '2027-01-27T12:00:00');
  await page.waitForTimeout(600);
  const mixes = async (ms: number) => {
    await page.evaluate((ms) => {
      const w = window as unknown as { mine?: Animation[] };
      if (!w.mine) {
        const before = new Set(document.getAnimations());
        [...document.querySelectorAll<HTMLButtonElement>('.actions button')].find((b) => b.textContent === 'Solve it')!.click();
        w.mine = document.getAnimations().filter((a) => !before.has(a));
        w.mine.forEach((a) => a.pause());
      }
      w.mine.forEach((a) => { a.currentTime = ms; });
    }, ms);
    await page.waitForTimeout(50);
    const shot = (await page.screenshot()).toString('base64');
    return page.evaluate(async (shot) => {
      const img = new Image();
      img.src = `data:image/png;base64,${shot}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data, mid = [0xc7, 0x96, 0x9b]; // orange and sky blue, half and half
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i]! - mid[0]!) + Math.abs(d[i + 1]! - mid[1]!) + Math.abs(d[i + 2]! - mid[2]!) < 30) n++;
      return n;
    }, shot);
  };
  for (const ms of [40, 60, 90, 119]) expect(await mixes(ms), `${ms} ms`).toBeLessThan(400);
});
