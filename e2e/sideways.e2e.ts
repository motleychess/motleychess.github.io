import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, matesOnScreen, openOn, puzzleFor, readBoard, readyToFinish, solveIt, square, tapMove, watchErrors, openPage } from './helpers';
import { btn, GAMES, goodMove, linkOf, look, move, over, replied, resume, phone, turn } from './beat';
import { button, cell, decoys, hunts, openSunday, place, settle, slot, startHunt } from './hunt';

// Step 6: phones held sideways. Whole games at two sizes, turned at awkward moments.

const UPRIGHT = { width: 390, height: 844 };
const SIZES = [{ width: 844, height: 390 }, { width: 568, height: 320 }];
const at = (s: { width: number; height: number }) => `${s.width} x ${s.height}`;

/** What is wrong with the screen as it stands: off the side, below the fold, covered, or words on words or on the board. */
const faults = (page: Page, scrolls = false) => page.evaluate((scrolls) => {
  const out: string[] = [], root = document.documentElement, dialog = document.querySelector('dialog[open], [role="dialog"]');
  if (root.scrollWidth > innerWidth) out.push('scrolls to the side');
  // The footer stands below the first screen (footer.e2e.ts), so it is not part of what has to fit.
  const below = document.querySelector('.site-footer')!.getBoundingClientRect().height;
  if (!scrolls && root.scrollHeight - below > innerHeight + 0.5) out.push(`scrolls ${root.scrollHeight - below - innerHeight} px down`);
  const name = (e: Element) => e.getAttribute('aria-label') ?? e.textContent!.trim();
  const box = (e: Element) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
  type Box = ReturnType<typeof box>;
  const hit = (a: Box, b: Box, x = 2, y = 2) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > x && Math.min(a.b, b.b) - Math.max(a.t, b.t) > y;
  const things: { name: string; box: Box; e: Element }[] = [];
  for (const e of (dialog ?? document).querySelectorAll('button, a[href], input')) {
    const r = box(e);
    if (r.r - r.l < 2 || e.closest('.site-footer')) continue;
    if (r.l < -0.5 || r.r > innerWidth + 0.5) out.push(`${name(e)} is off the side`);
    if (!scrolls && (r.t < -1.5 || r.b > innerHeight + 0.5)) out.push(`${name(e)} is off the top or bottom`);
    const top = document.elementFromPoint((r.l + r.r) / 2, (r.t + r.b) / 2);
    if (top && !e.contains(top) && !top.contains(e)) out.push(`${name(e)} is covered`);
    if (!e.closest('.board')) things.push({ name: name(e), box: r, e });
  }
  const board = document.querySelector('.board');
  if (board && !dialog) things.push({ name: 'the board', box: box(board), e: board });
  const words = document.createTreeWalker(dialog ?? document.body, NodeFilter.SHOW_TEXT);
  for (let n = words.nextNode(); n; n = words.nextNode()) {
    const e = n.parentElement!, art = e.closest('svg');
    if (!n.textContent!.trim() || e.closest('button, [aria-live], .board, .site-footer') || (art && !e.closest('h1'))) continue;
    if (!art && e.getBoundingClientRect().width < 2) continue; // only for screen readers
    const range = document.createRange();
    range.selectNodeContents(n);
    // The box of a line is taller than its letters. Only the middle half is sure to hold ink.
    for (const r of art ? [e.getBoundingClientRect()] : range.getClientRects()) {
      if (r.width > 2) things.push({ name: `"${n.textContent!.trim().slice(0, 30)}"`, box: { l: r.left, r: r.right, t: r.top + r.height / 4, b: r.bottom - r.height / 4 }, e });
    }
  }
  for (const [i, a] of things.entries()) {
    if (a.box.l < -0.5 || a.box.r > innerWidth + 0.5) out.push(`${a.name} runs off the side`);
    for (const b of things.slice(i + 1)) if (!a.e.contains(b.e) && !b.e.contains(a.e) && hit(a.box, b.box)) out.push(`${a.name} on ${b.name}`);
  }
  return [...new Set(out)];
}, scrolls);

