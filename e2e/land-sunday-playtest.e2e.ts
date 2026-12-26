import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, lookAgain, openPage, reloadPage, slideTo, watchErrors } from './helpers';
import { btn, DATE } from './beat';
import { button, cell, decoys, hunts, label, PIECE, saved, settle, sundayDate, tray } from './hunt';

// Playtest of Land on Sundays (MERGE.md step 5): poster to hunt (turnTiles in) and solved hunt to result (turnTiles
// out). Motion is on in all of these unless a test says otherwise.

const WEEK = 1, HUNT = hunts[WEEK]!; // Sunday 10 January 2027
const DAY = `${sundayDate(WEEK)}T12:00:00`;
const layers = (page: Page) => page.locator('#app > div[aria-hidden]').count();
const running = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
const SEEN = { v: 1, seen: { rules: true, help: true } };

async function openSunday(page: Page, store: object | null = SEEN, iso = DAY) {
  if (store) await page.addInitScript((s) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', s); }, JSON.stringify(store));
  await page.clock.setFixedTime(new Date(iso));
  await openPage(page, '/');
  await expect(button(page, 'Find them').or(button(page, 'See result'))).toBeVisible();
  await settle(page);
}
/** Clicks a button by its text and says, in the same task, how many layers there are and how long the new animations run. */
function press(page: Page, name: string): Promise<{ ms: number; layer: number }> {
  return page.evaluate((name) => {
    const before = new Set(document.getAnimations());
    [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === name)!.click();
    const mine = document.getAnimations().filter((a) => !before.has(a));
    return { ms: Math.max(0, ...mine.map((a) => Number(a.effect!.getComputedTiming().endTime))), layer: document.querySelectorAll('#app > div[aria-hidden]').length };
  }, name);
}
/** Things on screen that are hidden, see-through or still moving once everything has settled. */
const leftOdd = (page: Page, sel: string) => page.evaluate((sel) => [...document.querySelectorAll(sel)].flatMap((e) => {
  const name = `${e.tagName}${e.getAttribute('class') ? '.' + e.getAttribute('class') : ''}${e.closest('[aria-label]') ? ' in ' + e.closest('[aria-label]')!.getAttribute('aria-label') : ''}`;
  if (e.getAnimations().length) return [`${name}: animating`];
  if (e.closest('.tray .slot[aria-disabled="true"]')) return []; // woken or placed: dimmed by design
  for (let n: Element | null = e; n && n !== document.documentElement; n = n.parentElement) {
    const s = getComputedStyle(n), at = n === e ? '' : ` (on ${n.tagName}.${n.getAttribute('class')})`;
    if (Number(s.opacity) < 0.99) return [`${name}: opacity ${s.opacity}${at}`];
    if (s.visibility !== 'visible') return [`${name}: ${s.visibility}${at}`];
  }
  return [];
}), sel);
const HUNT_PARTS = '.hunt-board > *, .hunt-board > * *, .tray .slot, .tray path, .play-title, .play-note, .actions, .hunt-figure';
const RESULT_PARTS = '.grid-tile, .grid-tile *, .date-row, .result-note, .actions, .headline';
const POSTER_PARTS = '.grid-tile, .grid-tile *, .actions, h1';
async function settled(page: Page, parts: string) {
  await expect.poll(() => layers(page), { timeout: 3000 }).toBe(0);
  await expect.poll(() => running(page), { timeout: 3000 }).toBe(0);
  expect(await leftOdd(page, parts)).toEqual([]);
}
/** Places the hunt's pieces on their true squares, with reduced motion so nothing waits. */
async function placeAll(page: Page, from = 0) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (let j = from; j < HUNT.pieces.length; j++) {
    const kind = HUNT.pieces[j]!, sq = HUNT.at[j]!;
    if (!/^closed$/.test(await label(page, sq))) continue; // woken or placed already
    await page.locator(`.tray .slot:not([aria-disabled="true"])[aria-label^="${PIECE[kind]}"]`).first().tap();
    await cell(page, sq).tap();
    await settle(page);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}
async function toHunt(page: Page) {
  expect((await press(page, 'Find them')).layer).toBe(1);
  await expectScreen(page, 'sunday-start');
  await settled(page, HUNT_PARTS);
}

// ---- The way in ----

test('a tap on a closed square during the way in opens that square on the real hunt, once', async ({ page }) => {
  const errors = watchErrors(page);
  await openSunday(page);
  await press(page, 'Find them');
  await page.waitForTimeout(250);
  expect(await layers(page)).toBe(1);
  const closed = decoys(HUNT)[0]!;
  await cell(page, closed).tap();
  expect(await layers(page)).toBe(0);
  expect(await label(page, closed)).toMatch(/^open, \d/);
  await expect(page.locator('.play-note')).toContainText('One look');
  await settled(page, HUNT_PARTS);
  expect(errors).toEqual([]);
});

test('a tap on a hiding square during the way in wakes that piece', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them');
  await page.waitForTimeout(120);
  await cell(page, HUNT.at[0]!).tap();
  expect(await layers(page)).toBe(0);
  expect(await label(page, HUNT.at[0]!)).toMatch(/woken$/);
  await settled(page, HUNT_PARTS);
});

