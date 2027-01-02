import { test, expect, type Page } from '@playwright/test';
import { LOOKS, PALETTES } from '../kit/src/poster.js';
import { fitting, seen } from './art';
import { dayNumber, expectScreen, FOOTER, headline, openPage, seeResult, watchErrors } from './helpers';
import { button, settle } from './hunt';
import { btn, copyDare, DATE, GAMES, linkOf, move, phone as phoneOf, replied, savedGame as savedGameOf } from './beat';

const WIN = GAMES.win, FIRST = [WIN.line[0]! >> 6, WIN.line[0]! % 64];

// Step 10, playtest round 2: the changed looks (Bands colours, Parade 7 and 8 in three rows, Board filling its box),
// the new Ice, and Sixteen on won and lost dares, in every set, upright and held sideways.

const UPRIGHT = { width: 390, height: 844 }, SIDE = { width: 844, height: 390 }, SMALL_SIDE = { width: 667, height: 375 };
const art = (page: Page) => page.locator('svg.poster-art, svg.solved-art').first();
type Look = (typeof LOOKS)[number];

/** Shows a screen with its sample data changed: the site draws it again from the history entry, as after Back. */
async function show(page: Page, edit: { piece?: string; n?: number; paletteIndex?: number; art?: Look; low?: boolean; flip?: boolean }) {
  await page.evaluate((e) => {
    const s = history.state, d = s.params.deal;
    if (e.piece) d.piece = e.piece;
    if (e.n) d.n = e.n;
    for (const k of ['paletteIndex', 'art', 'low', 'flip'] as const) if (e[k] !== undefined) d.look[k] = e[k];
    history.replaceState(s, '', '/');
    dispatchEvent(new PopStateEvent('popstate', { state: s }));
  }, edit);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('svg.poster-art, svg.solved-art')).toHaveCount(1);
  await expect(art(page)).toHaveAttribute('data-look', edit.art ?? 'stripes');
}

/** Nothing scrolls, and no shape of the art reaches under the headline's letters. */
const layout = (page: Page) => page.evaluate(() => {
  const h = document.querySelector('h1')!, svg = document.querySelector('svg.poster-art, svg.solved-art')!;
  // The letters of the headline, line by line: its text only, not the art that may sit inside it.
  const lines: DOMRect[] = [];
  const walk = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    if (!t.textContent!.trim() || t.parentElement!.closest('svg')) continue;
    const r = document.createRange();
    r.selectNodeContents(t);
    lines.push(...[...r.getClientRects()].filter((b) => b.width > 0));
  }
  // What shows of each shape: the art is cut to its own box.
  const box = svg.getBoundingClientRect();
  const back = getComputedStyle(document.querySelector('.frame')!).backgroundColor;
  const shapes = [...svg.querySelectorAll('path')].filter((p) => getComputedStyle(p).fill !== back).map((p) => p.getBoundingClientRect())
    .map((b) => new DOMRect(Math.max(b.left, box.left), Math.max(b.top, box.top), Math.min(b.right, box.right) - Math.max(b.left, box.left), Math.min(b.bottom, box.bottom) - Math.max(b.top, box.top)))
    .filter((b) => b.width > 0 && b.height > 0);
  let under = 0;
  for (const a of lines) for (const b of shapes) {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), t = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    // Anton's line box reaches a little past its letters; the art must keep clear of the letters themselves.
    if (w > 1 && t > a.height * 0.2) under++;
  }
  const el = document.scrollingElement!;
  return { under, scrollX: el.scrollWidth - innerWidth, scrollY: el.scrollHeight - innerHeight };
});

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const PLURAL: Record<string, [string, string]> = { p: ['pawn', 'pawns'], n: ['knight', 'knights'], b: ['bishop', 'bishops'], r: ['rook', 'rooks'], q: ['queen', 'queens'] };

