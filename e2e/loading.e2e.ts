import { test, expect, type Page } from '@playwright/test';
import { PALETTES } from '../kit/src/poster.js';
import { GAMES, linkOf } from './beat';
import { expectScreen, headline, loaded, lookAgain, openPage, watchErrors } from './helpers';

// SPEC "Loading screen": plays in full on every opening, about three seconds, and ends on the first screen.

const SCRIPT = '**/assets/index-*.js', STYLE = '**/assets/*.css';
const on = (page: Page, iso: string) => page.clock.setFixedTime(new Date(`${iso}T12:00:00`));
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

interface Seen { tile: number; turned: number; sunk: number; colour: string; bar: string; at: number }
/** Notes the moment the colour starts to fill the screen: from which tile, over how many pieces, in what colour. */
const watchEnd = (page: Page) => page.addInitScript(() => {
  new MutationObserver((_, me) => {
    const wipe = document.querySelector<HTMLElement>('#loading .wipe');
    if (!wipe) return;
    me.disconnect();
    const tiles = [...document.querySelectorAll('#loading .t')], piece = document.querySelector('#loading .gone .p')!;
    // How far the piece has sunk out of its tile, from 0 to 1.
    const sunk = new DOMMatrix(getComputedStyle(piece).transform).f / piece.parentElement!.clientHeight;
    (window as unknown as { seen: Seen }).seen = { tile: tiles.findIndex((t) => t.classList.contains('gone')), turned: tiles.filter((t) => t.classList.contains('turned')).length, sunk,
      colour: wipe.style.background, bar: document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content, at: performance.now() };
  }).observe(document, { childList: true, subtree: true });
});
const seen = (page: Page) => page.evaluate(() => (window as unknown as { seen: Seen }).seen);
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const bg = (name: string) => PALETTES.find((P) => P.name === name)!.bg;

const TILES = ['Cobalt', 'Yellow', 'Vermilion', 'Green', 'Pink', 'Black'];
const dare = linkOf({ ...GAMES.win, look: { paletteIndex: 4, flip: false, low: false } }, 24, 'Sam');
for (const [what, iso, url, name, screen] of [
  // The sets of these days come from the step 10c day rule, 25 sets (src/game/daily.ts). Sundays are still drawn in Black.
  ['a normal day', '2027-01-08', '/', 'Cobalt', 'daily-poster'],
  ['a Sunday', '2027-01-10', '/', 'Black', 'sunday-poster'],
  ['a Mint day', '2027-01-09', '/', 'Mint', 'daily-poster'],
  ['a Sky day', '2027-01-27', '/', 'Sky', 'daily-poster'],
  ['a Paper day', '2027-01-16', '/', 'Paper', 'daily-poster'],
  ['a dare in Green on a Cobalt day', '2027-01-08', dare, 'Green', 'dare-open'],
  ['a damaged dare', '2027-01-07', dare.slice(0, 40), '', 'dare-broken'],
] as const) {
  test(`${what}: its own colour fills the screen, from its own tile or the black one`, async ({ page }) => {
    const errors = watchErrors(page);
    await watchEnd(page);
    await on(page, iso);
    await openPage(page, url);
    await expectScreen(page, screen);
    const end = await seen(page), shown = await page.evaluate(() => getComputedStyle(document.querySelector('.frame')!).backgroundColor);
    expect(end.colour).toBe(shown);
    if (name) expect(shown).toBe(rgb(bg(name)));
    const tile = TILES.findIndex((n) => rgb(bg(n)) === shown);
    expect(end.tile).toBe(tile < 0 ? 5 : tile);
    expect(end.turned, 'leaves on the pieces').toBe(6);
    expect(end.sunk, 'the tile empties first').toBeGreaterThan(0.5);
    expect(end.at, 'plays in full').toBeGreaterThan(2100);
    expect(end.at, 'and takes about three seconds').toBeLessThan(6000); // with room for a slow test machine
    expect(rgb(end.bar)).toBe(shown);
    expect(errors).toEqual([]);
  });
}

test('it plays once per opening: not on a change of mode, on coming back, or for a dare opened in the same tab', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { played: number };
    w.played = 0;
    new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if ((n as Element).id === 'loading') w.played++; }).observe(document, { childList: true, subtree: true });
  });
  const played = () => page.evaluate(() => (window as unknown as { played: number }).played);
  await on(page, '2027-01-08');
  await openPage(page, '/');
  for (const [name, screen] of [['Beat', 'beat-poster'], ['Run', 'run-start'], ['Daily', 'daily-poster'], ['Help', 'help']] as const) {
    await button(page, name).click();
    await expectScreen(page, screen);
    await expect(page.locator('#loading')).toHaveCount(0);
  }
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  await lookAgain(page);
  await page.evaluate((hash) => { location.hash = hash; }, dare.slice(1));
  await expectScreen(page, 'dare-open');
  expect(await played()).toBe(1);
  await expect(page.locator('#loading')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#loading')).toHaveCount(1);
  await loaded(page);
  expect(await played()).toBe(1);
});

