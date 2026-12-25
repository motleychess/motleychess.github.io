import { test, expect, type Page } from '@playwright/test';
import { PALETTES } from '../kit/src/poster.js';
import { expectScreen, openPage, readBoard, watchErrors } from './helpers';
import { btn, DATE, GAMES, linkOf, move, phone, replied } from './beat';

// Step 10c, playtest round 2: what commit e17c46f changed, played as a player. Noir's red (#c8102e to #c7102e) on dares
// won and lost; won dares in the Board look with their own squares (Villain, Armour, Blockbuster, Vermilion, Paper, Ice);
// lost dares in Sixteen with neutral empty places (Hero, Cobalt); Neon's white last-move and focus rings by keyboard;
// and a Noir link made before the change.

const WIN = GAMES.win, FIRST = [WIN.line[0]! >> 6, WIN.line[0]! % 64];
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const nums = (c: string) => c.match(/[\d.]+/g)!.slice(0, 3).map(Number);
const lum = (c: string) => nums(c).reduce((s, v, i) => { const x = v / 255; return s + (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!; }, 0);
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
const frame = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector('.frame')!).backgroundColor);
const idx = (name: string) => PALETTES.findIndex((P) => P.name === name);

/** Takes a dare and finishes it in two moves: against 5 it is won, against 1 it is lost. */
async function playDare(page: Page, look: { paletteIndex: number; art: 'stripes' | 'tiles' | 'parade' | 'sixteen' | 'bands' | 'board'; flip?: boolean; low?: boolean }, target: number, link?: string) {
  await page.goto('about:blank');
  await openPage(page, link ?? linkOf({ ...WIN, look: { flip: false, low: false, ...look } }, target, 'Sam'));
  await expectScreen(page, 'dare-open');
  await btn(page, 'Take the dare').tap();
  await move(page, FIRST);
  await replied(page);
  await move(page, WIN.last);
  await expectScreen(page, target > 2 ? 'dare-won' : 'dare-lost');
}

/** Every colour painted anywhere on the page: backgrounds, text, borders and SVG fills. */
const allColours = (page: Page) => page.evaluate(() => {
  const out = new Set<string>();
  for (const e of document.querySelectorAll('*')) {
    const c = getComputedStyle(e);
    for (const v of [c.backgroundColor, c.color, c.fill, c.borderTopColor, c.outlineColor]) out.add(v);
  }
  return [...out];
});

// ---- Noir: the red is #c7102e everywhere, and white text on a won Noir dare reaches 5.9:1 ----

test('Noir: a dare won and lost, in stripes, uses the new red and never the old one; white text on the win reaches 5.9:1', async ({ page }) => {
  const errors = watchErrors(page), noir = idx('Noir'), NEW_RED = rgb('#c7102e'), OLD_RED = rgb('#c8102e');
  expect(noir).toBe(24);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(DATE));
  // The poster of the dare: stripe 2 is the red.
  await openPage(page, linkOf({ ...WIN, look: { paletteIndex: noir, flip: false, low: false, art: 'stripes' } }, 5, 'Sam'));
  await expectScreen(page, 'dare-open');
  expect(await frame(page)).toBe(rgb('#e8e4dc'));
  let colours = await allColours(page);
  expect(colours).toContain(NEW_RED);
  expect(colours).not.toContain(OLD_RED);

  await playDare(page, { paletteIndex: noir, art: 'stripes' }, 5);
  expect(await frame(page), 'a won Noir dare swaps to the red').toBe(NEW_RED);
  const text = await page.evaluate(() => getComputedStyle(document.querySelector('h1')!).color);
  expect(text).toBe('rgb(255, 255, 255)');
  expect(contrast(text, NEW_RED), 'white on the won red').toBeGreaterThanOrEqual(5.9);
  colours = await allColours(page);
  expect(colours).not.toContain(OLD_RED);
  await page.screenshot({ path: test.info().outputPath('noir-won.png') });

  await playDare(page, { paletteIndex: noir, art: 'stripes' }, 1);
  expect(await frame(page), 'a lost Noir dare sits on its black').toBe(rgb('#121212'));
  const lostText = await page.evaluate(() => getComputedStyle(document.querySelector('h1')!).color);
  expect(contrast(lostText, rgb('#121212'))).toBeGreaterThanOrEqual(5.9);
  colours = await allColours(page);
  expect(colours).not.toContain(OLD_RED);
  await page.screenshot({ path: test.info().outputPath('noir-lost.png') });
  expect(errors).toEqual([]);
});