/** Fits, once the layout has settled: words are measured again just after a turn. */
const fits = (page: Page, what = '', scrolls = false) => expect.poll(() => faults(page, scrolls), { message: what, timeout: 2000 }).toEqual([]);

const SCREENS = ['daily-poster', 'daily-board', 'daily-selected', 'daily-wrong', 'daily-finish', 'daily-solved', 'help', 'sunday-poster', 'sunday-rules', 'sunday-start',
  'sunday-pick', 'sunday-wrong', 'sunday-found', 'sunday-over-par', 'beat-poster', 'beat-board', 'beat-check', 'beat-won', 'beat-dare', 'beat-lost', 'beat-draw',
  'dare-open', 'dare-won', 'dare-even', 'dare-lost', 'dare-broken', 'run-start', 'run-round', 'run-pick', 'run-board', 'run-end'];

for (const size of [...SIZES, { width: 667, height: 340 }, { width: 932, height: 430 }, { width: 1280, height: 600 }, { width: 959, height: 639 }, { width: 1288, height: 643 }, { width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1440, height: 800 }, { width: 1280, height: 909 }, { width: 1920, height: 900 }, { width: 2560, height: 900 }, { width: 360, height: 640 }]) {
  test(`every screen fits at ${at(size)}: nothing overlaps, no board is cut off`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    for (const s of SCREENS) {
      await openPage(page, `/?screen=${s}`);
      await expectScreen(page, s);
      await expect(headline(page)).toBeVisible();
      // Help may scroll in a low window, and the rules in the narrowest: their headline and button stay in the posters' column.
      await fits(page, s, s === 'help' || (s === 'sunday-rules' && (size.width === 360 || size.width === 568)));
    }
  });
}