test('a slow connection: a line after 8 seconds, and it leaves on the pieces', async ({ page }) => {
  test.setTimeout(60_000);
  await watchEnd(page);
  let send = () => {};
  const held = new Promise<void>((go) => { send = go; });
  await page.route(SCRIPT, async (r) => { await held; await r.continue(); });
  await page.goto('/', { waitUntil: 'commit' });
  const line = page.getByText('Still dealing. Your connection is slow.');
  await page.waitForTimeout(6500);
  await expect(line).toBeHidden();
  await expect(line).toBeVisible({ timeout: 4000 });
  await expect(page.getByRole('status')).toContainText('Still dealing');
  await page.waitForTimeout(700); // so the script arrives at another point of the round
  send();
  await loaded(page);
  await expect(headline(page)).toBeVisible();
  expect((await seen(page)).turned).toBe(6);
});

for (const [what, file] of [['script', SCRIPT], ['style sheet', STYLE]] as const) {
  test(`no connection on a first visit: without the ${what} it says so and offers Try again`, async ({ page }) => {
    await page.route(file, (r) => r.abort());
    await page.goto('/');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('The deal didn’t arrive. Check your connection.');
    await page.waitForTimeout(4000); // it stays, and nothing plays on behind it
    await expect(alert).toBeVisible();
    await expect(page.locator('#loading .turned')).toHaveCount(0);
    await page.keyboard.press('Tab');
    await expect(button(page, 'Try again')).toBeFocused();
    await page.unroute(file);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await loaded(page);
    await expect(headline(page)).toBeVisible();
  });
}

test('a first screen that cannot be drawn offers Try again', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(document, 'title', { set() { throw new Error('broken'); } }); });
  await page.goto('/');
  await expect(button(page, 'Try again')).toBeVisible();
});

test('a script that breaks before it starts offers Try again', async ({ page }) => {
  await page.route(SCRIPT, (r) => r.fulfill({ contentType: 'text/javascript', body: 'throw new Error("broken")' }));
  await page.goto('/');
  await expect(button(page, 'Try again')).toBeVisible();
});

test('it shows before the style sheet, the fonts and the script are there', async ({ page }) => {
  await page.route(/\/assets\//, () => { /* never answers */ });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('#loading .t.in')).toHaveCount(6, { timeout: 2000 });
});

test('with reduced motion the name shows without moving, then the poster', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const w = window as unknown as { moved: number; turned: number };
    w.moved = w.turned = 0;
    const look = () => { w.moved += document.getAnimations().length; w.turned += document.querySelectorAll('#loading .turned, #loading .wipe').length; requestAnimationFrame(look); };
    requestAnimationFrame(look);
  });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('#loading .t.in')).toHaveCount(6);
  await loaded(page);
  await expect(headline(page)).toBeVisible();
  expect(await page.evaluate(() => { const w = window as unknown as { moved: number; turned: number }; return [w.moved, w.turned]; })).toEqual([0, 0]);
});

test('the game cannot be used while it plays, and starts at the top afterwards', async ({ page }) => {
  await on(page, '2027-01-08');
  await page.goto('/');
  await expect(page.locator('#app h1')).toBeAttached();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.mouse.click(300, 785); // Solve it
  expect(await page.locator('#app').evaluate((a) => [a.inert, a.contains(document.activeElement)])).toEqual([true, false]);
  await expect(page.locator('#loading')).toHaveCount(1);
  await loaded(page);
  await expectScreen(page, 'daily-poster');
  await page.keyboard.press('Tab');
  await expect(button(page, 'Daily')).toBeFocused();
  await button(page, 'Solve it').click();
  await expectScreen(page, 'daily-board');
});

test('the first poster rises and does not slide as well', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { slid: number };
    w.slid = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...a) { if (this.closest('.poster-art')) w.slid++; return animate.apply(this, a); };
  });
  await on(page, '2027-01-08');
  await openPage(page, '/');
  expect(await page.evaluate(() => (window as unknown as { slid: number }).slid)).toBe(0);
  await button(page, 'Beat').click();
  await expectScreen(page, 'beat-poster');
  await expect.poll(() => page.evaluate(() => (window as unknown as { slid: number }).slid), { message: 'the next one does' }).toBeGreaterThan(0);
});