test('Noir: a link made before the red changed (set 24) still opens, plays, and is drawn in the new red', async ({ page }) => {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(DATE));
  // Copied from the site as it was at commit 015dc2e, before e17c46f: Noir, stripes, not flipped, not low, beat 5, "Sam".
  const old = linkOf({ ...WIN, look: { paletteIndex: 24, flip: false, low: false, art: 'stripes' } }, 5, 'Sam');
  expect(old).toMatch(/^\/#d=2\.prppkprpqpqpppbbpqnqbrbbqnpqkprp\.5\.24000\.Sam$/);
  await playDare(page, { paletteIndex: 24, art: 'stripes' }, 5, '/#d=2.prppkprpqpqpppbbpqnqbrbbqnpqkprp.5.24000.Sam');
  expect(await frame(page)).toBe(rgb('#c7102e'));
  await expect(page.getByText(/Sam/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('Noir: the same dare on two phones gets the same reply and ends the same', async ({ browser }) => {
  const link = linkOf({ ...WIN, look: { paletteIndex: 24, flip: true, low: true, art: 'board' } }, 5, 'Sam');
  const boards: string[] = [], screens: string[] = [];
  for (let i = 0; i < 2; i++) {
    const p = await phone(browser);
    await openPage(p, link);
    await btn(p, 'Take the dare').tap();
    await move(p, FIRST);
    await replied(p);
    boards.push(await readBoard(p));
    await move(p, WIN.last);
    await expectScreen(p, 'dare-won');
    screens.push(`${await frame(p)} ${await p.locator('h1').innerText()}`);
    await p.context().close();
  }
  expect(boards[1]).toBe(boards[0]);
  expect(screens[1]).toBe(screens[0]);
});

// ---- Won dares in the Board look: their own squares ----

/** The squares of a Board poster and the pieces on them, with the background. */
const boardArt = (page: Page) => page.evaluate(() => {
  const svg = document.querySelector('svg.poster-art, svg.solved-art')!;
  const back = getComputedStyle(document.querySelector('.frame')!).backgroundColor;
  const cells = [...svg.querySelectorAll('path[data-bare]')].map((sq) => ({
    square: getComputedStyle(sq).fill,
    pieces: [...sq.parentElement!.querySelectorAll('path:not([data-bare])')].map((p) => getComputedStyle(p).fill),
  }));
  return { back, text: getComputedStyle(document.querySelector('h1')!).color, cells };
});

// SPEC, decided 25 Dec: light is the first tone 1.6:1 from the won background, dark the next 1.2:1 from light. Pieces at
// least 3.1:1 on their squares, except Vermilion's white on dark (2.60:1) and Ice's opponent on light (2.30:1).
const OWN = ['Villain', 'Armour', 'Blockbuster', 'Vermilion', 'Paper', 'Ice'];
const EXCEPT: Record<string, number> = { Vermilion: 2.55, Ice: 2.25 };
for (const name of OWN) {
  test(`${name}: a won dare in Board has its own squares, apart from the background, and its pieces read on them`, async ({ page }) => {
    const errors = watchErrors(page), P = PALETTES[idx(name)]!, wrong: string[] = [];
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date(DATE));
    for (const [flip, low] of [[false, false], [true, true]] as const) {
      await playDare(page, { paletteIndex: idx(name), art: 'board', flip, low }, 5);
      const a = await boardArt(page), what = `flip ${flip} low ${low}`;
      const squares = [...new Set(a.cells.map((c) => c.square))];
      if (squares.length !== 2) { wrong.push(`${what}: squares ${squares}`); continue; }
      if (squares.includes(rgb(P.light)) || squares.includes(rgb(P.dark))) wrong.push(`${what}: the normal squares ${P.light}/${P.dark} are still used`);
      const [light, dark] = squares.sort((x, y) => contrast(x, a.back) - contrast(y, a.back));
      const l = contrast(light!, a.back), d = contrast(dark!, light!);
      if (l < 1.58 || l > 1.75) wrong.push(`${what}: light ${light} is ${l.toFixed(2)}:1 from ${a.back}`);
      if (d < 1.18 || d > 1.35) wrong.push(`${what}: dark ${dark} is ${d.toFixed(2)}:1 from light`);
      const pieces = a.cells.flatMap((c) => c.pieces.map((p) => ({ p, sq: c.square })));
      if (pieces.length !== 4) wrong.push(`${what}: ${pieces.length} pieces drawn`);
      for (const { p, sq } of pieces) {
        if (p === sq) wrong.push(`${what}: piece ${p} on a square of its own colour`);
        const c = contrast(p, sq), least = EXCEPT[name] ?? 3.1;
        if (c < least) wrong.push(`${what}: piece ${p} on ${sq} is ${c.toFixed(2)}:1`);
      }
      if (contrast(a.text, a.back) < 4.5) wrong.push(`${what}: text ${a.text} on ${a.back}`);
      await page.screenshot({ path: test.info().outputPath(`${name}-${what.replace(/ /g, '-')}.png`) });
    }
    expect(wrong).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('Cobalt and Green, whose light squares already stand apart, keep their normal squares on a won Board dare', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(DATE));
  for (const name of ['Cobalt', 'Green']) {
    const P = PALETTES[idx(name)]!;
    await playDare(page, { paletteIndex: idx(name), art: 'board' }, 5);
    const a = await boardArt(page);
    expect(new Set(a.cells.map((c) => c.square)), name).toEqual(new Set([rgb(P.light), rgb(P.dark)]));
  }
});

// ---- Lost dares in Sixteen: empty places neutral, apart from the held ones ----

const sixteen = (page: Page) => page.evaluate(() => {
  const svg = document.querySelector('svg.poster-art, svg.solved-art')!, back = getComputedStyle(document.querySelector('.frame')!).backgroundColor;
  const fills = [...svg.querySelectorAll('path')].filter((p) => !p.closest('defs') && p.getBoundingClientRect().width > 0 && getComputedStyle(p).fill !== back).map((p) => getComputedStyle(p).fill);
  const button = [...document.querySelectorAll('button')].find((b) => /Try again|Same deal|New deal|Send/.test(b.textContent ?? ''));
  return { back, fills, button: button ? getComputedStyle(button).backgroundColor : '' };
});

for (const name of ['Hero', 'Cobalt']) {
  test(`${name}: a lost dare in Sixteen shows empty places in a neutral tone, clearly apart from the four held queens`, async ({ page }) => {
    const errors = watchErrors(page), P = PALETTES[idx(name)]!;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date(DATE));
    for (const low of [false, true]) {
      await playDare(page, { paletteIndex: idx(name), art: 'sixteen', low }, 1);
      const s = await sixteen(page);
      expect(s.back, 'the lost background is the opponent colour').toBe(rgb(P.them));
      expect(s.fills).toHaveLength(16);
      const tally = new Map<string, number>();
      for (const f of s.fills) tally.set(f, (tally.get(f) ?? 0) + 1);
      const tone = [...tally].find(([, n]) => n === 12)?.[0];
      expect(tone, `twelve empty places in one tone: ${JSON.stringify([...tally])}`).toBeTruthy();
      const held = s.fills.filter((f) => f !== tone);
      const t = contrast(tone!, s.back);
      expect(t, `tone ${tone} from ${s.back}`).toBeGreaterThanOrEqual(1.3);
      expect(t).toBeLessThanOrEqual(1.6);
      // Neutral: the tone is on the way from the background toward white, so each channel rises by the same share.
      const [b, w] = [nums(s.back), nums(tone!)];
      const shares = b.map((v, i) => (w[i]! - v) / (255 - v));
      expect(Math.max(...shares) - Math.min(...shares), `tone ${tone} is not on the way to white from ${s.back}`).toBeLessThan(0.06);
      for (const h of new Set(held)) expect(contrast(h, tone!), `held ${h} against empty ${tone}`).toBeGreaterThanOrEqual(1.3);
      await page.screenshot({ path: test.info().outputPath(`${name}-lost-sixteen-${low ? 'low' : 'high'}.png`) });
    }
    expect(errors).toEqual([]);
  });
}

// ---- Neon by keyboard: last-move and focus rings in white ----

/** The ring styles of a square: its focus outline and its ::after border. */
const ringsOf = (page: Page, i: number) => page.locator('.board button').nth(i).evaluate((el) => {
  const c = getComputedStyle(el), a = getComputedStyle(el, '::after');
  return { focused: el.matches(':focus-visible'), outline: `${c.outlineStyle} ${c.outlineWidth} ${c.outlineColor}`, last: el.classList.contains('is-last'),
    after: `${a.borderTopStyle} ${a.borderTopWidth} ${a.borderTopColor}`, square: c.backgroundColor };
});

test('Neon by keyboard only: the focus ring and the last-move rings are white and stand out from both squares', async ({ page }) => {
  const errors = watchErrors(page), neon = idx('Neon'), WHITE = 'rgb(255, 255, 255)', P = PALETTES[neon]!;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, linkOf({ ...WIN, look: { paletteIndex: neon, flip: false, low: false, art: 'board' } }, 30, 'Neo'));
  await expectScreen(page, 'dare-open');
  await btn(page, 'Take the dare').focus();
  await page.keyboard.press('Enter');
  await expectScreen(page, /beat-(board|check)/);
  // Tab until a square has the focus, as a keyboard player would.
  for (let i = 0; i < 80 && !(await page.evaluate(() => !!document.activeElement?.closest('.board'))); i++) await page.keyboard.press('Tab');
  const at = await page.evaluate(() => [...document.querySelectorAll('.board button')].indexOf(document.activeElement as HTMLButtonElement));
  expect(at, 'Tab reaches the board').toBeGreaterThanOrEqual(0);
  const r = await ringsOf(page, at);
  expect(r.focused).toBe(true);
  expect(r.outline).toBe(`solid 3px ${WHITE}`);
  for (const sq of [P.light, P.dark]) expect(contrast(WHITE, rgb(sq)), `white on ${sq}`).toBeGreaterThanOrEqual(2);

  // Moves by keyboard: SPEC, arrow keys move around the board (square 0 is a8, as drawn unflipped).
  const goTo = async (i: number) => {
    for (let k = 0; k < 20; k++) {
      const now = await page.evaluate(() => [...document.querySelectorAll('.board button')].indexOf(document.activeElement as HTMLButtonElement));
      if (now === i) return;
      const [r, c, R, C] = [now >> 3, now % 8, i >> 3, i % 8];
      await page.keyboard.press(r < R ? 'ArrowDown' : r > R ? 'ArrowUp' : c < C ? 'ArrowRight' : 'ArrowLeft');
    }
    throw new Error(`could not reach square ${i} by arrow keys`);
  };
  for (const i of FIRST) { await goTo(i); await page.keyboard.press('Enter'); }
  await replied(page);
  const last = await page.evaluate(() => [...document.querySelectorAll('.board button')].flatMap((b, i) => (b.classList.contains('is-last') ? [i] : [])));
  expect(last, 'their last move is marked on two squares').toHaveLength(2);
  for (const i of last) {
    const s = await ringsOf(page, i);
    expect(s.after, `last-move ring on square ${i}`).toBe(`solid 2px ${WHITE}`);
    expect(contrast(WHITE, s.square)).toBeGreaterThanOrEqual(2);
  }
  // The focus ring on a last-move square shows too.
  await goTo(last[0]!);
  expect((await ringsOf(page, last[0]!)).outline).toBe(`solid 3px ${WHITE}`);
  await page.screenshot({ path: test.info().outputPath('neon-rings.png') });
  expect(errors).toEqual([]);
});

test('Noir and Cobalt by keyboard keep the text colour for the focus and last-move rings', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(DATE));
  for (const name of ['Noir', 'Cobalt']) {
    const P = PALETTES[idx(name)]!;
    await page.goto('about:blank');
    await openPage(page, linkOf({ ...WIN, look: { paletteIndex: idx(name), flip: false, low: false, art: 'stripes' } }, 30, 'K'));
    await btn(page, 'Take the dare').focus();
    await page.keyboard.press('Enter');
    await expectScreen(page, /beat-(board|check)/);
    for (let i = 0; i < 80 && !(await page.evaluate(() => !!document.activeElement?.closest('.board'))); i++) await page.keyboard.press('Tab');
    const at = await page.evaluate(() => [...document.querySelectorAll('.board button')].indexOf(document.activeElement as HTMLButtonElement));
    expect((await ringsOf(page, at)).outline, name).toBe(`solid 3px ${rgb(P.ink)}`);
  }
});
