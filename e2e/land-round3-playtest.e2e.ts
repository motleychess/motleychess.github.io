import { test, expect, type Page } from '@playwright/test';
import { expectScreen, lookAgain, openPage, slideTo, solveIt, watchErrors } from './helpers';
import { btn, DATE, GAMES, linkOf, move, resume } from './beat';
import { button, cell, decoys, hunts, label, PIECE, settle, sundayDate } from './hunt';
import { pause, PLAY, start } from './run';

// Round 3 playtest of Land, after "Land on Sundays round 2" (2a57d21): on Sundays the 36 copies all move together from
// 186 to 526 ms, what is on a tile shrinks evenly, the roster takes its colour in one step, Find them mid-slide starts
// from where the tiles are drawn; and in every Land a filled button leaves and arrives in one step (letGo, arrive).

const WEEK = 1, HUNT = hunts[WEEK]!; // Sunday 10 January 2027
const DAY = `${sundayDate(WEEK)}T12:00:00`;
const SEEN = { v: 1, seen: { rules: true, help: true } };
const LAYER = '#app > div[aria-hidden]';
const layers = (page: Page) => page.locator(LAYER).count();
const running = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
const screen = (page: Page) => page.evaluate(() => document.documentElement.dataset.screen);
const seen = (page: Page) => page.addInitScript((s) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', s); }, JSON.stringify(SEEN));

async function openSunday(page: Page) {
  await seen(page);
  await page.clock.setFixedTime(new Date(DAY));
  await openPage(page, '/');
  await expect(button(page, 'Find them')).toBeVisible();
  await settle(page);
}
/** Clicks a button by its text in the page; says whether a layer came with it. */
const press = (page: Page, name: string) => page.evaluate((name) => {
  [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === name)!.click();
  return document.querySelectorAll('#app > div[aria-hidden]').length;
}, name);
async function placeAll(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (let j = 0; j < HUNT.pieces.length; j++) {
    if (!/^closed$/.test(await label(page, HUNT.at[j]!))) continue;
    await page.locator(`.tray .slot:not([aria-disabled="true"])[aria-label^="${PIECE[HUNT.pieces[j]!]}"]`).first().tap();
    await cell(page, HUNT.at[j]!).tap();
    await settle(page);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}
async function toHuntSettled(page: Page) {
  expect(await press(page, 'Find them')).toBe(WANT);
  await expectScreen(page, 'sunday-start');
  await clean(page);
}
async function toAll(page: Page) {
  await openSunday(page);
  await toHuntSettled(page);
  await placeAll(page);
  await expectScreen(page, 'sunday-all');
  await settle(page);
}

/** Buttons, outside any layer, that are not fully there: see-through, hidden, a clear label, or still animated. */
const buttonsOdd = (page: Page) => page.evaluate(() => [...document.querySelectorAll('button')].flatMap((b) => {
  if (b.closest('#app > div[aria-hidden]') || !b.getClientRects().length) return [];
  const name = (b.textContent?.trim() || b.getAttribute('aria-label') || '?').slice(0, 30);
  if (b.getAnimations().length) return [`${name}: animated`];
  if (b.closest('.tray .slot[aria-disabled="true"]') || b.matches('[aria-disabled="true"]')) return [];
  const ink = getComputedStyle(b).color, a = /rgba\([^)]*,\s*([\d.]+)\)/.exec(ink);
  if (a && Number(a[1]) < 0.99) return [`${name}: label ${ink}`];
  for (let n: Element | null = b; n && n !== document.documentElement; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (Number(s.opacity) < 0.99) return [`${name}: opacity ${s.opacity} on ${n.tagName}.${n.getAttribute('class')}`];
    if (s.visibility !== 'visible') return [`${name}: ${s.visibility}`];
  }
  return [];
}));
async function clean(page: Page) {
  await expect.poll(() => layers(page), { timeout: 3000 }).toBe(0);
  await expect.poll(() => running(page), { timeout: 3000 }).toBe(0);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'paused').length), 'paused animations left').toBe(0);
  expect(await buttonsOdd(page)).toEqual([]);
}
/** Records when the next layer comes, and when each pointerdown and keydown happens, and whether a layer was there. */
const stamp = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { st: { layer?: number; downs: { ms: number; during: boolean }[] } };
  w.st = { downs: [] };
  const look = () => { if (w.st.layer === undefined && document.querySelector('#app > div[aria-hidden]')) w.st.layer = performance.now(); };
  new MutationObserver(look).observe(document, { childList: true, subtree: true });
  // Frozen by centreAt so a slow test runner still taps at the moment meant: everything goes on again at the tap,
  // before the page hears it.
  const down = () => { look(); (window as unknown as { frozen?: Animation[] }).frozen?.splice(0).forEach((a) => a.play()); w.st.downs.push({ ms: performance.now() - (w.st.layer ?? NaN), during: !!document.querySelector('#app > div[aria-hidden]') }); };
  addEventListener('pointerdown', down, true);
  addEventListener('keydown', down, true);
});
const stamps = (page: Page) => page.evaluate(() => (window as unknown as { st: { layer?: number; downs: { ms: number; during: boolean }[] } }).st);
/** Waits in the page until the layer is `ms` old, holds every animation there until the next tap or key (so a slow
 *  runner cannot miss the moment), then says where the centre of `sel` is. */