for (const name of ['daily-board', 'nope', '']) {
  test(`?screen=${name} leaves it out`, async ({ page }) => {
    await page.goto(`/?screen=${name}`, { waitUntil: 'commit' });
    await expect(page.locator('#app')).toBeAttached();
    await expect(page.locator('#loading')).toHaveCount(0, { timeout: 500 });
    await expectScreen(page, name === 'daily-board' ? name : 'daily-poster');
    expect(await page.locator('#app').evaluate((a) => a.inert)).toBe(false);
  });
}

test('midnight, a look away and a turn of the phone while it plays: it ends in the new day\'s colour', async ({ page }) => {
  const errors = watchErrors(page);
  await watchEnd(page);
  await page.clock.setFixedTime(new Date('2027-01-08T23:59:59'));
  await page.goto('/');
  await expectScreen(page, 'daily-poster');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.clock.setFixedTime(new Date('2027-01-09T00:00:01'));
  await lookAgain(page);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.setViewportSize({ width: 390, height: 844 });
  await loaded(page);
  await expect(page.getByText('Sat 9 January')).toBeVisible();
  expect((await seen(page)).colour).toBe(rgb(bg('Mint'))); // 9 January by the step 10c day rule
  expect(errors).toEqual([]);
});

test('taps before the poster can be seen press nothing on it', async ({ page }) => {
  await on(page, '2027-01-08');
  await page.addInitScript(() => { // the poster rises six times slower, so the tap lands while it is still see-through
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (k, o) { return animate.call(this, k, { ...(o as KeyframeAnimationOptions), duration: (o as { duration: number }).duration * (this.closest('#app') ? 6 : 1) }); };
  });
  await page.goto('/');
  await page.waitForFunction(() => document.getElementById('loading')?.style.zIndex === '-1');
  expect(await page.locator('.frame').evaluate((f) => +getComputedStyle(f).opacity)).toBeLessThan(0.5);
  await page.touchscreen.tap(280, 787); // Solve it
  await loaded(page);
  await expectScreen(page, 'daily-poster');
  await button(page, 'Solve it').tap();
  await expectScreen(page, 'daily-board');
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`scrolling while it plays, at 200% zoom, still ends at the top of the poster (motion: ${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width: 195, height: 422 });
    await on(page, '2027-01-08');
    await page.goto('/');
    await expect(page.locator('#app h1')).toBeAttached();
    await page.mouse.move(100, 200);
    await page.mouse.wheel(0, 300);
    await loaded(page);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
}

test('left halfway for another page: Back plays it again and ends on a poster that works', async ({ page }) => {
  await on(page, '2027-01-08');
  for (const ms of [300, 2500]) {
    await page.goto('/');
    await page.waitForTimeout(ms);
    await page.goto('about:blank');
    await page.goBack();
    await loaded(page);
    await expectScreen(page, 'daily-poster');
    await button(page, 'Solve it').click();
    await expectScreen(page, 'daily-board');
  }
});

test('turning the phone as the colour fills the screen leaves one whole poster', async ({ page }) => {
  const errors = watchErrors(page);
  await on(page, '2027-01-08');
  await page.goto('/');
  await page.waitForFunction(() => document.querySelector('#loading .wipe')); // looks on every frame: it is there for 400 ms
  for (const size of [{ width: 844, height: 390 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) await page.setViewportSize(size);
  await loaded(page);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(button(page, 'Solve it')).toBeInViewport({ ratio: 1 });
  expect(errors).toEqual([]);
});

test('a style sheet that fails late, after the script has come, also offers Try again', async ({ page }) => {
  await page.route(STYLE, async (r) => { await new Promise((go) => setTimeout(go, 1500)); await r.abort(); });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(button(page, 'Try again')).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(button(page, 'Try again')).toBeVisible();
});

test('the message stands on the site\'s margins, and in one row on a phone held sideways', async ({ page }) => {
  await page.route(SCRIPT, (r) => r.abort());
  const at = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    const b = (await button(page, 'Try again').boundingBox())!;
    return [b.x, b.y, b.x + b.width, b.y + b.height].map(Math.round);
  };
  await page.goto('/');
  await expect(button(page, 'Try again')).toBeVisible();
  expect(await at(390, 844)).toEqual([18, 758, 372, 816]); // where the poster's own button ends
  expect(await at(1280, 800)).toEqual([443, 714, 837, 772]);
  const [x, top, right, foot] = await at(844, 390);
  expect([right, foot! - top!]).toEqual([619, 52]);
  const words = await page.locator('#loading .say').evaluate((s) => { const r = document.createRange(); r.selectNodeContents(s.firstChild!); const b = r.getBoundingClientRect(); return [b.top, b.right, b.bottom]; });
  expect(words[1]).toBeLessThanOrEqual(x! - 10);
  expect(Math.abs((words[0]! + words[2]!) / 2 - (top! + foot!) / 2)).toBeLessThan(1.5);
});

/** The message's box and the lowest edge of the tiles, letters and pieces. */
const boxes = (page: Page) => page.evaluate(() => {
  const say = document.querySelector('#loading .say')!.getBoundingClientRect();
  const art = [...document.querySelectorAll('#loading .t')].map((t) => t.getBoundingClientRect());
  return { sayTop: say.top, sayBottom: say.bottom, artBottom: Math.max(...art.map((a) => a.bottom)), height: innerHeight };
});
const SIZES = [[390, 844], [844, 390], [1280, 800], [568, 320]] as const;

test('after 8 seconds the slow line stands below the tiles, never over them, upright, sideways and wide', async ({ page }) => {
  test.setTimeout(60_000);
  await page.route(SCRIPT, () => { /* held */ });
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.getByText('Still dealing. Your connection is slow.')).toBeVisible({ timeout: 12_000 });
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    const b = await boxes(page);
    expect(b.artBottom, `${width} x ${height}`).toBeLessThanOrEqual(b.sayTop + 0.5);
    expect(b.sayBottom, `${width} x ${height}: on the screen`).toBeCloseTo(b.height, 0);
  }
});

test('the failure message stands below the tiles too, in the same place, Try again where buttons go', async ({ page }) => {
  await page.route(SCRIPT, (r) => r.abort());
  await page.goto('/');
  await expect(button(page, 'Try again')).toBeVisible();
  await expect(page.locator('#loading .t.in')).toHaveCount(6); // the tiles still deal in behind the message
  await page.waitForTimeout(400);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    const b = await boxes(page);
    expect(b.artBottom, `${width} x ${height}`).toBeLessThanOrEqual(b.sayTop + 0.5);
    expect(b.sayBottom, `${width} x ${height}: on the screen`).toBeCloseTo(b.height, 0);
    const t = (await button(page, 'Try again').boundingBox())!;
    expect(t.y, `${width} x ${height}: Try again below the tiles`).toBeGreaterThanOrEqual(b.artBottom);
  }
});

// Everything six times slower, so that pictures can be taken between the colour filling the screen and the poster at rest.
for (const [width, height] of [[390, 844], [1280, 1000], [844, 390]] as const) { // 1280 x 1000: a desktop window high enough to stay upright
  test(`nothing flashes between the colour and the first screen at ${width} x ${height}`, async ({ page, context }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    await on(page, '2027-05-15'); // Cobalt, striped bishops (step 10c day rule): nothing in the art reaches the sides. Before the script below, as it sets timers too.
    await page.addInitScript(() => {
      const later = window.setTimeout, animate = Element.prototype.animate;
      window.setTimeout = ((f: () => void, ms = 0) => later(f, ms === 600 ? 3600 : ms)) as typeof setTimeout;
      Element.prototype.animate = function (k, o) { return animate.call(this, k, { ...(o as KeyframeAnimationOptions), duration: (o as { duration: number }).duration * 6 }); };
    });
    await page.goto('/');
    await page.waitForFunction(() => document.getElementById('loading')?.style.zIndex === '-1');
    const shots: string[] = [];
    while (await page.locator('#loading').count()) shots.push((await page.screenshot({ animations: 'allow' })).toString('base64'));
    shots.push((await page.screenshot()).toString('base64'));
    expect(shots.length).toBeGreaterThan(8);
    const tool = await context.newPage();
    const x = Math.max(0, (width - 430) / 2) * (height > 500 ? 1 : 0) + 5;
    const colours = await tool.evaluate(async ([shots, x]) => Promise.all((shots as string[]).map(async (s) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const g = c.getContext('2d')!; g.drawImage(im, 0, 0);
      return [4, 200, 385].map((y) => [...g.getImageData(x as number, y, 1, 1).data].slice(0, 3));
    })), [shots, x] as const);
    for (const [i, c] of colours.entries()) for (const one of c) {
      // A see-through poster over its own colour may round by one.
      const off = one.map((v, k) => Math.abs(v - [0x2f, 0x3c, 0xe0][k]!));
      expect(Math.max(...off), `picture ${i}: ${one}`).toBeLessThanOrEqual(1);
    }
  });
}
