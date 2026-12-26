import { test, expect, type Page } from '@playwright/test';
import { expectScreen, matesOnScreen, openPage, puzzleFor, readyToFinish, tapMove } from './helpers';
import { btn, GAMES, move, resume, type Fix } from './beat';
import { openRound, record, ROUNDS, savedRun, start } from './run';

// Land, checkmate to result and poster to board, frame by frame (src/land.ts). choices of 26 Dec: on a loss the
// words wait until the pieces have passed; the background changes in one step; the board's squares change colour in one
// step each; no piece is a colour between its two while large.

/** Pauses everything once the layer comes, so frames can be read at any moment. */
const freeze = (page: Page) => page.evaluate(() => {
  new MutationObserver((_, me) => {
    if (!document.querySelector('#app > div[aria-hidden]')) return;
    me.disconnect();
    const all = document.getAnimations();
    all.forEach((a) => a.pause());
    (window as unknown as { land: Animation[] }).land = all;
  }).observe(document, { childList: true, subtree: true });
});
const frozen = (page: Page) => page.waitForFunction(() => !!(window as unknown as { land?: Animation[] }).land, null, { timeout: 15_000 });
const seek = (page: Page, t: number) => page.evaluate((t) => (window as unknown as { land: Animation[] }).land.forEach((a) => { a.currentTime = t; }), t);
/** When the headline starts to come up. */
const wordsAt = (page: Page) => page.evaluate(() => (window as unknown as { land: Animation[] }).land
  .find((a) => (a.effect as KeyframeEffect).target?.matches('.solved-title .headline'))!.effect!.getTiming().delay as number);
/** Do the travelling pieces cover the headline's letters (from its own y, not the top of its line box)? */
const overHeadline = (page: Page) => page.evaluate(() => {
  const g = document.querySelector<SVGGElement>('.solved-title .headline')!, m = g.ownerSVGElement!.getScreenCTM()!;
  const y = Number(g.getAttribute('transform')!.match(/translate\(\s*[-\d.e]+[\s,]+([-\d.e]+)/)![1]), r = g.getBoundingClientRect();
  const top = m.f + m.d * y;
  return [...document.querySelectorAll('#app > div[aria-hidden] > svg > path')].some((p) => {
    const q = p.getBoundingClientRect();
    return q.width > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > top;
  });
});

async function beatMate(page: Page, fix: Fix) {
  await resume(page, fix, undefined, 'no-preference');
  await page.waitForTimeout(900);
  await freeze(page);
  await move(page, fix.last);
  await frozen(page);
}

for (const [w, h] of [[390, 844], [320, 568]] as const) {
  test(`${w} x ${h}: on a Beat loss the headline waits until the queen and the king have passed, about 544 ms; on a win about 300`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await beatMate(page, GAMES.lose);
    await expectScreen(page, 'beat-lost');
    const lost = await wordsAt(page);
    expect(lost).toBeGreaterThan(500);
    expect(lost).toBeLessThan(600);
    await seek(page, lost);
    expect(await overHeadline(page)).toBe(false);
    await seek(page, lost - 40);
    expect(await overHeadline(page), 'a piece was over the words just before').toBe(true);
  });
}
test('a Beat win: the words still come at 300 ms', async ({ page }) => {
  await beatMate(page, GAMES.win);
  await expectScreen(page, 'beat-won');
  expect(await wordsAt(page)).toBe(300);
});

test('The Run lost by mate: the words wait for the pieces', async ({ page }) => {
  await start(page, record(savedRun(ROUNDS.lose)), 'no-preference');
  await openRound(page);
  await page.waitForTimeout(900);
  await freeze(page);
  await move(page, ROUNDS.lose.last);
  await frozen(page);
  await expectScreen(page, 'run-end');
  await seek(page, await wordsAt(page));
  expect(await overHeadline(page)).toBe(false);
});

test('the Daily of 14 January 2027: the words wait for the pieces', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2027-01-14T12:00:00'));
  await openPage(page, '/');
  await btn(page, 'Solve it').tap();
  const p = puzzleFor(2027, 1, 14);
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
  const [from, to] = (await matesOnScreen(page))[0]!;
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await freeze(page);
  await tapMove(page, from, to);
  await frozen(page);
  await expectScreen(page, 'daily-solved');
  await seek(page, await wordsAt(page));
  expect(await overHeadline(page)).toBe(false);
});