test('a tap on a tray piece during the way in picks it up', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them');
  await page.waitForTimeout(200);
  await tray(page).first().tap();
  expect(await layers(page)).toBe(0);
  await expect(tray(page).first()).toHaveAttribute('aria-pressed', 'true');
  await settled(page, HUNT_PARTS);
});

test('two quick taps on Find them give one change and open nothing', async ({ page }) => {
  await openSunday(page);
  const box = (await button(page, 'Find them').boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(60);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expectScreen(page, 'sunday-start');
  await settled(page, HUNT_PARTS);
  expect(await page.evaluate(() => history.length)).toBe(3); // about:blank, the poster, the hunt
  for (let i = 0; i < 36; i++) if (!HUNT.open.includes(i)) expect(await label(page, i)).toBe('closed');
});

test('Back in the middle of the way in, then Forward: the hunt whole, no layer', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them');
  await page.waitForTimeout(200);
  await page.goBack();
  await expectScreen(page, 'sunday-poster');
  await settled(page, POSTER_PARTS);
  await page.goForward();
  await expectScreen(page, 'sunday-start');
  await settled(page, HUNT_PARTS);
});

test('a reload in the middle of the way in: the hunt whole, no layer', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them');
  await page.waitForTimeout(200);
  await reloadPage(page);
  await expect(page.locator('h1').first()).toBeVisible();
  await settled(page, (await page.evaluate(() => document.documentElement.dataset.screen)) === 'sunday-start' ? HUNT_PARTS : POSTER_PARTS);
});

test('Find them while the poster tiles are still sliding in: the hunt whole, no layer', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript((s) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', s); }, JSON.stringify(SEEN));
  await slideTo(page, DAY);
  await expect(button(page, 'Find them')).toBeVisible();
  await page.waitForTimeout(80);
  expect(await running(page)).toBeGreaterThan(0); // still sliding
  await press(page, 'Find them');
  await expectScreen(page, 'sunday-start');
  await settled(page, HUNT_PARTS);
  expect(errors).toEqual([]);
});