async function countsIn(page: Page, paletteIndex: number, looks: readonly Look[], sizes: { width: number; height: number }[]) {
  const errors = watchErrors(page), wrong: string[] = [];
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPage(page, '/?screen=beat-poster');
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const look of looks) for (const piece of ['q', 'r', 'n', 'b', 'p']) for (let n = 1; n <= 12; n++) {
      if (look === 'stripes' && piece === 'r') continue;
      await show(page, { piece, n, paletteIndex, art: look, low: n % 2 === 0, flip: n % 3 === 0 });
      const what = `${PALETTES[paletteIndex]!.name} ${look} ${n}${piece} at ${size.width} x ${size.height}`;
      const want = `${WORDS[n]} ${PLURAL[piece]![n === 1 ? 0 : 1]}`;
      const said = (await headline(page).innerText()).replace(/\s+/g, ' ').trim();
      if (said !== want) wrong.push(`${what}: headline "${said}"`);
      const s = await seen(art(page));
      if (fitting(s.pieces) !== want) wrong.push(`${what}: the art shows ${s.pieces}`);
      if (s.faint) wrong.push(`${what}: ${s.faint} faint pieces`);
      const at = await layout(page);
      if (at.under || at.scrollX > 0 || at.scrollY > 0) wrong.push(`${what}: ${JSON.stringify(at)}`);
    }
  }
  expect(wrong).toEqual([]);
  expect(errors).toEqual([]);
}

// The changed looks in every set, and Ice in all six looks.
for (const [i, P] of PALETTES.entries()) {
  const looks: readonly Look[] = P.name === 'Ice' ? LOOKS : ['parade', 'bands', 'board'];
  test(`${P.name}: ${looks.join(', ')} show the count of their headline, 1 to 12 of every piece, upright and sideways`, async ({ page }) => {
    test.setTimeout(600_000);
    await countsIn(page, i, looks, [UPRIGHT, SIDE, SMALL_SIDE]);
  });
}

// ---- Sixteen on won and lost dares ----