for (const size of SIZES) {
  test(`a Daily at ${at(size)}, turned with a piece picked up, during the slide and while they think`, async ({ page }) => {
    const errors = watchErrors(page), p = puzzleFor(2027, 1, 4);
    const flip = async (to: typeof size) => { await page.setViewportSize(to); };
    await flip(size);
    await openOn(page, '2027-01-04T12:00:00');
    await solveIt(page).tap();
    await expectScreen(page, 'daily-board');
    await fits(page);
    await square(page, p.from).tap();
    const picked = await headline(page).textContent();
    for (const s of [UPRIGHT, size]) {
      await flip(s);
      await expectScreen(page, 'daily-selected');
      expect(await headline(page).textContent()).toBe(picked);
      await fits(page);
    }
    await square(page, p.to).tap(); // the slide takes 160 ms, the wait 500 ms
    await flip(UPRIGHT);
    await page.waitForTimeout(200);
    await flip(size);
    await readyToFinish(page);
    await fits(page);
    const [from, to] = (await matesOnScreen(page))[0]!;
    await tapMove(page, from, to);
    await flip(UPRIGHT);
    await expectScreen(page, 'daily-solved');
    await flip(size);
    await expect(headline(page)).toHaveAccessibleName('First try');
    await fits(page);
    expect(errors).toEqual([]);
  });

  test(`a Sunday hunt at ${at(size)}, turned with a piece in the hand and after a wrong check`, async ({ page }) => {
    const errors = watchErrors(page), week = 4, h = hunts[week]!, d = decoys(h);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    await openSunday(page, week);
    await fits(page);
    await startHunt(page);
    await cell(page, d[0]!).tap();
    await fits(page);
    await slot(page, h.pieces[0]!).tap();
    await page.setViewportSize(UPRIGHT);
    await expectScreen(page, 'sunday-pick');
    await page.setViewportSize(size);
    await expectScreen(page, 'sunday-pick');
    await cell(page, d[1]!).tap();
    for (let i = 1; i < h.pieces.length; i++) await place(page, h.pieces[i]!, d[i + 1]!);
    await button(page, 'Check').tap();
    await expectScreen(page, 'sunday-wrong');
    for (const s of [UPRIGHT, size]) {
      await page.setViewportSize(s);
      await expectScreen(page, 'sunday-wrong');
      await fits(page);
    }
    await settle(page);
    // Each piece picked up and put on its own square.
    for (const [i, home] of h.at.entries()) {
      await cell(page, d[i + 1]!).tap();
      await cell(page, home).tap();
    }
    await button(page, 'Check').tap();
    await expect(headline(page)).toHaveAccessibleName('Found in two');
    await fits(page);
    expect(errors).toEqual([]);
  });

  test(`a Beat game to its end at ${at(size)}, turned while they think, then a dare with a name typed`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.setViewportSize(size);
    await resume(page, { ...GAMES.promote, line: GAMES.promote.line.slice(0, 2), moves: 1 });
    await fits(page);
    const seen = new Map<string, number>();
    for (let n = 0; n < 90; n++) {
      const before = await readBoard(page);
      seen.set(before, (seen.get(before) ?? 0) + 1);
      const m = goodMove(before, seen);
      if (n === 1) {
        await move(page, m);
        await page.setViewportSize(UPRIGHT);
        await page.waitForTimeout(100);
        await page.setViewportSize(size);
        await expect.poll(async () => (await over(page)) || (await readBoard(page)) !== before).toBe(true);
        if (await over(page)) break;
        await replied(page);
      } else if (!await turn(page, m)) break;
      if (n < 4) await fits(page);
    }
    await expectScreen(page, 'beat-won');
    await expect(headline(page)).toHaveAccessibleName('Won in 18');
    await fits(page);
    await btn(page, 'Dare a friend').tap();
    const name = page.getByRole('textbox');
    await name.fill('Bartholomew');
    for (const s of [UPRIGHT, size]) {
      await page.setViewportSize(s);
      await expect(name).toHaveValue('Bartholomew');
      await expect(name).toBeFocused();
      await fits(page);
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(headline(page)).toHaveAccessibleName('Won in 18');
    expect(errors).toEqual([]);
  });

  test(`a dare at ${at(size)} gives the same colours and replies as upright`, async ({ browser }) => {
    const fix = GAMES.lose;
    const play = async (s: typeof size) => {
      const page = await phone(browser);
      await page.setViewportSize(s);
      await openPage(page, linkOf(fix, 24, 'Sam'));
      await expect(headline(page)).toHaveAccessibleName('Beat 24');
      await fits(page);
      const colours = [await look(page)];
      await btn(page, 'Take the dare').tap();
      colours.push(await look(page));
      const boards = [await readBoard(page)];
      for (const i of [0, 2]) boards.push((await turn(page, [Math.floor(fix.line[i]! / 64), fix.line[i]! % 64]))!);
      await fits(page);
      await move(page, fix.last);
      await expectScreen(page, 'beat-lost');
      await fits(page);
      await page.context().close();
      return { colours, boards };
    };
    expect(await play(size)).toEqual(await play(UPRIGHT));
  });
}

// Was a bug: below about 244 px high the second line under the headline was behind the buttons or the tray.
test('the words of a board stay readable at 568 x 232', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 568, height: 232 });
  for (const s of ['daily-board', 'beat-board', 'sunday-wrong']) {
    await openPage(page, `/?screen=${s}`);
    await expectScreen(page, s);
    await expect(headline(page)).toBeVisible();
    await fits(page, s);
  }
});

// Was a bug: with a keyboard on screen the field stood below the part still in view.
test('the name field stays in view when a keyboard takes the room, and typing does not move it', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await resume(page, GAMES.win);
  await move(page, GAMES.win.last);
  await expectScreen(page, 'beat-won');
  await btn(page, 'Dare a friend').tap();
  const field = page.getByRole('textbox');
  await field.tap();
  await page.setViewportSize({ width: 568, height: 130 });
  await expect(field).toBeInViewport({ ratio: 1 });
  const before = await field.boundingBox();
  await page.keyboard.type('Samantha');
  expect(await field.boundingBox()).toEqual(before);
  await page.setViewportSize({ width: 568, height: 320 });
  await fits(page);
  await expect(field).toHaveValue('Samantha');
});