test('Find them pressed at every moment of the tiles sliding in leaves no layer', async ({ page }) => {
  await page.addInitScript((s) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', s); }, JSON.stringify(SEEN));
  for (const wait of [0, 150, 300, 500]) {
    await slideTo(page, DAY);
    await expect(button(page, 'Find them')).toBeVisible();
    await page.waitForTimeout(wait);
    await press(page, 'Find them');
    await expectScreen(page, 'sunday-start');
    await settled(page, HUNT_PARTS);
    await page.evaluate(() => localStorage.setItem('motley', JSON.stringify({ v: 1, seen: { rules: true, help: true } })));
  }
});

test('the first time: poster, rules, hunt, all plain, focus on the rules and the hunt', async ({ page }) => {
  await openSunday(page, null);
  expect(await press(page, 'Find them')).toEqual({ ms: 0, layer: 0 });
  await expectScreen(page, 'sunday-rules');
  await settle(page);
  expect(await press(page, 'Got it')).toEqual({ ms: 0, layer: 0 });
  await expectScreen(page, 'sunday-start');
  await settled(page, HUNT_PARTS);
  // Back to the poster and Find them again: rules are seen now, so this time it lands.
  await button(page, 'Poster').tap();
  await expectScreen(page, 'sunday-poster');
  await settle(page);
  expect((await press(page, 'Find them')).layer).toBe(1);
  await settled(page, HUNT_PARTS);
});

test('a resumed hunt: placed and woken pieces show on the hunt after the way in, tray right', async ({ page }) => {
  await openSunday(page);
  await toHunt(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await cell(page, HUNT.at[0]!).tap(); // woken
  await settle(page);
  await page.locator('.tray .slot:not([aria-disabled="true"])').first().tap();
  await cell(page, HUNT.at[1]!).tap(); // placed
  await settle(page);
  await cell(page, decoys(HUNT)[0]!).tap(); // a look
  await settle(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const before = await page.evaluate(() => [...document.querySelectorAll('.hunt-board > *')].map((e) => e.getAttribute('aria-label')));
  const slots = await page.locator('.tray .slot').count();
  await reloadPage(page);
  await expect(button(page, 'Find them')).toBeVisible();
  await settle(page);
  expect((await press(page, 'Find them')).layer).toBe(1);
  await settled(page, HUNT_PARTS);
  expect(await page.evaluate(() => [...document.querySelectorAll('.hunt-board > *')].map((e) => e.getAttribute('aria-label')))).toEqual(before);
  expect(await page.locator('.tray .slot').count()).toBe(slots);
});

test('during the way in of a resumed hunt, no frame shows a placed or woken piece before the squares land', async ({ page }) => {
  await openSunday(page);
  await toHunt(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await cell(page, HUNT.at[0]!).tap();
  await settle(page);
  await button(page, 'Poster').tap();
  await expectScreen(page, 'sunday-poster');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await settle(page);
  // At 200 ms nothing on the real board may be seen: no square, no piece.
  const shown = await page.evaluate(() => {
    const before = new Set(document.getAnimations());
    [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === 'Find them')!.click();
    const mine = document.getAnimations().filter((a) => !before.has(a));
    mine.forEach((a) => { a.pause(); a.currentTime = 200; });
    return [...document.querySelectorAll('.hunt-board > *, .hunt-board > * *')].filter((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width) return false;
      for (let n: Element | null = e; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.visibility === 'hidden' || Number(s.opacity) < 0.05) return false; }
      return true;
    }).map((e) => e.getAttribute('aria-label') ?? e.tagName);
  });
  expect(shown).toEqual([]);
});

test('reduced motion: both ways plain, no animation at all', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSunday(page);
  expect(await press(page, 'Find them')).toEqual({ ms: 0, layer: 0 });
  await placeAll(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await press(page, 'Check')).toEqual({ ms: 0, layer: 0 });
  await expectScreen(page, 'sunday-found');
  expect(await running(page)).toBe(0);
});

// ---- The way out ----

async function toAll(page: Page) {
  await openSunday(page);
  await toHunt(page);
  await placeAll(page);
  await expectScreen(page, 'sunday-all');
  await settle(page);
}

test('Back in the middle of the way out: the poster with See result, whole', async ({ page }) => {
  await toAll(page);
  expect((await press(page, 'Check')).layer).toBe(1);
  await page.waitForTimeout(200);
  await page.goBack();
  await expect(button(page, 'See result')).toBeVisible();
  await settled(page, POSTER_PARTS);
  await page.goForward();
  await expect(page.locator('html')).toHaveAttribute('data-screen', /sunday-(found|back|poster)/);
  await settled(page, RESULT_PARTS);
});

test('a tap on Your posters during the way out opens the wall once, whole', async ({ page }) => {
  await toAll(page);
  await press(page, 'Check');
  await page.waitForTimeout(150);
  await button(page, 'Your posters').tap();
  await expectScreen(page, 'wall');
  expect(await layers(page)).toBe(0);
  await expect.poll(() => running(page), { timeout: 3000 }).toBe(0);
  await page.waitForTimeout(700);
  await expectScreen(page, 'wall');
  await page.goBack();
  await expectScreen(page, 'sunday-found');
  await settled(page, RESULT_PARTS);
});

test('a key during the way out ends it', async ({ page }) => {
  await toAll(page);
  await press(page, 'Check');
  await page.waitForTimeout(100);
  await page.keyboard.press('Tab');
  expect(await layers(page)).toBe(0);
  await settled(page, RESULT_PARTS);
});

test('two quick taps on Check give one result', async ({ page }) => {
  await toAll(page);
  const box = (await button(page, 'Check').boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(60);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expectScreen(page, 'sunday-found');
  await settled(page, RESULT_PARTS);
  expect((await saved(page, WEEK))!.solved).toBe(true);
});

test('a reload in the middle of the way out: the result, whole', async ({ page }) => {
  await toAll(page);
  await press(page, 'Check');
  await page.waitForTimeout(200);
  await reloadPage(page);
  await expect(page.locator('h1').first()).toBeVisible();
  const s = await page.evaluate(() => document.documentElement.dataset.screen);
  await settled(page, s === 'sunday-found' ? RESULT_PARTS : POSTER_PARTS);
});

test('turning the phone during the way out ends it and leaves the result whole', async ({ page }) => {
  await toAll(page);
  await press(page, 'Check');
  await page.waitForTimeout(150);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => layers(page)).toBe(0);
  await settled(page, RESULT_PARTS);
  await page.setViewportSize({ width: 390, height: 844 });
  await settled(page, RESULT_PARTS);
});

test('turning the phone twice during the way in, then back: the hunt whole and it takes a tap', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them');
  await page.waitForTimeout(100);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(50);
  await page.setViewportSize({ width: 390, height: 844 });
  await settled(page, HUNT_PARTS);
  const closed = decoys(HUNT)[1]!;
  await cell(page, closed).tap();
  expect(await label(page, closed)).toMatch(/^open/);
});