const centreAt = (page: Page, sel: string, ms: number) => page.evaluate(async ([sel, ms]) => {
  const w = window as unknown as { st: { layer?: number } };
  for (let i = 0; w.st.layer === undefined && i < 400; i++) await new Promise(requestAnimationFrame);
  const wait = (w.st.layer ?? performance.now()) + ms - performance.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  (window as unknown as { frozen?: Animation[] }).frozen = document.getAnimations().filter((a) => a.playState === 'running').map((a) => { a.pause(); return a; });
  const e = typeof sel === 'string' && sel.startsWith('text=')
    ? [...document.querySelectorAll('button')].find((b) => !b.closest('#app > div[aria-hidden]') && b.textContent?.trim() === sel.slice(5))
    : document.querySelector(sel);
  const r = e!.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, [sel, ms] as const);
async function tapAt(page: Page, sel: string, ms: number) {
  const c = await centreAt(page, sel, ms);
  await page.touchscreen.tap(c.x, c.y);
  const d = (await stamps(page)).downs.at(-1)!;
  console.log(`tap on ${sel} meant at ${ms} ms, came at ${Math.round(d.ms)} ms, during Land: ${d.during}`);
  return d;
}
let WANT = 1; // layers a press should bring: 0 with reduced motion
const cellSel = (i: number) => `button[aria-label^="row ${Math.floor(i / 6) + 1}, column ${(i % 6) + 1},"]`;

// ---- 1. Sundays: the timeline, frame by frame ----

/** Presses `name`, pauses what it starts, and steps through every ms: the copies, their colours and their places. */
const scrub = (page: Page, name: string) => page.evaluate((name) => {
  const was = new Set(document.getAnimations());
  [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === name)!.click();
  const mine = document.getAnimations().filter((a) => !was.has(a));
  mine.forEach((a) => a.pause());
  const fx = (a: Animation) => a.effect as KeyframeEffect;
  const props = (a: Animation) => fx(a).getKeyframes().flatMap((k) => Object.keys(k)).filter((k) => !['offset', 'easing', 'composite', 'computedOffset'].includes(k));
  const inLayer = (a: Animation) => !!(fx(a).target as Element).closest('#app > div[aria-hidden]');
  const moves = mine.filter((a) => inLayer(a) && fx(a).target instanceof HTMLDivElement && props(a).includes('transform') && fx(a).getKeyframes().some((k) => String(k.transform).includes('translate')));
  const copies = moves.map((a) => fx(a).target as HTMLElement);
  const timing = [...new Set(moves.map((a) => `${fx(a).getTiming().delay}-${Math.round(Number(fx(a).getComputedTiming().endTime))}`))];
  // What turns over: its scale is the same both ways in every frame.
  const turns = mine.filter((a) => inLayer(a) && props(a).includes('transform') && !moves.includes(a)).map((a) => fx(a).getKeyframes().map((k) => String(k.transform)));
  const uneven = turns.flat().filter((t) => { const m = /scale\(([^)]*)\)/.exec(t); if (!m) return false; const v = m[1]!.split(',').map(Number); return v.length === 2 && Math.abs(v[0]! - v[1]!) > 1e-6; });
  // The roster's pieces: their fill changes in one step.
  const roster = mine.filter((a) => inLayer(a) && props(a).includes('fill') && fx(a).target instanceof SVGPathElement && fx(a).getKeyframes().length >= 2 && !(fx(a).target as Element).closest('svg[aria-hidden] .grid-tile'))
    .map((a) => fx(a).getTiming().easing);
  const at = (t: number) => { mine.forEach((a) => { a.currentTime = t; }); return copies.map((c) => { const b = c.getBoundingClientRect(); return [b.x, b.y, b.right, b.bottom]; }); };
  const colours = copies.map(() => new Set<string>()), jumps: string[] = [];
  // A snap is a step much bigger than the steps either side of it (a fast move is smooth; a jump is not).
  let before = at(0), prev = at(1);
  for (let t = 2; t <= 660; t++) {
    const cur = at(t);
    cur.forEach((c, i) => {
      const step = Math.max(...c.map((v, j) => Math.abs(v - prev[i]![j]!))), was = Math.max(...prev[i]!.map((v, j) => Math.abs(v - before[i]![j]!)));
      if (step > 2 * was + 1.5) jumps.push(`ms ${t}, copy ${i}: ${step.toFixed(1)} px after ${was.toFixed(1)}`);
    });
    copies.forEach((c, i) => colours[i]!.add(getComputedStyle(c).backgroundColor));
    before = prev; prev = cur;
  }
  // Every colour a copy shows is one of its keyframe colours: none comes from passing between two.
  const between = copies.flatMap((c, i) => {
    const own = new Set(mine.filter((a) => fx(a).target === c).flatMap((a) => fx(a).getKeyframes().map((k) => k.backgroundColor as string)).filter(Boolean).map((v) => { const p = document.createElement('i'); p.style.backgroundColor = v; document.body.append(p); const s = getComputedStyle(p).backgroundColor; p.remove(); return s; }));
    return [...colours[i]!].filter((x) => !own.has(x)).map((x) => `copy ${i}: ${x}`);
  });
  mine.forEach((a) => a.play());
  return { copies: copies.length, timing, uneven, roster, jumps: jumps.slice(0, 8), between: between.slice(0, 8) };
}, name);