const light = (c: string) => c.match(/[\d.]+/g)!.slice(0, 3).reduce((s, v, i) => { const x = +v / 255; return s + (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!; }, 0);
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

for (const screen of ['dare-won', 'dare-lost'] as const) {
  test(`${screen} in Sixteen, every set and count: sixteen places, the pieces counted, the tone never a piece's colour`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors = watchErrors(page), wrong: string[] = [];
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openPage(page, `/?screen=${screen}`);
    for (const size of [UPRIGHT, SIDE]) {
      await page.setViewportSize(size);
      for (const [paletteIndex, P] of PALETTES.entries()) for (const piece of ['q', 'r', 'n', 'b', 'p']) for (const n of [1, 4, 7, 8, 12]) {
        await show(page, { piece, n, paletteIndex, art: 'sixteen', low: n % 2 === 0 });
        const what = `${screen} ${P.name} ${n}${piece} at ${size.width} x ${size.height}`;
        const got = await art(page).evaluate((el) => {
          const back = getComputedStyle(document.querySelector('.frame')!).backgroundColor, text = getComputedStyle(document.querySelector('h1')!).color;
          const places = [...el.querySelectorAll('path')].filter((p) => !p.closest('defs') && p.getBoundingClientRect().width > 0 && getComputedStyle(p).fill !== back);
          return { back, text, fills: places.map((p) => getComputedStyle(p).fill) };
        });
        if (got.fills.length !== 16) wrong.push(`${what}: ${got.fills.length} places`);
        const quiet = got.fills.filter((f) => contrast(f, got.back) < 1.6), inks = got.fills.filter((f) => contrast(f, got.back) >= 1.6);
        if (inks.length !== n) wrong.push(`${what}: ${inks.length} pieces in ink, ${quiet.length} quiet`);
        if (new Set(quiet).size !== 1 || quiet.length !== 16 - n) wrong.push(`${what}: quiet places ${JSON.stringify([...new Set(quiet)])} x ${quiet.length}`);
        const tone = quiet[0];
        if (tone) {
          const t = contrast(tone, got.back);
          if (t < 1.3 || t > 1.6) wrong.push(`${what}: tone ${tone} is ${t.toFixed(2)}:1 from ${got.back}`);
          for (const ink of new Set(inks)) if (ink === tone || contrast(ink, tone) < 1.3) wrong.push(`${what}: piece ${ink} too close to tone ${tone}`);
        }
        if (contrast(got.text, got.back) < 4.5) wrong.push(`${what}: text ${got.text} on ${got.back}`);
        const s = await seen(art(page));
        if (fitting(s.pieces) !== `${WORDS[n]} ${PLURAL[piece]![n === 1 ? 0 : 1]}`) wrong.push(`${what}: the eye counts ${s.pieces}`);
        const at = await layout(page);
        if (at.under || at.scrollX > 0 || at.scrollY > 0) wrong.push(`${what}: ${JSON.stringify(at)}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(errors).toEqual([]);
  });
}

/** What a Sixteen result shows: the colours of its places and of the words, on what background. */
const sixteenOf = (page: Page) => art(page).evaluate((el) => {
  const back = getComputedStyle(document.querySelector('.frame')!).backgroundColor, text = getComputedStyle(document.querySelector('h1')!).color;
  const places = [...el.querySelectorAll('path')].filter((p) => !p.closest('defs') && p.getBoundingClientRect().width > 0 && getComputedStyle(p).fill !== back);
  return { back, text, fills: places.map((p) => getComputedStyle(p).fill) };
});

// The same, played for real: a dare in Sixteen, won in two against 5 and lost in two against 1, in every set.
for (const [paletteIndex, P] of PALETTES.entries()) {
  test(`${P.name}: a dare in Sixteen won and lost by play shows four queens of sixteen, the tone apart from every piece`, async ({ page }) => {
    const errors = watchErrors(page), wrong: string[] = [];
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date(DATE));
    for (const [target, screen] of [[5, 'dare-won'], [1, 'dare-lost']] as const) {
      for (const size of [UPRIGHT, SIDE]) {
        await page.setViewportSize(size);
        await page.goto('about:blank');
        await openPage(page, linkOf({ ...WIN, look: { paletteIndex, flip: target === 1, low: size === SIDE, art: 'sixteen' } }, target, 'Sam'));
        await btn(page, 'Take the dare').tap();
        await move(page, FIRST);
        await replied(page);
        await move(page, WIN.last);
        await expectScreen(page, screen);
        await expect(page.locator('h1')).toHaveCount(1);
        const what = `${P.name} ${screen} at ${size.width} x ${size.height}`, got = await sixteenOf(page);
        const quiet = got.fills.filter((f) => contrast(f, got.back) < 1.6), inks = got.fills.filter((f) => contrast(f, got.back) >= 1.6);
        if (got.fills.length !== 16 || inks.length !== 4 || new Set(quiet).size !== 1) wrong.push(`${what}: ${inks.length} in ink, ${quiet.length} quiet in ${[...new Set(quiet)]}`);
        for (const ink of new Set(inks)) if (quiet[0] && contrast(ink, quiet[0]) < 1.3) wrong.push(`${what}: piece ${ink} too close to tone ${quiet[0]}`);
        if (contrast(got.text, got.back) < 4.5) wrong.push(`${what}: text ${got.text} on ${got.back}`);
        const s = await seen(art(page));
        if (fitting(s.pieces) !== 'Four queens') wrong.push(`${what}: the eye counts ${s.pieces}`);
        const at = await layout(page);
        if (at.under || at.scrollX > 0 || at.scrollY > 0) wrong.push(`${what}: ${JSON.stringify(at)}`);
        await page.screenshot({ path: test.info().outputPath(`${screen}-${size.width}.png`) });
      }
    }
    expect(wrong).toEqual([]);
    expect(errors).toEqual([]);
  });
}

// ---- The shared image ----

/** A phone with a share sheet that keeps what it is handed. */
async function phone(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { calls: ShareData[] };
    w.calls = [];
    navigator.canShare = () => true;
    navigator.share = async (d) => { w.calls.push(d!); };
  });
}
const sharedImage = async (page: Page, i: number) => {
  await expect.poll(() => page.evaluate(() => (window as unknown as { calls: ShareData[] }).calls.length)).toBe(i + 1);
  return page.evaluate(async (i) => {
    const f = (window as unknown as { calls: ShareData[] }).calls[i]!.files![0]!;
    return btoa([...new Uint8Array(await f.arrayBuffer())].map((c) => String.fromCharCode(c)).join(''));
  }, i);
};

// Days of 2027 by the step 10c day rule: all six looks, Parade at 7 and 8, Bands, and Board. (Chosen under the step 10
// rule, when the first six were all Ice; the titles name what the day is now.)
const SHARED: [string, string][] = [
  ['2027-05-08', 'Sky, Board, seven pawns'], ['2027-08-09', 'Pink, Bands, ten bishops, low'], ['2027-11-20', 'Lemon, Parade, three rooks'],
  ['2027-08-23', 'Violet, Sixteen, seven rooks, low'], ['2027-01-11', 'Pink, stripes, seven bishops, low'], ['2027-07-22', 'Violet, tiles, ten pawns'],
  ['2027-01-20', 'Green, Parade, seven bishops'], ['2027-02-06', 'Plum, Parade, eight rooks, low'], ['2027-10-29', 'Peach, Parade, eight bishops'],
  ['2027-01-12', 'Olive, Bands, five knights, low'], ['2027-04-05', 'Vermilion, Bands, seven knights, low'], ['2027-11-08', 'Lilac, Bands, four knights'],
  ['2027-01-14', 'Maroon, Bands, twelve pawns, low'], ['2027-05-01', 'Armour, Bands, three queens'], ['2027-11-05', 'Sky, Board, twelve bishops'],
  ['2027-06-09', 'Olive, Board, eight knights'],
];
for (const [date, what] of SHARED) {
  test(`the shared image is the poster on screen, and the same when shared held sideways: ${what}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { ...UPRIGHT, height: UPRIGHT.height + FOOTER }, deviceScaleFactor: 1080 / 390, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await context.newPage(), errors = watchErrors(page);
    await phone(page);
    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    await page.addInitScript((v) => localStorage.setItem('motley', v), JSON.stringify({ v: 1, daily: { [dayNumber(y, m, d)]: { tries: 1, solved: true } }, streak: { current: 0, best: 0, lastDay: null } }));
    await page.clock.setFixedTime(new Date(`${date}T12:00:00`));
    await openPage(page, '/');
    await expect(seeResult(page)).toBeVisible();
    const label = (await art(page).getAttribute('aria-label'))!;
    const s = await seen(art(page));
    expect(fitting(s.pieces), what).toBe(label);
    await page.evaluate(() => { document.querySelector<HTMLElement>('nav')!.style.visibility = 'hidden'; });
    const screen = (await page.screenshot()).toString('base64');
    await seeResult(page).tap();
    await expectScreen(page, 'daily-solved');
    await settle(page);
    await button(page, 'Share').tap();
    const upright = await sharedImage(page, 0);
    await page.setViewportSize(SIDE);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight - innerHeight), 'no scrolling sideways').toBeLessThanOrEqual(0);
    await page.waitForTimeout(450); // a second press within 400 ms does not count
    await button(page, 'Share').tap();
    const sideways = await sharedImage(page, 1);
    const off = await page.evaluate(async ([a, b, c]) => {
      const pixels = async (png: string) => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const cv = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 }), g = cv.getContext('2d')!;
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, 1080, 1920).data;
      };
      const [on, up, side] = [await pixels(a!), await pixels(b!), await pixels(c!)], scale = 1080 / 390;
      const diff = (x: Uint8ClampedArray, y: Uint8ClampedArray, top: number, bottom: number, dy: number) => {
        let wrong = 0, all = 0;
        for (let py = Math.round(top * scale); py < bottom * scale; py += 5) for (let px = 2; px < 1080; px += 5) {
          const i = (py * 1080 + px) * 4, j = ((py + dy) * 1080 + px) * 4;
          all++;
          if (Math.abs(x[i]! - y[j]!) + Math.abs(x[i + 1]! - y[j + 1]!) + Math.abs(x[i + 2]! - y[j + 2]!) > 90) wrong++;
        }
        return wrong / all;
      };
      const best = (top: number, bottom: number) => { let least = 1; for (let dy = -90; dy <= 90; dy += 1) least = Math.min(least, diff(on, up, top, bottom, dy)); return least; };
      return { screen: Math.min(best(275, 630) + best(56, 262), best(66, 425) + best(450, 655)), sideways: diff(up, side, 0, 1920 / scale, 0) };
    }, [screen, upright, sideways] as const);
    expect(off.screen, 'the image matches the poster').toBeLessThan(0.02);
    expect(off.sideways, 'the same image held sideways').toBeLessThan(0.002);
    expect(errors).toEqual([]);
    await context.close();
  });
}

