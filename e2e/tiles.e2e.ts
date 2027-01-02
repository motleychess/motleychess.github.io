import { test, expect, type Page } from '@playwright/test';
import { LOOKS } from '../kit/src/poster.js';
import { fitting, seen } from './art';
import { btn, copyDare, DATE, GAMES, linkOf, look, move, phone, replied, savedGame, turn } from './beat';
import { dayNumber, expectedFor, expectScreen, FOOTER, headline, readBoard, watchErrors, openPage, reloadPage, lookAgain, slideTo } from './helpers';
import { at, openBefore, pause, ROUNDS } from './run';

// Step 8, tile posters, and step 10, the four more looks: Parade, Sixteen, Bands and Board. "Done when": every look,
// piece and count shows the number in its headline. Every look but stripes is laid out as tiles are.

const art = (page: Page) => page.locator('svg.poster-art').first();
const SIDE = { width: 844, height: 390 }, UPRIGHT = { width: 390, height: 844 };
const calm = async (page: Page, iso = DATE) => { await page.emulateMedia({ reducedMotion: 'reduce' }); await page.clock.setFixedTime(new Date(iso)); };
const WIN = GAMES.win, FIRST = [WIN.line[0]! >> 6, WIN.line[0]! % 64];
type Look = (typeof LOOKS)[number];
/** The dare in another look. Its featured piece is a queen, so stripes stay stripes. */
const lookTo = (art: Look, moves = 24, flip = false) => linkOf({ ...WIN, look: { ...WIN.look, art, flip } }, moves, 'Sam');
/** The look the poster says it is drawn in. */
const lookOf = (page: Page) => art(page).getAttribute('data-look');
/** Every look but stripes fills the box of tiles. */
const boxed = (look: string | null) => !!look && look !== 'stripes';

/** The picture shows what the headline says, and each piece can be told from its tile or square. */
async function right(page: Page, what: string, want?: Look) {
  const s = await seen(art(page)), drawn = await lookOf(page);
  // A dare ("Beat 24") or The Run ("Round one", "Two left"): only the army says how many.
  if (/^Beat \d|^Round |left$/.test(s.label)) expect(new Set(s.pieces).size, what).toBe(1);
  else expect(fitting(s.pieces), what).toBe(s.label);
  expect([s.faint, s.uneven], `${what}: faint pieces, uneven tiles`).toEqual([0, 0]);
  const rook = s.pieces[0] === 'r';
  expect(LOOKS, what).toContain(drawn);
  if (want) expect(drawn, `${what}: look`).toBe(rook && want === 'stripes' ? 'tiles' : want);
  if (rook) expect(drawn, `${what}: rooks are never striped`).not.toBe('stripes');
  expect(s.tiled, `${what}: on tiles or squares`).toBe(drawn === 'tiles' || drawn === 'board');
  if (s.tiled) expect(s.least, `${what}: every piece is whole, but for the soft pixels at its edge`).toBeGreaterThan(0.85);
  // The label of the player's army, "You: 38 points. king, 2 queens, 7 pawns".
  const name = fitting(s.pieces).split(' ')[1]!.replace(/s$/, ''), armies = page.locator('.army'), army = (await armies.count()) ? await armies.first().getAttribute('aria-label') : null;
  if (army) expect(+(new RegExp(`(\\d+) ${name}`).exec(army)?.[1] ?? 1), `${what}: ${army}`).toBe(s.pieces.length);
  return { ...s, drawn };
}