test('a low window on a computer: a game by mouse, resized across the limit of the layout with a piece picked up', async ({ page }) => {
  const LOW = { width: 1280, height: 600 }, HIGH = { width: 1280, height: 960 }, next = GAMES.lose.line[2]!;
  await page.setViewportSize(LOW);
  await resume(page, { ...GAMES.lose, line: GAMES.lose.line.slice(0, 2), moves: 1 });
  await fits(page);
  await square(page, Math.floor(next / 64)).click();
  const picked = await headline(page).textContent();
  for (const s of [HIGH, LOW]) {
    await page.setViewportSize(s);
    expect(await headline(page).textContent()).toBe(picked);
  }
  await square(page, next % 64).click();
  await page.setViewportSize(HIGH);
  await replied(page);
  await page.setViewportSize(LOW);
  await fits(page);
  await expect(page.locator('.play-note')).toContainText('Move 3');
});

/** Held sideways: where the art and the column of words are, and whether the kit drew the art mirrored. */
const sides = (page: Page) => page.evaluate(() => {
  const words = document.querySelector('h1')!.getBoundingClientRect(), svg = document.querySelector('h1 svg')!;
  const tiles = [...svg.querySelectorAll('.grid-tile')], art = document.querySelector('.offers') ?? svg.querySelector('.solved-pieces, :scope > g:not(.headline)')!;
  const a = tiles.length ? { left: Math.min(...tiles.map((t) => t.getBoundingClientRect().left)), right: Math.max(...tiles.map((t) => t.getBoundingClientRect().right)) } : art.getBoundingClientRect();
  const buttons = [...document.querySelectorAll('.frame > .actions .btn')].map((b) => Math.round(b.getBoundingClientRect().left));
  return { artLeft: a.left, artRight: a.right, ink: words.left + 18, buttons, flipped: !!svg.querySelector('path[transform*="scale(-1 1)"]') };
});

for (const size of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 1000, height: 600 }]) {
  test(`held sideways at ${at(size)}, the art is at the left and the words and buttons at the right, flipped or not`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    const seen = new Set<boolean>();
    const check = async (what: string) => {
      // The art is fitted just after the screen opens: wait for that, then check it.
      await expect.poll(async () => { const s = await sides(page); return s.artLeft < s.ink / 3 && s.artRight <= s.ink - 8; }, { message: what, timeout: 2000 }).toBe(true);
      const s = await sides(page);
      expect(s.artLeft, `${what}: the art is at the left`).toBeLessThan(s.ink / 3);
      expect(s.artRight, `${what}: the art ends before the words`).toBeLessThanOrEqual(s.ink - 8);
      seen.add(s.flipped);
      return s;
    };
    for (const s of ['daily-poster', 'run-start', 'run-round', 'sunday-poster', 'dare-open', 'run-pick', 'daily-solved', 'sunday-found', 'beat-won', 'dare-won', 'dare-lost', 'run-end']) {
      await openPage(page, `/?screen=${s}`);
      await expectScreen(page, s);
      await check(s);
    }
    expect([...seen].sort(), 'both a flipped and an unflipped deal were seen').toEqual([false, true]);

  });
}

/** Every button on the screen, by name, and where it is. innerText: since step 11 Reroll also holds a hidden "Tap again". */
const buttonBoxes = (page: Page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.frame button')].map((b) => {
  const r = b.getBoundingClientRect();
  return [b.getAttribute('aria-label') ?? (b as HTMLElement).innerText.trim().replace(/[\d.]+×/, 'N×'), [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 100) / 100)];
})));