// ---- Old saves and old links ----

/** A record from before step 10: a deal saved with tiles?: boolean and no art, in one of the first nine sets. */
const before10 = (look: Record<string, unknown>, dare?: { name: string; moves: number }) => {
  const r = JSON.parse(savedGameOf(WIN, dare));
  r.beat.game.deal.look = look;
  return JSON.stringify(r);
};

test('a dare taken before step 10 and saved in the middle carries on, has no Undo, and Send it back makes a version 2 link', async ({ browser }) => {
  const page = await phoneOf(browser), errors = watchErrors(page);
  await page.addInitScript((v) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', v); }, before10({ paletteIndex: 8, flip: true, low: false, tiles: true }, { name: 'Sam', moves: 5 }));
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  await expect(art(page)).toHaveAttribute('data-look', 'tiles');
  await btn(page, 'Carry on').tap();
  await expectScreen(page, 'beat-board');
  await expect(btn(page, 'Undo')).toHaveCount(0);
  await move(page, WIN.last);
  await expectScreen(page, 'dare-won');
  await page.waitForTimeout(450);
  await btn(page, 'Send it back').tap();
  const link = await copyDare(page);
  expect(link, 'Paper, tiles, flipped').toContain(`#d=2.${WIN.armies}.2.08110.`);
  const friend = await phoneOf(browser);
  await openPage(friend, link);
  await expectScreen(friend, 'dare-open');
  await expect(art(friend)).toHaveAttribute('data-look', 'tiles');
  expect(errors).toEqual([]);
  await page.context().close();
  await friend.context().close();
});

for (const [kind, look] of [['an unknown look', { paletteIndex: 2, flip: false, low: false, art: 'cyber' }], ['a set past the last', { paletteIndex: 25, flip: false, low: false, art: 'board' }],
  ['a set that is not a number', { paletteIndex: '3', flip: false, low: false }], ['no look', undefined]] as const) {
  test(`a saved game with ${kind} does not break Beat`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date(DATE));
    await page.addInitScript((v) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', v); }, before10(look as unknown as Record<string, unknown>));
    await openPage(page, '/');
    await btn(page, 'Beat').tap();
    await expectScreen(page, 'beat-poster');
    const s = await seen(art(page));
    expect(fitting(s.pieces)).toBe(s.label);
    expect(LOOKS).toContain(await art(page).getAttribute('data-look'));
    await btn(page, /^(Carry on|Play for)/).first().tap();
    await expectScreen(page, /beat-(board|check)/);
    expect(errors).toEqual([]);
  });
}