test('wrong guesses stay on the hunt, plainly; then the right one lands', async ({ page }) => {
  await openSunday(page);
  await toHunt(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const d = decoys(HUNT);
  for (let j = 0; j < HUNT.pieces.length; j++) {
    await page.locator(`.tray .slot:not([aria-disabled="true"])[aria-label^="${PIECE[HUNT.pieces[j]!]}"]`).first().tap();
    await cell(page, d[j]!).tap();
    await settle(page);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await press(page, 'Check')).toEqual({ ms: expect.any(Number), layer: 0 });
  await expectScreen(page, 'sunday-wrong');
  await settled(page, HUNT_PARTS);
  // Move each decoy to its true square: tap the piece, then the square.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (let j = 0; j < HUNT.pieces.length; j++) {
    await cell(page, d[j]!).tap();
    await cell(page, HUNT.at[j]!).tap();
    await settle(page);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expectScreen(page, 'sunday-all');
  expect((await press(page, 'Check')).layer).toBe(1);
  await expectScreen(page, /sunday-(found|over-par)/);
  await settled(page, RESULT_PARTS);
});

test('over par lands too, and leaves the result whole', async ({ page }) => {
  await openSunday(page);
  await toHunt(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const i of decoys(HUNT).slice(0, HUNT.par + 2)) { await cell(page, i).tap(); }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await placeAll(page);
  await settle(page);
  expect((await press(page, 'Check')).layer).toBe(1);
  await expectScreen(page, 'sunday-over-par');
  await expect(page.locator('.solved-title')).toBeFocused();
  await settled(page, RESULT_PARTS);
});

test('a solved day: the poster says See result, and it is a plain change', async ({ page }) => {
  await toAll(page);
  await press(page, 'Check');
  await settled(page, RESULT_PARTS);
  await reloadPage(page);
  await expect(button(page, 'See result')).toBeVisible();
  await settle(page);
  expect(await press(page, 'See result')).toEqual({ ms: 0, layer: 0 });
  await expectScreen(page, 'sunday-found');
  await settled(page, RESULT_PARTS);
});

test('solved in another tab: this tab changes to the result plainly', async ({ page, context }) => {
  await toAll(page);
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date(DAY));
  await openPage(other, '/');
  await settle(other);
  expect((await press(other, 'Find them')).layer).toBe(1);
  await settled(other, HUNT_PARTS);
  await settle(page);
  await press(page, 'Check');
  await expectScreen(page, 'sunday-found');
  await expectScreen(other, 'sunday-found');
  expect(await layers(other)).toBe(0);
  expect(await running(other)).toBe(0);
  await settled(other, RESULT_PARTS);
});

test('solved in another tab while this one is on the poster: no Land, See result plain', async ({ page, context }) => {
  await openSunday(page);
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date(DAY));
  await openPage(other, '/');
  await settle(other);
  await press(other, 'Find them');
  await settled(other, HUNT_PARTS);
  await placeAll(other);
  await settle(other);
  await press(other, 'Check');
  await expectScreen(other, 'sunday-found');
  await lookAgain(page);
  await expect(button(page, 'See result')).toBeVisible();
  await settle(page);
  expect(await press(page, 'See result')).toEqual({ ms: 0, layer: 0 });
});

test('solved in another tab while this one is in the middle of Land in: nothing left', async ({ page, context }) => {
  await toAll(page);
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date(DAY));
  await openPage(other, '/');
  await settle(other);
  await press(other, 'Find them'); // the other tab is in the middle of its way in
  await press(page, 'Check');
  await expectScreen(other, /sunday-(found|start|all)/);
  await expect.poll(() => layers(other)).toBe(0);
  await expect.poll(() => running(other)).toBe(0);
  const s = await other.evaluate(() => document.documentElement.dataset.screen);
  await settled(other, s === 'sunday-found' ? RESULT_PARTS : HUNT_PARTS);
});