for (const size of [UPRIGHT, { width: 844, height: 390 }]) {
  test(`at ${at(size)}, no button moves on a reroll, whatever the deal`, async ({ page }) => {
    await page.addInitScript(() => { let s = 12345; Math.random = () => (s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32; }); // the same deals every time
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    await openPage(page, '/?screen=beat-poster');
    await expectScreen(page, 'beat-poster');
    const first = await buttonBoxes(page), looks = new Set<string>();
    expect(Object.keys(first)).toEqual(expect.arrayContaining(['Reroll', 'Play for N×']));
    for (let i = 1; i <= 24; i++) {
      await page.waitForTimeout(450); // a second tap sooner than this counts as part of the first (ui/taps.ts)
      await page.evaluate(() => document.querySelector('.frame')!.setAttribute('data-old', ''));
      await page.getByRole('button', { name: 'Reroll' }).click();
      await expect(page.locator('.frame:not([data-old])')).toHaveCount(1); // the new deal, which may share its headline
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      looks.add(await page.evaluate(() => [document.querySelector('.frame')!.classList.contains('tiled'), !!document.querySelector('h1 svg path[transform*="scale(-1 1)"]'), document.querySelector('.poster-art')!.classList.contains('low')].join()));
      expect(await buttonBoxes(page), `reroll ${i}`).toEqual(first);
    }
    expect(looks.size, 'tiles and stripes, flipped or not, high and low were all seen').toBeGreaterThanOrEqual(4);
  });
}

test('held sideways, a sheet over a result covers the words at the right and meets the art at the left', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 844, height: 390 });
  for (const [s, name] of [['daily-solved', 'Share'], ['beat-won', 'Dare a friend'], ['dare-won', 'Send it back']] as const) {
    await openPage(page, `/?screen=${s}`);
    await expectScreen(page, s);
    const { artRight, ink } = await sides(page);
    await page.getByRole('button', { name, exact: true }).click();
    const sheet = await page.locator('dialog[open]').boundingBox();
    expect(sheet!.x, `${s}: the art stays in view`).toBeGreaterThanOrEqual(artRight - 1.5); // a poster's art reaches 1 px under it
    expect(sheet!.x, `${s}: the sheet covers the words`).toBeLessThan(ink);
    expect(sheet!.x + sheet!.width, `${s}: to the right side`).toBeGreaterThanOrEqual(844 - 0.5);
  }
});