for (let quarter = 0; quarter < 4; quarter++) {
  test(`done when: every Daily and every deal of the day shows the number in its headline, quarter ${quarter + 1} of 2027`, async ({ page }) => {
    test.setTimeout(120_000);
    await calm(page);
    await openPage(page, '/');
    const looks = new Set<string>();
    for (let day = dayNumber(2027, quarter * 3 + 1, 1); day < dayNumber(2027, quarter * 3 + 4, 1); day++) {
      const d = new Date(day * 86_400_000), iso = d.toISOString().slice(0, 10);
      await page.clock.setFixedTime(new Date(`${iso}T12:00:00`));
      await lookAgain(page); // the day changes in the open page
      const want = expectedFor(2027, d.getUTCMonth() + 1, d.getUTCDate());
      await expect(headline(page)).toHaveAccessibleName(want.headline);
      if (!want.sunday) looks.add((await right(page, `${iso} Daily`)).drawn!);
      await btn(page, 'Beat').dispatchEvent('click'); // a press by a person on the same spot within 400 ms does not count
      await expectScreen(page, 'beat-poster');
      looks.add((await right(page, `${iso} Beat`)).drawn!);
      await page.goBack();
      await expectScreen(page, /-poster$/);
    }
    expect([...looks].sort(), 'every look comes up in three months').toEqual([...LOOKS].sort());
  });
}

test('rerolled deals show the number in their headline, in every look', async ({ page }) => {
  test.setTimeout(60_000);
  await calm(page);
  // The same deals every time: by chance, 40 rerolls can now and then bring as many tiled ones as striped ones.
  await page.addInitScript(() => { let s = 12345; Math.random = () => (s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32; });
  await openPage(page, '/');
  await btn(page, 'Beat').click();
  const kinds = new Map<string, number>();
  for (let n = 0; n < 40; n++) {
    await page.waitForTimeout(410); // a second press within 400 ms does not count
    await btn(page, 'Reroll').click();
    const s = await right(page, `reroll ${n + 1}`);
    kinds.set(s.drawn!, (kinds.get(s.drawn!) ?? 0) + 1);
  }
  expect([...kinds.keys()].sort(), JSON.stringify([...kinds])).toEqual([...LOOKS].sort());
});

test('a day has the same look on its poster, on the wall and held sideways', async ({ page }) => {
  test.setTimeout(60_000);
  await calm(page, '2027-01-31T12:00:00');
  // Every day of January solved, so the wall shows each in its own colours (a day not solved yet is dark).
  const daily = Object.fromEntries(Array.from({ length: 31 }, (_, i) => [dayNumber(2027, 1, i + 1), { tries: 1, solved: true }]));
  await page.addInitScript((v) => { if (!sessionStorage.getItem('set')) { sessionStorage.setItem('set', '1'); localStorage.setItem('motley', v); } }, JSON.stringify({ v: 1, daily, streak: { current: 0, best: 0, lastDay: null } }));
  await openPage(page, '/');
  await btn(page, 'Poster wall').click();
  await expectScreen(page, 'wall');
  const wall = new Map<number, string>();
  for (const tile of await page.locator('button.tile').all()) {
    const day = +(await tile.getAttribute('data-day'))!;
    if ((day + 4) % 7) wall.set(day, (await seen(tile.locator('svg'))).look); // not the Sundays
  }
  expect(wall.size).toBe(26);
  for (const [day, onWall] of wall) {
    const iso = new Date(day * 86_400_000).toISOString().slice(0, 10);
    await page.clock.setFixedTime(new Date(`${iso}T12:00:00`));
    await page.setViewportSize(UPRIGHT);
    await openPage(page, '/');
    const s = await right(page, iso);
    expect(onWall, `${iso}, wall`).toBe(s.look);
    await page.setViewportSize(SIDE);
    await expect(art(page)).toHaveAttribute('viewBox', `0 0 844 ${SIDE.height - FOOTER}`);
    expect((await right(page, `${iso}, sideways`)).look, `${iso}, sideways`).toBe(s.look);
  }
});

for (const art of LOOKS.filter((l) => l !== 'stripes')) {
  test(`a dare in ${art} is the same on two phones, and sending it back keeps the look`, async ({ browser }) => {
    const open = async (link: string) => {
      const page = await phone(browser), errors = watchErrors(page);
      await openPage(page, link);
      await expectScreen(page, 'dare-open');
      return { page, errors, art: await right(page, link, art), colours: await look(page), drawing: await page.locator('svg.poster-art > g:not(.headline)').first().innerHTML() };
    };
    const play = async (link: string) => {
      const p = await open(link), boards: string[] = [];
      await btn(p.page, 'Take the dare').tap();
      boards.push(await readBoard(p.page), (await turn(p.page, FIRST))!);
      return { ...p, boards };
    };
    const [a, b] = [await play(lookTo(art, 5)), await play(lookTo(art, 5))];
    expect([b.art, b.colours, b.boards, b.drawing]).toEqual([a.art, a.colours, a.boards, a.drawing]);
    expect((await open(lookTo(art, 5, true))).drawing, 'the other way round').not.toBe(a.drawing);
    await move(a.page, WIN.last);
    await expectScreen(a.page, 'dare-won');
    await btn(a.page, 'Send it back').tap();
    const link = await copyDare(a.page);
    expect(link).toContain(`.2.01${LOOKS.indexOf(art)}00.`);
    expect((await open(link)).drawing).toBe(a.drawing);
    expect([...a.errors, ...b.errors]).toEqual([]);
    for (const c of browser.contexts()) await c.close();
  });
}

test('each look digit of a link opens its look, and a damaged look gives Broken link', async ({ page }) => {
  const errors = watchErrors(page);
  await calm(page);
  for (const art of LOOKS) {
    await page.goto('about:blank');
    await openPage(page, lookTo(art));
    await expectScreen(page, 'dare-open');
    await right(page, `look digit ${LOOKS.indexOf(art)}`, art);
  }
  const link = lookTo('tiles'), at = (look: string) => link.replace('.01100.', `.${look}.`);
  expect(link).toContain('.01100.');
  for (const bad of ['01600', '01900', '01-100', '01x00', '0100', '01%3100', '01²00', '01120', '011000', '011', '25100', '99100', '1100']) {
    await page.goto('about:blank');
    await openPage(page, at(bad));
    await expectScreen(page, 'dare-broken');
  }
  expect(errors).toEqual([]);
});

test('a game saved before tiles came carries on, with stripes', async ({ page }) => {
  const errors = watchErrors(page);
  await calm(page, '2027-01-09T12:00:00'); // a day with tiles
  expect(savedGame(WIN)).not.toContain('tiles');
  expect(savedGame(WIN)).not.toContain('"art"');
  await page.addInitScript((v) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', v); }, savedGame(WIN));
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  const before = await right(page, 'saved', 'stripes');
  await btn(page, 'Carry on').tap();
  await expectScreen(page, 'beat-board');
  await reloadPage(page);
  await btn(page, 'Beat').tap();
  expect(await right(page, 'after a reload', 'stripes')).toEqual(before);
  await btn(page, 'Carry on').tap();
  await move(page, WIN.last);
  await expectScreen(page, 'beat-won');
  await page.waitForTimeout(450);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { (window as unknown as { copied: string }).copied = t; } } });
  });
  await btn(page, 'Dare a friend').tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await copyDare(page)).toContain('.2.01000.');
  expect(errors).toEqual([]);
});