// ---- Focus, announcements, sound ----

const listen = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { said: [number, string][] };
  w.said = [];
  new MutationObserver(() => { for (const e of document.querySelectorAll('[aria-live]')) if (e.textContent && w.said.at(-1)?.[1] !== e.textContent) w.said.push([performance.now(), e.textContent]); })
    .observe(document, { childList: true, subtree: true, characterData: true });
});
const saidSince = (page: Page, t0: number) => page.evaluate((t0) => (window as unknown as { said: [number, string][] }).said.filter(([t]) => t >= t0).map(([t, s]) => [Math.round(t - t0), s] as const), t0);

test('focus and announcements come at the change of screen, both ways', async ({ page }) => {
  await listen(page);
  await openSunday(page);
  let t0 = await page.evaluate(() => performance.now());
  const inFocus = await page.evaluate(() => {
    [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === 'Find them')!.click();
    return document.activeElement?.className;
  });
  expect(inFocus).toContain('play-title');
  await page.waitForTimeout(900);
  for (const [t] of await saidSince(page, t0)) expect(t).toBeLessThan(200);
  await placeAll(page);
  await settle(page);
  t0 = await page.evaluate(() => performance.now());
  const outFocus = await page.evaluate(() => {
    [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === 'Check')!.click();
    return document.activeElement?.className;
  });
  expect(outFocus).toContain('solved-title');
  await page.waitForTimeout(900);
  for (const [t] of await saidSince(page, t0)) expect(t).toBeLessThan(200);
});

const notes = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { starts: number[] }, Real = AudioContext;
  w.starts = [];
  window.AudioContext = class extends Real {
    override createOscillator() { const n = super.createOscillator(), s = n.start.bind(n); n.start = (...a: number[]) => { w.starts.push(performance.now()); s(...a); }; return n; }
    override createBufferSource() { const n = super.createBufferSource(), s = n.start.bind(n); n.start = (...a: number[]) => { w.starts.push(performance.now()); s(...a); }; return n; }
  };
});
const startsIn = (page: Page, from: number, to: number) => page.evaluate(([from, to]) => (window as unknown as { starts: number[] }).starts.filter((t) => t >= from && t < to).map((t) => Math.round(t - from)), [from, to] as const);
const now = (page: Page) => page.evaluate(() => performance.now());
const speaker = (page: Page) => page.getByRole('button', { name: /^Sound: / });

async function soundName(page: Page) { return (await speaker(page).getAttribute('aria-label')) ?? ''; }
async function setSound(page: Page, want: RegExp) {
  for (let i = 0; i < 4 && !want.test(await soundName(page)); i++) { await speaker(page).tap(); await settle(page); }
  expect(await soundName(page)).toMatch(want);
}

test('Sounds: one place at about 470 ms on the way in; nothing new on the way out compared with a plain one', async ({ page }) => {
  await notes(page);
  await openSunday(page);
  await setSound(page, /sounds on/);
  const t0 = await now(page);
  await button(page, 'Find them').tap();
  await page.waitForTimeout(900);
  const inn = await startsIn(page, t0, t0 + 900);
  console.log('way in notes', inn);
  const tap = inn[0]!, late = inn.filter((t) => t - tap > 200);
  expect(late.length).toBeGreaterThan(0);
  expect(Math.max(...late) - Math.min(...late), 'one place, not several: its notes start together').toBeLessThan(30);
  expect(late[0]! - tap).toBeGreaterThan(400);
  expect(late[0]! - tap).toBeLessThan(540);
  await placeAll(page);
  await settle(page);
  const t1 = await now(page);
  await button(page, 'Check').tap();
  await page.waitForTimeout(1200);
  const out = await startsIn(page, t1, t1 + 1200);
  console.log('way out notes', out);
  expect(out.filter((t) => t > 250 && t < 900).length).toBe(0); // no place in the way out
});

test('Sounds off: the way in makes no sound at all', async ({ page }) => {
  await notes(page);
  await openSunday(page);
  await setSound(page, /Sound: off/);
  const t0 = await now(page);
  await button(page, 'Find them').tap();
  await page.waitForTimeout(900);
  expect(await startsIn(page, t0, t0 + 900)).toEqual([]);
});