const pixel = (page: Page, x: number, y: number) => page.screenshot({ clip: { x, y, width: 1, height: 1 } }).then((b) => page.evaluate(async (s) => {
  const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode();
  const c = new OffscreenCanvas(1, 1).getContext('2d')!; c.drawImage(im, 0, 0); return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)].join(',');
}, b.toString('base64')));

test('a loss: the background changes in one step, after the large piece above the board has slid off', async ({ page }) => {
  await beatMate(page, GAMES.lose); // Sky: the large piece is in the loss's background colour
  const seen = new Set<string>();
  for (let t = 0; t <= 400; t += 8) { await seek(page, t); seen.add(await pixel(page, 2, 841)); }
  expect([...seen].sort()).toEqual(['11,29,77', '143,211,255']); // Sky, then its loss: nothing between
  await seek(page, 160);
  const peek = await page.evaluate(() => { // the large piece still shows, on the old background
    const a = [...document.querySelectorAll<HTMLElement>('#app > div[aria-hidden] > div')].find((d) => d.style.overflow === 'hidden')!;
    const r = a.firstElementChild!.getBoundingClientRect(), box = a.getBoundingClientRect();
    return r.left < box.right - 4;
  });
  expect(peek).toBe(true);
});

test('checkmate to result: each square of the board goes in one step, corner to corner, by 340 ms', async ({ page }) => {
  await beatMate(page, GAMES.win);
  const squares = () => page.evaluate(() => [...document.querySelectorAll('#app > div[aria-hidden] > .board .sq')].map((s) => getComputedStyle(s).opacity));
  for (let t = 0; t <= 360; t += 8) {
    await seek(page, t);
    const o = await squares();
    expect(o.every((v) => v === '1' || v === '0'), `${t} ms`).toBe(true);
    if (t < 214) expect(o.every((v) => v === '1'), `${t} ms: whole while the background changes`).toBe(true);
    if (t === 216) expect(o[63]).toBe('0'); // the bottom right goes first
    if (t >= 340) expect(o.every((v) => v === '0')).toBe(true);
  }
});

test('poster to board on Yellow: each square takes its colour in one step, never a grey between', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-07T12:00:00')); // a Yellow board
  await openPage(page, '/');
  await freeze(page);
  await btn(page, 'Solve it').tap();
  await frozen(page);
  const own = await page.evaluate(() => [...document.querySelectorAll('.board .sq')].map((s) => {
    const a = (window as unknown as { land: Animation[] }).land.find((a) => (a.effect as KeyframeEffect).target === s)!;
    return (a.effect as KeyframeEffect).getKeyframes().at(-1)!.backgroundColor as string;
  }));
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('.frame')!).backgroundColor);
  expect(bg).toBe('rgb(255, 197, 61)');
  for (let t = 0; t <= 460; t += 8) {
    await seek(page, t);
    const now = await page.evaluate(() => [...document.querySelectorAll('.board .sq')].map((s) => getComputedStyle(s).backgroundColor));
    now.forEach((c, i) => expect([bg, own[i]], `${t} ms, square ${i}`).toContain(c));
  }
});

test('no piece is a colour between its two while large: the falling king changes at his own size', async ({ page }) => {
  await beatMate(page, GAMES.win); // Yellow: navy king to orange-red, through maroon
  const rows: { fill: string; size: number }[] = [];
  for (let t = 0; t <= 640; t += 8) {
    await seek(page, t);
    rows.push(await page.evaluate(() => { const p = document.querySelectorAll<SVGPathElement>('#app > div[aria-hidden] > svg > path')[1]!, r = p.getBoundingClientRect(); return { fill: getComputedStyle(p).fill, size: Math.max(r.width, r.height) }; }));
  }
  const [a, b] = [rows[0]!.fill, rows.at(-1)!.fill];
  expect(a).not.toBe(b);
  const between = rows.filter((r) => r.fill !== a && r.fill !== b);
  expect(between.length).toBeGreaterThan(0);
  expect(Math.max(...between.map((r) => r.size))).toBeLessThan(1.5 * rows[0]!.size);
});