test('a deal keeps its look through a reload in the middle of the game and the next day', async ({ page }) => {
  const errors = watchErrors(page);
  await calm(page, '2027-01-02T12:00:00');
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  const before = await right(page, 'the deal'), label = before.label;
  expect(boxed(before.drawn), before.drawn!).toBe(true);
  await btn(page, /^Play for/).tap();
  await expectScreen(page, 'beat-board');
  // The first piece of theirs that has a move: any pawn or knight.
  const own = page.locator('.sq[aria-label*="your"]:not([aria-disabled="true"])');
  for (let i = 0; i < await own.count(); i++) {
    await own.nth(i).tap();
    const to = page.locator('.sq[aria-label*="can move here"], .sq[aria-label*="can take"]').first();
    if (await to.count()) { await to.tap(); break; }
    await page.waitForTimeout(410);
  }
  await replied(page);
  for (const day of ['2027-01-02T12:00:00', '2027-01-03T12:00:00', '2027-01-04T12:00:00']) {
    await page.clock.setFixedTime(new Date(day));
    await reloadPage(page);
    await btn(page, 'Beat').tap();
    await expect(btn(page, 'Carry on')).toBeVisible();
    expect((await right(page, day, before.drawn as Look)).look).toBe(before.look);
    await expect(headline(page)).toHaveAccessibleName(label);
  }
  expect(errors).toEqual([]);
});