test('Sounds: a tap on a square that ends the way in gives no place after it', async ({ page }) => {
  await notes(page);
  await openSunday(page);
  await setSound(page, /sounds on/);
  await button(page, 'Find them').tap();
  await page.waitForTimeout(200);
  await cell(page, decoys(HUNT)[0]!).tap();
  const t = await now(page);
  await page.waitForTimeout(700);
  expect(await startsIn(page, t + 120, t + 700)).toEqual([]);
});

// ---- Storage and the date ----

for (const [kind, setup] of Object.entries({
  blocked: () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } }); },
  full: () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; },
})) {
  test(`storage ${kind}: rules plain, then both Lands, nothing left`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(setup);
    await openSunday(page, null);
    expect(await press(page, 'Find them')).toEqual({ ms: 0, layer: 0 });
    await settle(page);
    await press(page, 'Got it');
    await expectScreen(page, 'sunday-start');
    await button(page, 'Poster').tap();
    await settle(page);
    expect((await press(page, 'Find them')).layer).toBe(1);
    await settled(page, HUNT_PARTS);
    await placeAll(page);
    await settle(page);
    expect((await press(page, 'Check')).layer).toBe(1);
    await expectScreen(page, 'sunday-found');
    await settled(page, RESULT_PARTS);
    expect(errors).toEqual([]);
  });
}

test('midnight during the way in: the hunt whole, no layer, and it still counts for Sunday', async ({ page }) => {
  await openSunday(page, SEEN, `${sundayDate(WEEK)}T23:59:59`);
  await press(page, 'Find them');
  await page.waitForTimeout(150);
  await page.clock.setFixedTime(new Date(new Date(`${sundayDate(WEEK)}T23:59:59`).getTime() + 2000));
  await lookAgain(page);
  await expect.poll(() => layers(page)).toBe(0);
  const s = await page.evaluate(() => document.documentElement.dataset.screen);
  expect(s).toBe('sunday-start'); // the hunt stays; it was started on its date
  await settled(page, HUNT_PARTS);
  const closed = decoys(HUNT)[0]!;
  await cell(page, closed).tap();
  expect(await label(page, closed)).toMatch(/^open, \d/);
  expect((await saved(page, WEEK))!.hunt.open).toEqual([closed]); // saved for the Sunday
});

test('midnight during the way out: the result for Sunday, whole', async ({ page }) => {
  await openSunday(page, SEEN, `${sundayDate(WEEK)}T23:59:00`);
  await toHunt(page);
  await placeAll(page);
  await settle(page);
  await press(page, 'Check');
  await page.waitForTimeout(150);
  await page.clock.setFixedTime(new Date(`${sundayDate(WEEK + 1).slice(0, 8)}${String(Number(sundayDate(WEEK).slice(8)) + 1).padStart(2, '0')}T00:00:30`));
  await lookAgain(page);
  await expect.poll(() => layers(page)).toBe(0);
  await expectScreen(page, 'sunday-found');
  await settled(page, RESULT_PARTS);
  expect((await saved(page, WEEK))!.solved).toBe(true);
});

// ---- Small phone, big text, keyboard ----

test('320 px wide with text at 200%: both ways leave nothing behind and squares take taps', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '200%'; }));
  await openSunday(page);
  await button(page, 'Find them').scrollIntoViewIfNeeded();
  await settle(page);
  expect((await press(page, 'Find them')).layer).toBe(1);
  await settled(page, HUNT_PARTS);
  await placeAll(page);
  await settle(page);
  await button(page, 'Check').scrollIntoViewIfNeeded();
  await settle(page);
  expect((await press(page, 'Check')).layer).toBe(1);
  await settled(page, RESULT_PARTS);
});

test('the whole Sunday by keyboard with Land on', async ({ page }) => {
  await openSunday(page);
  await button(page, 'Find them').focus();
  await page.keyboard.press('Enter');
  await expectScreen(page, 'sunday-start');
  expect(await layers(page)).toBe(1);
  // Enter on each tray piece, then on its square.
  for (let j = 0; j < HUNT.pieces.length; j++) {
    await page.locator(`.tray .slot:not([aria-disabled="true"])[aria-label^="${PIECE[HUNT.pieces[j]!]}"]`).first().focus();
    await page.keyboard.press('Enter');
    await cell(page, HUNT.at[j]!).focus();
    await page.keyboard.press('Enter');
    await settle(page);
  }
  await expectScreen(page, 'sunday-all');
  await settled(page, HUNT_PARTS);
  await button(page, 'Check').focus();
  await page.keyboard.press('Enter');
  await expectScreen(page, 'sunday-found');
  await expect(page.locator('.solved-title')).toBeFocused();
  await settled(page, RESULT_PARTS);
  await expect(headline(page)).toBeVisible();
});

