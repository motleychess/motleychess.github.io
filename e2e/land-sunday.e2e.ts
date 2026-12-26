import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, openPage, watchErrors } from './helpers';
import { button, cell, hunts, settle, sundayDate } from './hunt';

// Land on Sundays (src/land.ts turnTiles, ui/to-sunday.ts, SPEC Transitions): the poster's tiles turn dark and split into
// the hunt's squares, all alike; once solved, the squares gather back into the tiles, lit. The other tests use reduced
// motion; these do not, except where they say so.

const WEEK = 1, HUNT = hunts[WEEK]!; // Sunday 10 January 2027
const layers = (page: Page) => page.locator('#app > div[aria-hidden]').count();

// The rules already seen, so "Find them" goes straight to the hunt.
async function openSunday(page: Page) {
  await page.addInitScript(() => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', JSON.stringify({ v: 1, seen: { rules: true, help: true } })); });
  await page.clock.setFixedTime(new Date(`${sundayDate(WEEK)}T12:00:00`));
  await openPage(page, '/');
  await expect(button(page, 'Find them')).toBeVisible();
  await settle(page);
}
// Presses a button. Returns how long the animations it started last, in ms, and how many layers there are just after.
// pause: they stay paused at the start, for frames.
function press(page: Page, name: string, pause = false): Promise<{ ms: number; layer: number }> {
  return page.evaluate(([name, pause]) => {
    const before = new Set(document.getAnimations());
    [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === name)!.click();
    const mine = document.getAnimations().filter((a) => !before.has(a));
    if (pause) { mine.forEach((a) => a.pause()); (window as unknown as { mine: Animation[] }).mine = mine; }
    return { ms: Math.max(0, ...mine.map((a) => Number(a.effect!.getComputedTiming().endTime))), layer: document.querySelectorAll('#app > div[aria-hidden]').length };
  }, [name, pause] as const);
}
const seek = (page: Page, ms: number) => page.evaluate((ms) => (window as unknown as { mine: Animation[] }).mine.forEach((a) => { a.currentTime = ms; }), ms);
// Every piece where it hides, with reduced motion so nothing waits.
async function placeAll(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (let j = 0; j < HUNT.pieces.length; j++) {
    await page.locator('.tray .slot').nth(j).tap();
    await cell(page, HUNT.at[j]!).tap();
    await settle(page);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}

test('Find them turns the tiles into the hunt, about 0.65 s, with focus at once and no layer left', async ({ page }) => {
  const errors = watchErrors(page);
  await openSunday(page);
  const { ms, layer } = await press(page, 'Find them');
  expect(layer).toBe(1);
  expect(ms).toBeGreaterThan(600);
  expect(ms).toBeLessThan(850);
  await expectScreen(page, 'sunday-start');
  await expect(page.locator('.play-title')).toBeFocused(); // at the change of screen, not at the end
  await expect.poll(() => layers(page)).toBe(0);
  // Nothing is left hidden, small or out of place.
  const odd = await page.evaluate(() => [...document.querySelectorAll('.hunt-board > *, .tray .slot, .tray path, .play-title, .play-note, .actions, .hunt-figure')]
    .filter((e) => getComputedStyle(e).opacity !== '1' || getComputedStyle(e).visibility !== 'visible' || e.getAnimations().length).length);
  expect(odd).toBe(0);
  expect(errors).toEqual([]);
});

test('Check gathers the squares into the lit tiles of the result, and leaves no layer', async ({ page }) => {
  const errors = watchErrors(page);
  await openSunday(page);
  await press(page, 'Find them');
  await expect.poll(() => layers(page)).toBe(0);
  await placeAll(page);
  const { ms, layer } = await press(page, 'Check');
  expect(layer).toBe(1);
  expect(ms).toBeGreaterThan(600);
  expect(ms).toBeLessThan(850);
  await expectScreen(page, 'sunday-found');
  await expect(page.locator('.solved-title')).toBeFocused();
  await expect.poll(() => layers(page)).toBe(0);
  const odd = await page.evaluate(() => [...document.querySelectorAll('.grid-tile, .date-row, .result-note, .actions, .headline')]
    .filter((e) => getComputedStyle(e).opacity !== '1' || e.getAnimations().length).length);
  expect(odd).toBe(0);
  expect(errors).toEqual([]);
});

test('with reduced motion both are a plain change', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSunday(page);
  expect(await press(page, 'Find them')).toEqual({ ms: 0, layer: 0 });
  await expectScreen(page, 'sunday-start');
  await placeAll(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await press(page, 'Check')).toEqual({ ms: 0, layer: 0 });
  await expectScreen(page, 'sunday-found');
});

test('the rules first, and from them to the hunt, are plain changes', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${sundayDate(WEEK)}T12:00:00`));
  await openPage(page, '/');
  await settle(page);
  expect(await press(page, 'Find them')).toEqual({ ms: 0, layer: 0 });
  await expectScreen(page, 'sunday-rules');
  await settle(page);
  expect(await press(page, 'Got it')).toEqual({ ms: 0, layer: 0 });
  await expectScreen(page, 'sunday-start');
});

test('a tap on a square during it ends it and opens the square', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them');
  await page.waitForTimeout(150);
  expect(await layers(page)).toBe(1);
  const closed = [...Array(36).keys()].find((i) => !HUNT.at.includes(i) && !HUNT.open.includes(i))!;
  await cell(page, closed).tap();
  expect(await layers(page)).toBe(0);
  await expect(cell(page, closed)).toHaveAttribute('aria-label', /open, \d/);
});

test('a key during it ends it and still counts', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them');
  await page.keyboard.press('Tab');
  expect(await layers(page)).toBe(0);
  await expect(page.locator(':focus')).toHaveCount(1);
});

test('Back in the middle, and starting twice, leave no layer', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them');
  await page.goBack();
  await expect(button(page, 'Find them')).toBeVisible();
  expect(await layers(page)).toBe(0);
  await settle(page);
  await press(page, 'Find them');
  await page.goBack();
  await expect(button(page, 'Find them')).toBeVisible();
  await settle(page);
  await press(page, 'Find them');
  expect(await layers(page)).toBe(1);
  await expect.poll(() => layers(page)).toBe(0);
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.hunt-board > *')].filter((e) => getComputedStyle(e).opacity !== '1').length);
  expect(hidden).toBe(0);
});

test('held sideways both ways work and leave no layer', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await openSunday(page);
  expect((await press(page, 'Find them')).layer).toBe(1);
  await expect.poll(() => layers(page)).toBe(0);
  await placeAll(page);
  expect((await press(page, 'Check')).layer).toBe(1);
  await expectScreen(page, 'sunday-found');
  await expect.poll(() => layers(page)).toBe(0);
});

test('turning the phone ends it', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => layers(page)).toBe(0);
});

test('on the way in no frame shows where a piece is hiding: every square alike', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them', true);
  const board = await page.evaluate(() => { const r = document.querySelector('.hunt-board')!.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
  const centres = await page.evaluate(() => [...document.querySelectorAll('.hunt-board > *')].map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
  // From 186 ms, when the last tile has turned dark.
  const plain = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tile').trim());
  for (const ms of [190, 230, 260, 330, 400, 425]) {
    await seek(page, ms);
    await page.waitForTimeout(50);
    const shot = (await page.screenshot()).toString('base64');
    const { stray, colours } = await page.evaluate(async ([shot, board, centres, plain]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${shot}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const k = img.width / innerWidth, at = (x: number, y: number) => [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data.slice(0, 3)];
      const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const bg = hex(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()), dark = hex(plain);
      // Every pixel over the board is the background, the dark, or an edge between the two: nothing else shows there.
      const [x0, y0, w, h] = board, data = g.getImageData(Math.round(x0! * k), Math.round(y0! * k), Math.round(w! * k), Math.round(h! * k)).data;
      let stray = 0;
      for (let i = 0; i < data.length; i += 4) {
        const t = (data[i]! - bg[0]!) / (dark[0]! - bg[0]!);
        if (t < -0.15 || t > 1.15 || [1, 2].some((j) => Math.abs(data[i + j]! - (bg[j]! + t * (dark[j]! - bg[j]!))) > 3)) stray++;
      }
      return { stray, colours: centres.map(([x, y]) => at(x!, y!).join(',')) };
    }, [shot, board, centres, plain] as const);
    expect(stray, `${ms} ms: pixels over the board in another colour`).toBe(0);
    // Once all are near their places, just before the first group lands (430 ms), all 36 are the same.
    if (ms === 425) expect(new Set(colours).size, `${ms} ms: ${[...new Set(colours)]}`).toBe(1);
  }
});

// Sound: the press makes its tap, then one place about 470 ms later, unless a tap ended it first.
const notes = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { starts: number[] }, Real = AudioContext;
  w.starts = [];
  window.AudioContext = class extends Real {
    override createOscillator() { const n = super.createOscillator(), s = n.start.bind(n); n.start = (...a: number[]) => { w.starts.push(performance.now()); s(...a); }; return n; }
    override createBufferSource() { const n = super.createBufferSource(), s = n.start.bind(n); n.start = (...a: number[]) => { w.starts.push(performance.now()); s(...a); }; return n; }
  };
});
const startsAfter = (page: Page, from: number) => page.evaluate((from) => (window as unknown as { starts: number[] }).starts.filter((t) => t > from).length, from);

test('the roster comes down with one sound, and none when a tap ends it early', async ({ page }) => {
  await notes(page);
  await openSunday(page);
  await page.mouse.click(5, 820); // a first tap, so sound may play
  await settle(page);
  await button(page, 'Find them').tap();
  const pressed = await page.evaluate(() => performance.now());
  await page.waitForTimeout(300);
  expect(await startsAfter(page, pressed + 300)).toBe(0);
  await page.waitForTimeout(500);
  expect(await startsAfter(page, pressed + 300), 'place').toBeGreaterThan(0);

  await button(page, 'Poster').tap();
  await expect(button(page, 'Find them')).toBeVisible();
  await page.waitForTimeout(900);
  await button(page, 'Find them').tap();
  await page.mouse.click(5, 120); // ends it: an empty spot of the header
  const ended = await page.evaluate(() => performance.now());
  await page.waitForTimeout(700);
  expect(await startsAfter(page, ended + 50), 'nothing after it ended').toBe(0);
  await expect(headline(page)).toBeVisible();
});