test('The Run keeps the look it was saved with, and one saved before step 10 has stripes (tiles for rooks)', async ({ page }) => {
  for (const [i, art] of [undefined, 'board', 'sixteen'].entries()) {
    const fix = { ...ROUNDS.win, look: { ...ROUNDS.win.look, ...(art && { art }) } };
    if (i) await page.evaluate(() => localStorage.clear());
    await openBefore(page, fix);
    await page.goBack();
    await at(page, /run-(start|round)/);
    await pause(page);
    const s = await right(page, `run ${art}`), rook = s.pieces[0] === 'r';
    expect(s.drawn).toBe(art ?? (rook ? 'tiles' : 'stripes'));
  }
});

test('new runs come in every look, and each shows its count', async ({ page }) => {
  await calm(page, '2027-01-05T12:00:00');
  await page.addInitScript(() => { let s = Number(sessionStorage.getItem('seed') ?? 99); Math.random = () => { s = (s * 1103515245 + 12345) >>> 0; sessionStorage.setItem('seed', String(s)); return s / 2 ** 32; }; });
  const kinds = new Set<string>();
  for (let n = 0; n < 18; n++) {
    await openPage(page, '/');
    await page.evaluate(() => localStorage.clear());
    await reloadPage(page);
    await btn(page, 'Run').tap();
    await at(page, 'run-start');
    kinds.add((await right(page, `run ${n}`)).drawn!);
  }
  expect([...kinds].sort()).toEqual([...LOOKS].sort());
});