test('Sounds: Back or a turn of the phone during the way in gives no place after it', async ({ page }) => {
  await notes(page);
  await openSunday(page);
  await setSound(page, /sounds on/);
  await button(page, 'Find them').tap();
  await page.waitForTimeout(150);
  await page.goBack();
  let t = await now(page);
  await page.waitForTimeout(700);
  expect(await startsIn(page, t + 50, t + 700), 'after Back').toEqual([]);
  await expectScreen(page, 'sunday-poster');
  await settle(page);
  await button(page, 'Find them').tap();
  await page.waitForTimeout(150);
  await page.setViewportSize({ width: 844, height: 390 });
  t = await now(page);
  await page.waitForTimeout(700);
  expect(await startsIn(page, t + 50, t + 700), 'after a turn').toEqual([]);
});

test('Poster during the way in, then Find them again: one Land, the hunt whole', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them');
  await page.waitForTimeout(150);
  await button(page, 'Poster').tap();
  await expectScreen(page, 'sunday-poster');
  expect(await layers(page)).toBe(0);
  await settled(page, POSTER_PARTS);
  await settle(page);
  expect((await press(page, 'Find them')).layer).toBe(1);
  await settled(page, HUNT_PARTS);
});

test('the speaker during the way in changes the sound once and ends it', async ({ page }) => {
  await openSunday(page);
  const was = await soundName(page);
  await press(page, 'Find them');
  await page.waitForTimeout(150);
  await speaker(page).tap();
  expect(await layers(page)).toBe(0);
  await page.waitForTimeout(500);
  const now = await soundName(page);
  expect(now).not.toBe(was);
  await speaker(page).tap(); // and the next tap goes on to the next one, not back
  await settle(page);
  expect([was, now]).not.toContain(await soundName(page));
  await settled(page, HUNT_PARTS);
});

// Pressing Find them while the poster's tiles are still sliding in should start from where they are drawn. Daily does.
test('Find them mid-slide: the first frame shows the tiles where they were, not snapped to rest', async ({ page }) => {
  await page.addInitScript((s) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', s); }, JSON.stringify(SEEN));
  await slideTo(page, DAY);
  await expect(button(page, 'Find them')).toBeVisible();
  await page.waitForTimeout(120);
  const grid = await page.evaluate(() => { document.getAnimations().forEach((a) => a.pause()); const r = document.querySelector('.grid-tile')!.closest('svg')!.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
  const before = (await page.screenshot()).toString('base64');
  await page.evaluate(() => {
    const was = new Set(document.getAnimations());
    [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === 'Find them')!.click();
    document.getAnimations().filter((a) => !was.has(a)).forEach((a) => { a.pause(); a.currentTime = 0; });
  });
  await page.waitForTimeout(50);
  const first = (await page.screenshot()).toString('base64');
  const changed = await page.evaluate(async ([a, b, box]) => {
    const load = async (s: string) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!; g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height); };
    const A = await load(a), B = await load(b), k = A.width / innerWidth, [x0, y0, w, h] = box.map((v) => Math.round(v * k));
    let n = 0;
    for (let y = y0!; y < y0! + h!; y++) for (let x = x0!; x < x0! + w!; x++) {
      const i = (y * A.width + x) * 4;
      if (Math.abs(A.data[i]! - B.data[i]!) + Math.abs(A.data[i + 1]! - B.data[i + 1]!) + Math.abs(A.data[i + 2]! - B.data[i + 2]!) > 24) n++;
    }
    return n / (w! * h!);
  }, [before, first, grid] as const);
  await page.evaluate(() => document.getAnimations().forEach((a) => a.play()));
  expect(changed, 'share of the tile area that jumped at the first frame').toBeLessThan(0.05);
});

// ---- Poster to board, after this commit's change: the poster art leaves in one step ----

test('poster to board after a reroll: a tap on a piece in the first 30 ms selects it, the art and layer go at once', async ({ page }) => {
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  await btn(page, 'Reroll').tap();
  await page.waitForTimeout(600);
  const name = (await page.locator('.actions .btn-main').textContent())!;
  const r = await press(page, name);
  expect(r.layer).toBe(1);
  expect(r.ms).toBeLessThan(400); // half pace
  const mine = page.getByRole('button', { name: /^[a-h]2, your/ }).first();
  await mine.tap();
  expect(await layers(page)).toBe(0);
  await expect(mine).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => running(page), { timeout: 3000 }).toBe(0);
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.board .piece')].filter((e) => {
    for (let n: Element | null = e; n && n !== document.body; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.99 || getComputedStyle(n).visibility !== 'visible') return true;
    return false;
  }).length);
  expect(hidden).toBe(0);
});