test('the way in: 36 copies move together, 186 to 526 ms, nothing jumps, colours in one step, content shrinks evenly', async ({ page }) => {
  await openSunday(page);
  const r = await scrub(page, 'Find them');
  console.log('way in', JSON.stringify(r));
  expect(r.copies).toBe(36);
  expect(r.timing).toEqual(['186-526']);
  expect(r.uneven).toEqual([]);
  expect(r.roster.length).toBe(HUNT.pieces.length);
  for (const e of r.roster) expect(e).toMatch(/^steps\(1/);
  expect(r.jumps).toEqual([]);
  expect(r.between).toEqual([]);
  await clean(page);
});

test('the way in from tiles still sliding: same timing, and nothing jumps in any frame', async ({ page }) => {
  await seen(page);
  // slideTo, with the slide caught as it starts and held at 80 ms, so a slow runner cannot let it end first.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(new Date(DAY).getTime() - 86_400_000));
  await openPage(page, '/');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.setFixedTime(new Date(DAY));
  await page.evaluate(() => {
    const w = window as unknown as { caught?: number }, was = new Set(document.getAnimations());
    const look = () => {
      const r = document.getAnimations().filter((a) => !was.has(a) && a.playState === 'running');
      if (r.length) { r.forEach((a) => { a.pause(); a.currentTime = 80; }); w.caught = r.length; } else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await lookAgain(page);
  await expect.poll(() => page.evaluate(() => (window as unknown as { caught?: number }).caught ?? 0)).toBeGreaterThan(0);
  await expect(button(page, 'Find them')).toBeVisible();
  const r = await scrub(page, 'Find them');
  console.log('way in mid-slide', JSON.stringify(r));
  expect(r.timing).toEqual(['186-526']);
  expect(r.jumps).toEqual([]);
  expect(r.between).toEqual([]);
  await clean(page);
});

test('the way out: 36 copies move together, 186 to 526 ms, nothing jumps, colours in one step, content shrinks evenly', async ({ page }) => {
  await toAll(page);
  const r = await scrub(page, 'Check');
  console.log('way out', JSON.stringify(r));
  expect(r.copies).toBe(36);
  expect(r.timing).toEqual(['186-526']);
  expect(r.uneven).toEqual([]);
  expect(r.jumps).toEqual([]);
  expect(r.between).toEqual([]);
  await expectScreen(page, 'sunday-found');
  await clean(page);
});

// ---- 1. Sundays: taps, Back and turns in each phase ----

const PHASES = [['before the copies set off', 60], ['while they move', 330], ['after they land', 570]] as const;

for (const [phase, ms] of PHASES) {
  test(`the way in, a tap on a closed square ${phase}: it opens, once, and nothing is left`, async ({ page }) => {
    const errors = watchErrors(page);
    await openSunday(page);
    await stamp(page);
    expect(await press(page, 'Find them')).toBe(1);
    const sq = decoys(HUNT)[2]!;
    await tapAt(page, cellSel(sq), ms);
    expect(await label(page, sq)).toMatch(/^open, \d/);
    await expect(page.locator('.play-note')).toContainText('One look');
    await clean(page);
    for (let i = 0; i < 36; i++) if (i !== sq && !HUNT.open.includes(i)) expect(await label(page, i)).toBe('closed');
    expect(errors).toEqual([]);
  });

  test(`the way in, Back ${phase}, then Forward: poster then hunt whole, nothing paused`, async ({ page }) => {
    await openSunday(page);
    await press(page, 'Find them');
    await page.waitForTimeout(ms);
    await page.goBack();
    await expectScreen(page, 'sunday-poster');
    await clean(page);
    await page.goForward();
    await expectScreen(page, 'sunday-start');
    await clean(page);
  });

  test(`the way in, the phone turned ${phase}: the hunt whole, and it takes a tap`, async ({ page }) => {
    await openSunday(page);
    await press(page, 'Find them');
    await page.waitForTimeout(ms);
    await page.setViewportSize({ width: 844, height: 390 });
    await clean(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await clean(page);
    const sq = decoys(HUNT)[3]!;
    await cell(page, sq).tap();
    expect(await label(page, sq)).toMatch(/^open/);
  });

  test(`the way out, a tap on Your posters ${phase}: the wall once`, async ({ page }) => {
    await toAll(page);
    await stamp(page);
    expect(await press(page, 'Check')).toBe(1);
    await tapAt(page, 'text=Your posters', ms);
    await expectScreen(page, 'wall');
    await clean(page);
    await page.waitForTimeout(500);
    await expectScreen(page, 'wall');
  });

  test(`the way out, Back ${phase}: the poster whole, then Forward the result whole`, async ({ page }) => {
    await toAll(page);
    await press(page, 'Check');
    await page.waitForTimeout(ms);
    await page.goBack();
    await expect(button(page, 'See result')).toBeVisible();
    await clean(page);
    await page.goForward();
    await expectScreen(page, 'sunday-found');
    await clean(page);
  });
}

test('a resumed hunt: a tap while the copies move wakes the piece tapped, and the earlier ones stay', async ({ page }) => {
  await openSunday(page);
  await toHuntSettled(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator(`.tray .slot:not([aria-disabled="true"])[aria-label^="${PIECE[HUNT.pieces[0]!]}"]`).first().tap();
  await cell(page, HUNT.at[0]!).tap();
  await settle(page);
  const placed = await label(page, HUNT.at[0]!);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await button(page, 'Poster').tap();
  await expectScreen(page, 'sunday-poster');
  await settle(page);
  await stamp(page);
  expect(await press(page, 'Find them')).toBe(1);
  await tapAt(page, cellSel(HUNT.at[1]!), 330);
  expect(await label(page, HUNT.at[1]!)).toMatch(/woken$/);
  expect(await label(page, HUNT.at[0]!)).toBe(placed);
  await clean(page);
});

// ---- 1. Find them mid-slide, then Back: the poster's slide must not stay paused ----

for (const wait of [40, 150, 300]) test(`Find them ${wait} ms into the poster's slide, then Back at once: the poster at rest, nothing paused`, async ({ page }) => {
  const errors = watchErrors(page);
  await seen(page);
  // Where the tiles rest, from a poster that never slid.
  await page.clock.setFixedTime(new Date(DAY));
  await openPage(page, '/');
  await expect(button(page, 'Find them')).toBeVisible();
  await settle(page);
  const tiles = () => page.evaluate(() => [...document.querySelectorAll('.poster-art .grid-tile')].map((t) => { const b = t.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map((v) => Math.round(v)); }));
  const rest = await tiles();
  await slideTo(page, DAY);
  await expect(button(page, 'Find them')).toBeVisible();
  await page.waitForTimeout(wait);
  await press(page, 'Find them');
  await page.goBack();
  await expectScreen(page, 'sunday-poster');
  await clean(page);
  expect(await tiles()).toEqual(rest);
  // And it still works.
  expect(await press(page, 'Find them')).toBe(1);
  await expectScreen(page, 'sunday-start');
  await clean(page);
  expect(errors).toEqual([]);
});

test('Find them mid-slide the first time (to the rules), then Back: the poster at rest, nothing paused', async ({ page }) => {
  const rest = await (async () => {
    await page.clock.setFixedTime(new Date(DAY));
    await openPage(page, '/');
    await expect(button(page, 'Find them')).toBeVisible();
    await settle(page);
    return page.evaluate(() => [...document.querySelectorAll('.poster-art .grid-tile')].map((t) => { const b = t.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map((v) => Math.round(v)); }));
  })();
  await page.evaluate(() => localStorage.clear());
  await slideTo(page, DAY);
  await expect(button(page, 'Find them')).toBeVisible();
  await page.waitForTimeout(100);
  await press(page, 'Find them');
  await expectScreen(page, 'sunday-rules');
  await page.goBack();
  await expectScreen(page, 'sunday-poster');
  await clean(page);
  expect(await page.evaluate(() => [...document.querySelectorAll('.poster-art .grid-tile')].map((t) => { const b = t.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map((v) => Math.round(v)); }))).toEqual(rest);
});

test('Find them mid-slide, then Back in the middle of the way in, then Find them again: one Land, the hunt whole', async ({ page }) => {
  await seen(page);
  await slideTo(page, DAY);
  await expect(button(page, 'Find them')).toBeVisible();
  await page.waitForTimeout(100);
  await press(page, 'Find them');
  await page.waitForTimeout(250);
  await page.goBack();
  await expectScreen(page, 'sunday-poster');
  await clean(page);
  await settle(page);
  expect(await press(page, 'Find them')).toBe(1);
  await expectScreen(page, 'sunday-start');
  await clean(page);
});

// ---- 2. Filled buttons arrive in one step: a tap on one while it arrives counts ----

async function toWon(page: Page) {
  await resume(page, GAMES.win, undefined, 'no-preference');
  await page.waitForTimeout(900);
  await stamp(page);
  await move(page, GAMES.win.last);
}
async function toLost(page: Page) {
  await resume(page, GAMES.lose, undefined, 'no-preference');
  await page.waitForTimeout(900);
  await stamp(page);
  await move(page, GAMES.lose.last);
}

for (const ms of [120, 420]) {
  test(`win: a tap on Dare a friend ${ms} ms into Land counts, and every button is whole`, async ({ page }) => {
    await toWon(page);
    const d = await tapAt(page, 'text=Dare a friend', ms);
    expect(d.during).toBe(true);
    await expect(page.getByRole('dialog', { name: 'Dare a friend' })).toBeVisible();
    await expect(page.locator(LAYER)).toHaveCount(0);
    await expect.poll(() => running(page), { timeout: 3000 }).toBe(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Dare a friend' })).toBeHidden();
    await clean(page);
  });

  test(`loss: a tap on New deal ${ms} ms into Land counts, and every button is whole`, async ({ page }) => {
    await toLost(page);
    const d = await tapAt(page, 'text=New deal', ms + 240); // its words set off at 544
    expect(d.during).toBe(true);
    await expect(page.locator('html')).not.toHaveAttribute('data-screen', 'beat-lost');
    console.log('after New deal:', await screen(page));
    await clean(page);
  });

  test(`Sunday in, a resumed hunt with all placed: a tap on Check ${ms} ms into Land checks it`, async ({ page }) => {
    await toAll(page);
    await button(page, 'Poster').tap();
    await expectScreen(page, 'sunday-poster');
    await settle(page);
    await stamp(page);
    expect(await press(page, 'Find them')).toBe(1);
    await expectScreen(page, 'sunday-all');
    const d = await tapAt(page, 'text=Check', ms);
    expect(d.during).toBe(true);
    await expectScreen(page, 'sunday-found');
    await clean(page);
  });

  test(`Sunday out: a tap on Share ${ms} ms into Land counts, and every button is whole`, async ({ page }) => {
    await toAll(page);
    await page.evaluate(() => {
      const w = window as unknown as { shared: number };
      w.shared = 0;
      Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { w.shared++; } });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { w.shared++; }, write: async () => { w.shared++; } } });
    });
    await stamp(page);
    expect(await press(page, 'Check')).toBe(1);
    const d = await tapAt(page, 'text=Share', ms + 140); // its words set off at 440
    expect(d.during).toBe(true);
    await expect.poll(() => page.evaluate(() => (window as unknown as { shared: number }).shared + (document.documentElement.dataset.screen === 'sunday-found' ? 0 : 1)), { timeout: 3000 }).toBeGreaterThan(0);
    console.log('after Share:', await screen(page));
    await clean(page);
  });
}

// Poster to board: the arriving buttons are not filled, but they come in with the words. A tap on one counts.
const BOARDS: [string, (page: Page) => Promise<void>, string][] = [
  ['Daily', async (page) => {
    await page.clock.setFixedTime(new Date('2027-01-04T12:00:00'));
    await openPage(page, '/');
    await expect(solveIt(page)).toBeVisible();
    await page.waitForTimeout(500);
    await stamp(page);
    expect(await press(page, 'Solve it')).toBe(WANT);
  }, 'Poster'],
  ['Beat', async (page) => {
    await page.clock.setFixedTime(new Date(DATE));
    await openPage(page, '/');
    await btn(page, 'Beat').tap();
    await page.waitForTimeout(600);
    await stamp(page);
    expect(await press(page, (await page.locator('.actions .btn-main').textContent())!.trim())).toBe(WANT);
  }, 'Poster'],
  ['Run', async (page) => {
    await start(page, null, 'no-preference');
    await btn(page, 'Run').tap();
    await pause(page);
    await stamp(page);
    await btn(page, PLAY).tap();
  }, 'Leave for now'],
  ['dare', async (page) => {
    await page.clock.setFixedTime(new Date(DATE));
    await openPage(page, linkOf(GAMES.win, 24, 'Sam'));
    await page.waitForTimeout(500);
    await stamp(page);
    expect(await press(page, 'Take the dare')).toBe(WANT);
  }, 'Poster'],
];
for (const [what, go, name] of BOARDS) test(`${what}: a tap on ${name} while it arrives counts, and every button is whole`, async ({ page }) => {
  const errors = watchErrors(page);
  await go(page);
  const board = await screen(page);
  const d = await tapAt(page, `text=${name}`, 450);
  expect(d.during).toBe(true);
  await expect(page.locator('html')).not.toHaveAttribute('data-screen', board!);
  console.log(`${what}: ${board} -> ${await screen(page)}`);
  await clean(page);
  expect(errors).toEqual([]);
});

// ---- 2. Ended early, or played out: no button is left see-through or hidden ----

const ENDS: [string, (page: Page) => Promise<void>][] = [
  ['Daily', BOARDS[0]![1]], ['Beat', BOARDS[1]![1]], ['Run', BOARDS[2]![1]], ['dare', BOARDS[3]![1]],
  ['win', toWon], ['loss', toLost],
  ['Sunday in', async (page) => { await openSunday(page); await stamp(page); expect(await press(page, 'Find them')).toBe(WANT); }],
  ['Sunday out', async (page) => { await toAll(page); await stamp(page); expect(await press(page, 'Check')).toBe(WANT); }],
];
for (const [what, go] of ENDS) {
  for (const how of ['played out', 'a tap on nothing', 'a key', 'Back and Forward', 'the phone turned'] as const) test(`${what}, ${how}: every button whole, nothing paused`, async ({ page }) => {
    await go(page);
    if (how !== 'played out') {
      const c = await centreAt(page, 'body', what === 'loss' ? 600 : 250);
      if (how === 'a tap on nothing') await page.touchscreen.tap(2, 2 + 0 * c.y); // the top left corner holds nothing
      if (how === 'a key') await page.keyboard.press('Shift');
      if (how === 'Back and Forward') { await page.goBack(); await clean(page); await page.goForward(); }
      if (how === 'the phone turned') { await page.setViewportSize({ width: 844, height: 390 }); await clean(page); await page.setViewportSize({ width: 390, height: 844 }); }
    }
    await clean(page);
  });
}

// ---- 2. Reduced motion: still plain everywhere ----

for (const [what, go] of ENDS) test(`${what} with reduced motion: no layer and no animation on any button`, async ({ page }) => {
  // The setups switch motion on for themselves: keep it off.
  const real = page.emulateMedia.bind(page);
  (page as unknown as { emulateMedia: Page['emulateMedia'] }).emulateMedia = async () => { await real({ reducedMotion: 'reduce' }); };
  await real({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const w = window as unknown as { anims: string[] };
    w.anims = [];
    const look = () => {
      if (document.querySelector('#app > div[aria-hidden]')) w.anims.push('layer');
      for (const a of document.getAnimations()) { const t = (a.effect as KeyframeEffect).target as Element; if (t.closest('button') || t.querySelector('button')) w.anims.push(`${t.tagName}.${t.getAttribute('class')}`); }
    };
    addEventListener('DOMContentLoaded', () => new MutationObserver(look).observe(document, { childList: true, subtree: true, attributes: true }));
  });
  WANT = 0;
  try { await go(page); } finally { WANT = 1; }
  await page.waitForTimeout(400);
  expect([...new Set(await page.evaluate(() => (window as unknown as { anims: string[] }).anims))]).toEqual([]);
  await clean(page);
});