test('a poster sounds the same in every look, and works with the keyboard only', async ({ page }) => {
  await calm(page);
  const heard: string[] = [];
  for (const art of LOOKS) {
    await page.goto('about:blank');
    await openPage(page, lookTo(art));
    await expectScreen(page, 'dare-open');
    heard.push(await page.locator('body').ariaSnapshot());
  }
  expect(new Set(heard).size).toBe(1);
  for (let i = 0; i < 12 && !(await btn(page, 'Take the dare').evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expectScreen(page, 'beat-board');
});

// Days of January 2027 in each look but stripes, by the step 10 day rule.
const BOXED: [string, Look][] = [['02', 'parade'], ['05', 'sixteen'], ['07', 'bands'], ['08', 'board'], ['09', 'tiles'], ['21', 'bands'], ['26', 'sixteen'], ['30', 'board']];
for (const size of [{ width: 320, height: 568 }, { width: 195, height: 422 }, { width: 568, height: 320 }]) {
  test(`posters in every look are whole at ${size.width} x ${size.height}`, async ({ page }) => {
    await calm(page);
    await page.setViewportSize(size);
    for (const [day, want] of BOXED) {
      await page.clock.setFixedTime(new Date(`2027-01-${day}T12:00:00`));
      await openPage(page, '/');
      const s = await right(page, `${day} January`, want);
      expect(s.pieces.length).toBeGreaterThan(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}

for (const [iso, what, want] of [['2027-01-05T12:00:00', 'seven pawns in Sixteen', 'sixteen'], ['2027-01-04T12:00:00', 'queens in stripes', 'stripes'],
  ['2027-01-09T12:00:00', 'six knights on tiles', 'tiles'], ['2027-01-21T12:00:00', 'five knights in Bands', 'bands'], ['2027-01-08T12:00:00', 'three bishops on a Board', 'board'],
  ['2027-01-02T12:00:00', 'five bishops in a Parade', 'parade']] as const) {
  test(`turning the phone while the pieces slide in leaves one whole poster: ${what}`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.clock.setFixedTime(new Date(iso));
    await openPage(page, '/');
    await page.waitForTimeout(700);
    const still = await right(page, 'at rest', want);
    for (const wait of [0, 120, 250]) {
      await slideTo(page, iso);
      await expect.poll(() => page.evaluate(() => document.getAnimations().length), { intervals: [5] }).toBeGreaterThan(0);
      await page.waitForTimeout(wait);
      for (const size of [SIDE, UPRIGHT, SIDE, UPRIGHT]) { await page.setViewportSize(size); await page.waitForTimeout(40); }
      await page.waitForTimeout(700);
      await expect(page.locator('h1')).toHaveCount(1);
      expect(await right(page, `turned after ${wait} ms`)).toEqual(still);
    }
    expect(errors).toEqual([]);
  });
}

/** The top of the tiles, in px from the top of the window. Tiles, and only they, reach 1 unit under others from a corner. */
const tilesTop = (page: Page) => art(page).evaluate((el) => Math.min(...[...el.querySelectorAll('path[data-bare]')]
  .filter((p) => /l-?1 1/.test(p.getAttribute('data-bare')!)).map((p) => p.getBoundingClientRect().top)));

test('a high headline keeps 14 from the tiles, bands or squares, also below its longest letters', async ({ page }) => {
  await calm(page);
  for (const [day, want] of [['09', 'tiles'], ['21', 'bands'], ['30', 'board']] as const) {
    await page.clock.setFixedTime(new Date(`2027-01-${day}T12:00:00`));
    await openPage(page, '/');
    expect(await lookOf(page)).toBe(want);
    await expect(art(page), 'a high headline').not.toHaveClass(/low/);
    await page.evaluate(() => document.fonts.ready);
    const ink = await page.locator('.headline text').evaluateAll((all) => Math.max(...all.map((t) => {
      const pen = document.createElement('canvas').getContext('2d')!, m = (t as SVGTextElement).getScreenCTM()!;
      pen.font = `400 ${t.getAttribute('font-size') ?? t.parentElement!.getAttribute('font-size')}px Anton`;
      return m.f + (Number(t.getAttribute('y')) + pen.measureText(t.textContent!).actualBoundingBoxDescent) * m.d;
    })));
    expect(await tilesTop(page) - ink, `${day} January`).toBeGreaterThanOrEqual(13); // 14, but letters are measured up to 1 px larger on Linux
  }
});

test('held sideways, tiles fill the height or clearly keep a margin above', async ({ page }) => {
  await calm(page);
  for (const size of [{ width: 667, height: 375 }, { width: 844, height: 390 }, { width: 568, height: 320 }]) {
    await page.setViewportSize(size);
    for (const day of ['07', '08', '09', '10', '21']) { // bands, board, tiles, a Sunday, bands
      await page.clock.setFixedTime(new Date(`2027-01-${day}T12:00:00`));
      await openPage(page, '/');
      const top = await tilesTop(page);
      expect(top <= 0.5 || top >= 17.5, `${day} January at ${size.width}: ${top} px above the tiles`).toBe(true);
    }
  }
});

test('tiles slide in with hardly anything reaching under others, and have all of it at rest', async ({ page }) => {
  const parts = () => page.evaluate(() => {
    const all = [...document.querySelectorAll('path[data-bare]')];
    return { all: all.length, bare: all.filter((p) => p.getAttribute('d') === p.getAttribute('data-bare')).length, moving: document.getAnimations().length > 0 };
  });
  await page.addInitScript(() => { // every slide of a piece waits at its start
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...a) { const it = animate.apply(this, a); if (this.closest('svg')) it.pause(); return it; };
  });
  for (const iso of ['2027-01-21T12:00:00', '2027-01-08T12:00:00', '2027-01-09T12:00:00', '2027-01-24T12:00:00']) { // bands, board, tiles, a Sunday
    await slideTo(page, iso);
    await expect.poll(async () => (await parts()).moving).toBe(true);
    const during = await parts();
    expect(during.bare).toBe(during.all);
    await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
    await expect.poll(async () => (await parts()).bare).toBe(0);
  }
});

// Whatever happens during the slide, the poster at rest must be the one a phone with reduced motion shows, dot for dot.
for (const [iso, what, main, screen] of [['2027-01-21T12:00:00', 'a weekday', 'Solve it', 'daily-poster'], ['2027-01-24T12:00:00', 'a Sunday', 'Find them', 'sunday-poster']] as const) {
  test(`${what} interrupted in the middle of the slide always ends whole`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watchErrors(page);
    const still = async (name = '') => {
      await expect.poll(() => page.evaluate(() => [document.getAnimations().length, [...document.querySelectorAll('path[data-bare]')].filter((p) => p.getAttribute('d') === p.getAttribute('data-bare')).length]), { message: name }).toEqual([0, 0]);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      return (await page.screenshot()).toString('base64');
    };
    await calm(page, iso);
    await openPage(page, '/');
    await expectScreen(page, screen);
    await page.evaluate(() => document.fonts.ready);
    const want = await still();
    await page.setViewportSize(SIDE);
    await expect(art(page)).toHaveAttribute('viewBox', `0 0 844 ${SIDE.height - FOOTER}`);
    const wantSide = await still();
    await page.setViewportSize(UPRIGHT);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const press = (name: string) => page.evaluate((n) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === n)!.click(), name);
    const away = async (name: string) => { await press(name); await page.goBack(); await expectScreen(page, screen); };
    const ways: Record<string, () => Promise<unknown>> = {
      'the main button and Back': () => away(main), 'the wall and Back': () => away('Poster wall'), 'help and Back': () => away('Help'),
      'Beat, then Daily': async () => { await press('Beat'); await expectScreen(page, 'beat-poster'); await press('Daily'); await expectScreen(page, screen); },
      'turned and turned back': async () => { await page.setViewportSize(SIDE); await page.setViewportSize(UPRIGHT); },
      'looked at again': () => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); }),
      'motion switched off': () => page.emulateMedia({ reducedMotion: 'reduce' }),
    };
    for (const [name, go] of Object.entries(ways)) for (const wait of [0, 120, 300]) {
      await slideTo(page, iso);
      await expect.poll(() => page.evaluate(() => document.getAnimations().length), { intervals: [5] }).toBeGreaterThan(0);
      await page.waitForTimeout(wait);
      await go();
      expect(await still(name) === want, `${name}, ${wait} ms into the slide`).toBe(true);
    }
    await slideTo(page, iso);
    await page.setViewportSize(SIDE); // and left like that
    await expect(art(page)).toHaveAttribute('viewBox', `0 0 844 ${SIDE.height - FOOTER}`);
    expect(await still('turned') === wantSide, 'turned during the slide').toBe(true);
    expect(errors).toEqual([]);
  });
}