// BUG (must fix): the layer that closes the gaps between squares (.sq::before) is drawn over the focus ring,
// so nothing on the board shows where the keyboard is.
for (const s of ['daily-board', 'daily-selected', 'beat-check', 'sunday-pick', 'sunday-wrong']) {
  test(`the focus ring of a square can be seen whole on ${s}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openPage(page, `/?screen=${s}`);
    await expectScreen(page, s);
    const on = () => page.evaluate(() => document.activeElement!.matches('.sq'));
    for (let i = 0; i < 12 && !(await on()); i++) await page.keyboard.press('Tab');
    expect(await on(), 'focus is on the board').toBe(true);
    for (const key of ['ArrowDown', 'ArrowRight', 'ArrowDown']) {
      await page.keyboard.press(key);
      const png = (await page.screenshot()).toString('base64');
      // Looks for the colour of the ring at eight places on each side of the square, as drawn.
      const seen = await page.evaluate(async (data) => {
        const e = document.activeElement!, r = e.getBoundingClientRect(), css = getComputedStyle(e);
        const want = css.outlineColor.match(/[\d.]+/g)!.map(Number), off = -parseFloat(css.outlineOffset) - parseFloat(css.outlineWidth) / 2;
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }), pen = canvas.getContext('2d')!;
        pen.drawImage(image, 0, 0);
        const is = (x: number, y: number) => [...pen.getImageData(Math.floor(x), Math.floor(y), 1, 1).data].slice(0, 3).every((v, i) => Math.abs(v - want[i]!) < 25);
        let n = 0;
        for (let q = 0.15; q < 0.9; q += 0.1) for (const [x, y] of [[r.left + r.width * q, r.top + off], [r.left + r.width * q, r.bottom - off], [r.left + off, r.top + r.height * q], [r.right - off, r.top + r.height * q]] as const) if (is(x, y)) n++;
        return n;
      }, png);
      expect(seen, `ring on ${await page.evaluate(() => document.activeElement!.getAttribute('aria-label'))}`).toBeGreaterThanOrEqual(30);
    }
  });
}

// Step 9b: Help, the Sunday rules and the wall have their top row, headline and buttons in the posters' column.
for (const size of [{ width: 844, height: 390 }, { width: 1288, height: 643 }]) {
  test(`at ${at(size)}, the top row stands in one place on a poster, Help, the Sunday rules and the wall`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(size);
    const row = async (s: string) => {
      await openPage(page, `/?screen=${s}`);
      await expectScreen(page, s);
      return page.evaluate(() => {
        const f = document.querySelector('.frame')!, r = f.querySelector(':scope > .mode-row, :scope > .date-row')!.getBoundingClientRect();
        const icons = [...f.querySelectorAll(':scope > .mode-row :is(a, button)')].map((b) => Math.round(b.getBoundingClientRect().left * 10) / 10);
        const btns = [...f.querySelectorAll(':scope > .actions .btn')].map((b) => b.getBoundingClientRect());
        const text = f.querySelector('.help-text, .rules-text, .wall-days')?.getBoundingClientRect();
        return { left: Math.round(r.left * 10) / 10, right: Math.round(r.right * 10) / 10, icons, from: Math.round(Math.min(...btns.map((b) => b.left))), to: Math.round(Math.max(...btns.map((b) => b.right))), text: text && { l: text.left, r: text.right } };
      });
    };
    const poster = await row('beat-poster');
    expect(poster.icons).toHaveLength(6);
    for (const s of ['help', 'wall', 'sunday-rules']) {
      const r = await row(s);
      expect([r.left, r.right], s).toEqual([poster.left, poster.right]);
      if (s !== 'sunday-rules') expect(r.icons, s).toEqual(poster.icons); // the rules have a date row
      expect(r.from, s).toBe(poster.from); // the buttons start where the poster's do
      expect(r.text!.r, s).toBeLessThanOrEqual(poster.left + 0.5); // the text or the tiles at the left
    }
    expect(errors).toEqual([]);
  });
}

test('held sideways in a window wider than the art and the words need, the layout keeps to the middle, with bars', async ({ page }) => {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1920, height: 900 });
  const W = Math.round(900 * 390 / 360 + 544); // 1519: the room for the art, and the widest column of words
  for (const [s, bar] of [['beat-poster', 'them'], ['wall', 'white'], ['help', 'them'], ['beat-board', 'them'], ['daily-solved', 'them'], ['sunday-rules', 'white']] as const) {
    await openPage(page, `/?screen=${s}`);
    await expectScreen(page, s);
    const r = await page.evaluate(() => {
      const app = document.querySelector('#app')!.getBoundingClientRect(), f = document.querySelector('.frame')!.getBoundingClientRect();
      const css = getComputedStyle(document.documentElement);
      // What shows at the far left and right of the window, and every button's place.
      const at = (x: number) => { const e = document.elementFromPoint(x, 450); return !!e && document.querySelector('#app')!.contains(e); };
      const btns = [...document.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).filter((b) => b.width > 0);
      return { app: [app.left, app.width], frame: [f.left, f.width], outside: css.backgroundColor, them: css.getPropertyValue('--them').trim(), edges: [at(5), at(1915)],
        within: btns.every((b) => b.left >= app.left - 0.5 && b.right <= app.right + 0.5), scroll: document.documentElement.scrollWidth - innerWidth };
    });
    expect(Math.abs(r.app[1]! - W), s).toBeLessThan(1);
    expect(Math.abs(r.app[0]! - (1920 - W) / 2), s).toBeLessThan(1);
    expect(r.frame, s).toEqual(r.app);
    expect(r.edges, `${s}: the window's sides are bars`).toEqual([false, false]);
    const hex = (c: string) => '#' + c.match(/\d+/g)!.slice(0, 3).map((v) => (+v).toString(16).padStart(2, '0')).join('');
    expect(hex(r.outside), s).toBe(bar === 'white' ? '#ffffff' : r.them.toLowerCase());
    expect(r.within, `${s}: every button is inside`).toBe(true);
    expect(r.scroll, s).toBe(0);
  }
  // Bars come only where each is at least 60 px wide: just under that, the layout has the whole window, as at 1288 x 643.
  const app = () => page.evaluate(() => { const r = document.querySelector('#app')!.getBoundingClientRect(); return [r.left, r.width, innerWidth]; });
  for (const [width, height, bar] of [[W + 120, 900, 60], [W + 119, 900, 0], [1288, 643, 0], [1440, 800, 0]] as const) {
    await page.setViewportSize({ width, height });
    await openPage(page, '/?screen=beat-poster');
    await expectScreen(page, 'beat-poster');
    const [left, wide] = await app();
    expect(Math.abs(left! - bar), `${width} x ${height}`).toBeLessThan(1);
    expect(Math.abs(wide! - (width - 2 * bar)), `${width} x ${height}`).toBeLessThan(1);
  }
  expect(errors).toEqual([]);
});