test('poster to board: the art goes in one step at every pace, never a fade', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-04T12:00:00'));
  await openPage(page, '/');
  await page.waitForTimeout(600);
  const art = async () => page.evaluate(() => {
    const was = new Set(document.getAnimations());
    [...document.querySelectorAll<HTMLButtonElement>('.actions button')].find((b) => b.textContent === 'Solve it')!.click();
    const mine = document.getAnimations().filter((a) => !was.has(a));
    return mine.filter((a) => { const t = (a.effect as KeyframeEffect).target as Element; return t.closest('#app > div[aria-hidden]') && t.tagName === 'g' && !t.getAttribute('class') && (a.effect as KeyframeEffect).getKeyframes().length === 2 && (a.effect as KeyframeEffect).getKeyframes()[1]!.opacity === '0'; })
      .map((a) => ({ easing: a.effect!.getComputedTiming().easing, ms: Number(a.effect!.getComputedTiming().duration) }));
  });
  const first = await art();
  expect(first).toEqual([{ easing: 'steps(1)', ms: 120 }]);
  await expect.poll(() => layers(page)).toBe(0);
  await btn(page, 'Poster').tap();
  await expectScreen(page, 'daily-poster');
  await page.waitForTimeout(900);
  const again = await art(); // the same board again: half pace
  console.log('art at half pace', JSON.stringify(again));
  expect(again).toHaveLength(1);
  expect(again[0]!.easing).toBe('steps(1)');
  await expect.poll(() => layers(page)).toBe(0);
});

test('two quick taps on one closed square during the way in cost one look', async ({ page }) => {
  await openSunday(page);
  await press(page, 'Find them');
  await page.waitForTimeout(200);
  const closed = decoys(HUNT)[2]!, box = (await cell(page, closed).boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(60);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.play-note')).toContainText('One look');
  expect((await saved(page, WEEK))!.hunt.open).toHaveLength(1);
  await settled(page, HUNT_PARTS);
});

for (const at of [20, 600]) {
  test(`a tap on the far corner square at ${at} ms of the way in opens it`, async ({ page }) => {
    await openSunday(page);
    const far = [35, 30, 5, 0].find((i) => !HUNT.open.includes(i) && !HUNT.at.includes(i))!;
    await press(page, 'Find them');
    await page.waitForTimeout(at);
    await cell(page, far).tap();
    expect(await label(page, far)).toMatch(/^open, \d/);
    await settled(page, HUNT_PARTS);
  });
}

// The last Sunday of sundays.json and the one after it, when the year's hunts start again.
for (const week of [hunts.length - 1, hunts.length]) {
  test(`Sunday ${sundayDate(week)}, ${week === hunts.length ? 'the day after the file ends' : 'the last in the file'}: both ways land and leave nothing`, async ({ page }) => {
    const errors = watchErrors(page);
    const h = hunts[week % hunts.length]!;
    await openSunday(page, SEEN, `${sundayDate(week)}T12:00:00`);
    expect((await press(page, 'Find them')).layer).toBe(1);
    await settled(page, HUNT_PARTS);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (let j = 0; j < h.pieces.length; j++) {
      await page.locator(`.tray .slot:not([aria-disabled="true"])[aria-label^="${PIECE[h.pieces[j]!]}"]`).first().tap();
      await cell(page, h.at[j]!).tap();
      await settle(page);
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect((await press(page, 'Check')).layer).toBe(1);
    await expectScreen(page, 'sunday-found');
    await settled(page, RESULT_PARTS);
    expect(errors).toEqual([]);
  });
}

for (const [screen, name] of [['sunday-poster', 'Find them'], ['sunday-all', 'Check']] as const) {
  test(`the sample screen ${screen}: ${name} throws nothing and leaves no layer`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.clock.setFixedTime(new Date(DAY));
    await openPage(page, `/?screen=${screen}`);
    await expectScreen(page, screen);
    await settle(page);
    if (await button(page, name).count()) await press(page, name);
    await expect.poll(() => layers(page), { timeout: 3000 }).toBe(0);
    await expect.poll(() => running(page), { timeout: 3000 }).toBe(0);
    expect(errors).toEqual([]);
  });
}
