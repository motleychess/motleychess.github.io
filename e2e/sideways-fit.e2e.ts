import { test, expect, type Page } from '@playwright/test';
import { FOOTER, openPage, expectScreen } from './helpers';

// Step 9b playtest: windows held sideways that are not phones (tablets, small desktop windows), where the column of
// words beside a full-height board is narrow.

const at = (s: { width: number; height: number }) => `${s.width} x ${s.height}`;
const resign = (page: Page) => page.locator('.frame > .actions .resign');

/** For each board button: its box, and the box of its visible text, by lines. Hidden labels (visibility: hidden) are left out. */
const labels = (page: Page) => page.locator('.frame > .actions .btn').evaluateAll((all) => all.map((b) => {
  const box = b.getBoundingClientRect();
  const rects: DOMRect[] = [];
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) {
      if (!n.textContent!.trim() || getComputedStyle(n.parentElement!).visibility === 'hidden') return;
      const r = document.createRange();
      r.selectNodeContents(n);
      rects.push(...[...r.getClientRects()].filter((q) => q.width > 0));
    } else n.childNodes.forEach(walk);
  };
  walk(b);
  return {
    name: (b as HTMLElement).innerText.trim().replace(/\s+/g, ' '),
    lines: new Set(rects.map((q) => Math.round(q.top))).size,
    room: Math.min(Math.min(...rects.map((q) => q.top)) - box.top, box.bottom - Math.max(...rects.map((q) => q.bottom))),
    side: Math.min(Math.min(...rects.map((q) => q.left)) - box.left, box.right - Math.max(...rects.map((q) => q.right))),
    box: [box.left, box.top, box.width, box.height].map((v) => Math.round(v * 10) / 10),
    bottom: Math.max(box.bottom, ...rects.map((q) => q.bottom)),
  };
}));
const scrolls = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollHeight - innerHeight);

// BUG (high): an iPad held sideways (1024 x 768), a 800 x 600 window and others get a 101 px wide Resign button. Its
// "Tap again to resign" takes three lines in a 52 or 58 px button: "to resign" runs out of the button and off the
// bottom of the window. The hidden three-line label also makes the page scroll 5 px before any tap.
for (const size of [{ width: 1024, height: 768 }, { width: 1000, height: 750 }, { width: 800, height: 600 }, { width: 700, height: 450 }, { width: 640, height: 400 }]) {
  test(`at ${at(size)}, "Tap again to resign" stays inside its button and the board does not scroll`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    await openPage(page, '/?screen=run-board');
    await expectScreen(page, 'run-board');
    expect(await scrolls(page), 'the board fits without scrolling').toBe(0);
    await resign(page).tap();
    await expect(resign(page)).toHaveAccessibleName('Tap again to resign');
    for (const l of await labels(page)) {
      expect(l.lines, `${l.name}: at most two lines`).toBeLessThanOrEqual(2);
      expect(l.room, `${l.name}: its words stay inside the button`).toBeGreaterThanOrEqual(6);
      expect(l.bottom, `${l.name}: on screen`).toBeLessThanOrEqual(size.height + 0.5);
    }
  });
}

// BUG (medium): Decided 24 Dec: "Leave for now" and "Start again" take two lines only on the smallest windows
// (320 x 568, 568 x 320, 667 x 375), one line elsewhere. On an iPad held sideways (1024 x 768, 1112 x 834) and at
// 800 x 600 they take two lines in a 52 px button, 4 px from its border: the fault the 58 px buttons fixed on phones.
for (const [screen, name] of [['run-board', 'Leave for now'], ['daily-board', 'Start again']] as const) {
  for (const size of [{ width: 1024, height: 768 }, { width: 1112, height: 834 }, { width: 800, height: 600 }]) {
    test(`at ${at(size)}, "${name}" on ${screen} takes one line`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize(size);
      await openPage(page, `/?screen=${screen}`);
      await expectScreen(page, screen);
      // The buttons are placed a frame after the board is laid out (stackButtons in ui/sideways.ts).
      await expect.poll(async () => (await labels(page)).find((x) => x.name === name)?.lines, `${name}: one line`).toBe(1);
    });
  }
}