test('Reroll pressed again and again during the slide leaves whole posters', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-05T12:00:00'));
  await openPage(page, '/');
  await btn(page, 'Beat').click();
  for (let i = 0; i < 8; i++) {
    // Straight from the page: a press by a person within 400 ms does not count.
    await btn(page, 'Reroll').dispatchEvent('click');
    await page.waitForTimeout(60 * (i % 4));
  }
  await expect.poll(() => page.evaluate(() => [document.getAnimations().length, [...document.querySelectorAll('path[data-bare]')].filter((p) => p.getAttribute('d') === p.getAttribute('data-bare')).length])).toEqual([0, 0]);
  await right(page, 'after eight rerolls');
});

test('on the wall the tiles and bands of Sundays and other days begin and end at the same height', async ({ page }) => {
  await calm(page, '2027-01-31T12:00:00');
  for (const size of [UPRIGHT, { width: 412, height: 915 }, SIDE]) {
    await page.setViewportSize(size);
    await page.goto('/');
    await btn(page, 'Poster wall').click();
    await expectScreen(page, 'wall');
    // Tiles and bands fill the box from its top; a board's top rank stands lower, as on its poster.
    const tops = await page.locator('button.tile').evaluateAll((all) => all.flatMap((tile) => {
      if (tile.querySelector('svg[data-look="board"]')) return [];
      const grid = [...tile.querySelectorAll('path[data-bare]')].filter((p) => /l-?1 1/.test(p.getAttribute('data-bare')!));
      return grid.length ? [Math.min(...grid.map((p) => p.getBoundingClientRect().top)) - tile.getBoundingClientRect().top] : [];
    }));
    expect(tops.length).toBeGreaterThan(9);
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(0.5);
  }
});