test('days solved before step 10 stay solved: the streak, the wall and their results, in their new colours', async ({ page }) => {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const days = [dayNumber(2027, 1, 11), dayNumber(2027, 1, 12), dayNumber(2027, 1, 13)];
  await page.addInitScript((v) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', v); }, JSON.stringify({
    v: 1, daily: Object.fromEntries(days.map((d) => [d, { tries: 1, solved: true }])), streak: { current: 3, best: 3, lastDay: days[2] }, run: { current: null, best: 0 }, seen: { rules: false },
  }));
  await page.clock.setFixedTime(new Date('2027-01-13T12:00:00'));
  await openPage(page, '/');
  await expect(seeResult(page)).toBeVisible();
  await button(page, 'Poster wall').tap();
  await expectScreen(page, 'wall');
  await settle(page);
  for (const d of [11, 12, 13]) {
    const tile = page.getByRole('button', { name: new RegExp(`^[A-Za-z]+ ${d} January,`) });
    await expect(tile).toHaveCount(1);
    await expect(tile).not.toHaveAccessibleName(/not solved yet$/);
    // Bright: drawn in its own set, not in the dark greys of a day not solved.
    expect(await tile.evaluate((b) => getComputedStyle(b).backgroundColor)).not.toBe('rgb(17, 17, 20)');
  }
  await page.getByRole('button', { name: /^[A-Za-z]+ 12 January,/ }).tap();
  await expect(seeResult(page)).toBeVisible();
  const s = await seen(art(page));
  expect(fitting(s.pieces)).toBe(s.label);
  expect(await art(page).getAttribute('data-look')).toBe('bands');
  expect(errors).toEqual([]);
});

test('links: version 2 with a set past the last, a look past the last or a flip of 2 is broken; version 1 says it is from another version, name as text', async ({ page }) => {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(DATE));
  const good = linkOf({ ...WIN, look: { paletteIndex: 14, flip: false, low: true, art: 'bands' } }, 7, 'Sam');
  expect(good).toContain('.7.14401.');
  await openPage(page, good);
  await expectScreen(page, 'dare-open');
  await expect(art(page)).toHaveAttribute('data-look', 'bands');
  for (const bad of ['.7.25401.', '.7.14601.', '.7.14421.', '.7.1440.', '.7.144011.', '.7.0101.']) {
    await page.goto('about:blank');
    await openPage(page, good.replace('.7.14401.', bad));
    await expectScreen(page, 'dare-broken');
  }
  // A real version 1 link: one digit for the set, then flip and low, and a name with HTML in it.
  await page.goto('about:blank');
  await openPage(page, `/#d=1.${WIN.armies}.7.811.%3Cb%3ESam%3C%2Fb%3E`);
  await expectScreen(page, 'dare-broken');
  await expect(page.getByText(/another version of the game/)).toBeVisible();
  expect(await page.locator('main b').count()).toBe(0);
  expect(errors).toEqual([]);
});