// BUG (low): Decided 24 Dec: the Sunday rules fit without scrolling held sideways, using smaller example squares at
// 568 x 320. Windows 560 to 567 px wide are held sideways too, but do not get the smaller squares: the rules scroll
// about 43 to 53 px at every height tried, 320 to 360.
for (const size of [{ width: 560, height: 320 + FOOTER }, { width: 564, height: 360 + FOOTER }]) {
  test(`the Sunday rules fit at ${at(size)}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    await openPage(page, '/?screen=sunday-rules');
    await expectScreen(page, 'sunday-rules');
    // The rules fit themselves to the window a frame after it is laid out (screens/sunday-rules.ts), as Help does.
    await expect.poll(() => scrolls(page), { timeout: 2000 }).toBe(0);
  });
}

// Decided 24 Dec: boards held sideways always fill the window's height down to the footer, with no band above or
// below. Where the room beside the board is too narrow for both buttons side by side with one-line labels and the
// window is high enough, they stand one above the other. Small phones keep the row, with two-line labels.
const SIZES = [[560, 320], [568, 320], [620, 375], [640, 400], [667, 375], [700, 450], [740, 360], [800, 600], [844, 390], [900, 650],
  [1000, 750], [1024, 768], [1112, 834], [1180, 820], [1288, 643], [1440, 800]].map(([width, height]) => ({ width: width!, height: height! }));
const BOARDS = ['run-board', 'daily-board', 'beat-board', 'sunday-open'];
for (const size of SIZES) {
  test(`at ${at(size)}, every board fills the height and its labels fit without crowding`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    for (const screen of BOARDS) {
      await openPage(page, `/?screen=${screen}`);
      await expectScreen(page, screen);
      const board = page.locator('.board, .hunt-board');
      await expect.poll(() => board.evaluate((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.top * 2) / 2 + 0, Math.round((innerHeight - r.bottom) * 2) / 2 + 0]; }), screen).toEqual([0, FOOTER]); // + 0: no -0
      expect(await scrolls(page), `${screen}: nothing scrolls`).toBe(0);
      const check = async () => {
        for (const l of await labels(page)) {
          expect(l.lines, `${screen}, ${l.name}: at most two lines`).toBeLessThanOrEqual(2);
          expect(l.room, `${screen}, ${l.name}: room above and below its words`).toBeGreaterThanOrEqual(6);
          expect(l.side, `${screen}, ${l.name}: room at its sides`).toBeGreaterThanOrEqual(5.5); // 6, but letters are a little wider on Linux
          expect(l.bottom, `${screen}, ${l.name}: above the footer`).toBeLessThanOrEqual(size.height - FOOTER + 0.5);
        }
      };
      await check();
      const stacked = await page.locator('.frame').evaluate((f) => f.classList.contains('is-stacked'));
      if (stacked || size.width >= 800) for (const l of await labels(page)) expect(l.lines, `${screen}, ${l.name}: one line on a tablet`).toBe(1);
      if (screen === 'run-board') { // a tap on Resign moves nothing
        const before = (await labels(page)).map((l) => l.box);
        await resign(page).tap();
        await expect(resign(page)).toHaveAccessibleName('Tap again to resign');
        expect((await labels(page)).map((l) => l.box), 'the same buttons in the same places').toEqual(before);
        await check();
      }
    }
  });
}

// Phones, and windows too low to stack the buttons without making the picture smaller, keep the row.
for (const size of [{ width: 568, height: 320 }, { width: 667, height: 375 }, { width: 700, height: 450 }]) {
  test(`at ${at(size)}, the board's buttons stay side by side`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    await openPage(page, '/?screen=run-board');
    await expectScreen(page, 'run-board');
    const tops = (await labels(page)).map((l) => l.box[1]);
    expect(new Set(tops).size).toBe(1);
  });
}

// Where they stand one above the other, they are as wide as the room and 10 px apart.
for (const size of [{ width: 800, height: 600 }, { width: 1024, height: 768 }, { width: 1112, height: 834 }]) {
  test(`at ${at(size)}, the run's buttons stand one above the other`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    await openPage(page, '/?screen=run-board');
    await expectScreen(page, 'run-board');
    await expect(page.locator('.frame')).toHaveClass(/is-stacked/);
    const [a, b] = (await labels(page)).map((l) => l.box);
    expect(a![0]).toBe(b![0]); // the same left
    expect(a![2]).toBe(b![2]); // the same width
    expect(Math.round(b![1] - a![1] - a![3])).toBe(10);
  });
}

// A window close to square (here 1000 x 900) leaves too little room beside a board as high as the window, even for
// buttons one above the other: there the board is narrower, and stands clearly apart, never a thin band.
test('at 1000 x 900, the board stands clearly apart from the top and the bottom', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1000, height: 900 });
  for (const screen of BOARDS) {
    await openPage(page, `/?screen=${screen}`);
    await expectScreen(page, screen);
    const gap = await page.locator('.board, .hunt-board').evaluate((b) => { const r = b.getBoundingClientRect(); return [r.top, innerHeight - r.bottom]; });
    for (const g of [gap[0]!, gap[1]! - FOOTER]) expect(g, screen).toBeGreaterThanOrEqual(17.5); // 18, but for rounding
    expect(await scrolls(page), screen).toBe(0);
  }
});