// Decided 25 Dec: Bands use only colours at least 1.6:1 from the background (2:1 when lighter), and two bands side by
// side never share a colour.
test('Bands in every set: each band stands out from the background and differs from the one beside it', async ({ page }) => {
  test.setTimeout(300_000);
  const wrong: string[] = [];
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPage(page, '/?screen=beat-poster');
  for (const [paletteIndex, P] of PALETTES.entries()) for (const piece of ['q', 'n']) for (let n = 1; n <= 12; n++) {
    await show(page, { piece, n, paletteIndex, art: 'bands', flip: n % 2 === 0 });
    const got = await art(page).evaluate((el) => {
      const back = getComputedStyle(document.querySelector('.frame')!).backgroundColor, box = el.getBoundingClientRect();
      const bands = [...el.querySelectorAll('path')].map((p) => ({ f: getComputedStyle(p).fill, r: p.getBoundingClientRect() }))
        .filter(({ f, r }) => f !== back && r.width > 0 && r.right > box.left && r.left < box.right).sort((a, b) => a.r.left - b.r.left);
      return { back, fills: bands.map((b) => b.f) };
    });
    const what = `${P.name} ${n}${piece}`;
    if (got.fills.length !== n) wrong.push(`${what}: ${got.fills.length} bands`);
    for (const [i, f] of got.fills.entries()) {
      const least = light(f) > light(got.back) ? 2 : 1.6;
      if (contrast(f, got.back) < least - 0.005) wrong.push(`${what}: band ${i + 1} ${f} is ${contrast(f, got.back).toFixed(2)}:1 from ${got.back}`);
      if (i && f === got.fills[i - 1]) wrong.push(`${what}: bands ${i} and ${i + 1} are both ${f}`);
    }
  }
  expect(wrong).toEqual([]);
});

// Decided 25 Dec: Parade stands 7 and 8 in three rows, at the size of 9, fuller rows at the front.
test('Parade: seven and eight stand in three rows at the size of nine, the fuller rows in front, upright and sideways', async ({ page }) => {
  test.setTimeout(120_000);
  const wrong: string[] = [];
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPage(page, '/?screen=beat-poster');
  for (const size of [UPRIGHT, SIDE, SMALL_SIDE]) {
    await page.setViewportSize(size);
    for (const [paletteIndex, P] of [...PALETTES.entries()].filter(([, P]) => ['Cobalt', 'Ice', 'Paper'].includes(P.name))) for (const piece of ['q', 'r', 'n', 'b', 'p']) {
      const rows: Record<number, number[]> = {}, heights: Record<number, number> = {};
      for (const n of [7, 8, 9]) {
        await show(page, { piece, n, paletteIndex, art: 'parade' });
        const r = await art(page).evaluate((el) => {
          const back = getComputedStyle(document.querySelector('.frame')!).backgroundColor;
          return [...el.querySelectorAll('path')].filter((p) => getComputedStyle(p).fill !== back).map((p) => p.getBoundingClientRect()).filter((b) => b.width > 0).map((b) => [b.bottom, b.height]);
        });
        const by = new Map<number, number>();
        for (const [bottom] of r) { const k = [...by.keys()].find((y) => Math.abs(y - bottom!) < 3) ?? bottom!; by.set(k, (by.get(k) ?? 0) + 1); }
        rows[n] = [...by.entries()].sort((a, b) => b[0] - a[0]).map(([, c]) => c); // front row first
        heights[n] = Math.max(...r.map(([, h]) => h!));
      }
      const what = `${P.name} ${piece} at ${size.width} x ${size.height}`;
      for (const n of [7, 8]) {
        if (rows[n]!.length !== 3) wrong.push(`${what}: ${n} in ${rows[n]!.length} rows ${rows[n]}`);
        if (rows[n]!.some((c, i) => i && c > rows[n]![i - 1]!)) wrong.push(`${what}: ${n} has a fuller row behind ${rows[n]}`);
        if (Math.abs(heights[n]! - heights[9]!) > 0.5) wrong.push(`${what}: ${n} are ${heights[n]!.toFixed(1)} high, 9 are ${heights[9]!.toFixed(1)}`);
      }
    }
  }
  expect(wrong).toEqual([]);
});
