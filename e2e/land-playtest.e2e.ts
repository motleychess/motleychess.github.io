import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, openPage, puzzleFor, readBoard, reloadPage, solveIt, square, squareName, watchErrors, readyToFinish } from './helpers';
import { btn, DATE, GAMES, linkOf, move, resume } from './beat';
import { openBefore, ROUNDS, runTurn, at, start, pause } from './run';

// Playtest of Land, poster to board. Motion is on in all of these.

const DAY = '2027-01-04T12:00:00'; // a Monday, "Four queens"
const layers = (page: Page) => page.locator('#app > div[aria-hidden]').count();
const inFlight = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);

/** Board pieces that are still hidden, see-through or shrunk once everything has settled. */
const leftHidden = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.board .piece')].filter((e) => {
  const r = e.getBoundingClientRect();
  const path = e.querySelector('path');
  if (r.width < 10 || !path || getComputedStyle(path).visibility !== 'visible') return true;
  for (let n: Element | null = e; n && n !== document.body; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.99) return true;
  return false;
}).length);
async function settled(page: Page) {
  await expect.poll(() => layers(page), { timeout: 3000 }).toBe(0);
  await expect.poll(() => inFlight(page), { timeout: 3000 }).toBe(0);
  expect(await leftHidden(page)).toBe(0);
}
async function openDay(page: Page, iso = DAY) {
  await page.clock.setFixedTime(new Date(iso));
  await openPage(page, '/');
  await expect(solveIt(page)).toBeVisible();
}
/** Presses a main button and, in the same task, says whether Land started. */
const pressPlay = (page: Page, name: string) => page.evaluate((name) => {
  [...document.querySelectorAll<HTMLButtonElement>('.actions button')].find((b) => b.textContent === name)!.click();
  return document.querySelectorAll('#app > div[aria-hidden]').length;
}, name);

/** Where the flying pieces end up, measured at the last frame, against the board pieces they stand in for. */
const landing = (page: Page) => page.evaluate(() => {
  const anims = document.getAnimations();
  const flying = anims.filter((a) => { const t = (a.effect as KeyframeEffect).target as Element; return t.closest('#app > div[aria-hidden]') && t.tagName === 'g' && (a.effect as KeyframeEffect).getKeyframes().some((k) => String(k.transform ?? '').includes('translate')); });
  for (const a of anims) { a.pause(); a.currentTime = Number(a.effect!.getComputedTiming().endTime) - 1; }
  const hidden = anims.filter((a) => { const t = (a.effect as KeyframeEffect).target as Element; return !t.closest('#app > div[aria-hidden]') && (a.effect as KeyframeEffect).getKeyframes().some((k) => k.visibility === 'hidden'); })
    .map((a) => ((a.effect as KeyframeEffect).target as Element).closest('.sq')!);
  const squares = [...new Set(hidden)].map((s) => s.getBoundingClientRect());
  const ends = [...new Set(flying.map((a) => (a.effect as KeyframeEffect).target as Element))].map((g) => { const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const off = ends.filter((c) => !squares.some((s) => c.x >= s.left && c.x <= s.right && c.y >= s.top && c.y <= s.bottom));
  const empty = squares.filter((s) => !ends.some((c) => c.x >= s.left && c.x <= s.right && c.y >= s.top && c.y <= s.bottom));
  for (const a of anims) a.play();
  return { squares: squares.length, flying: ends.length, off: off.length, empty: empty.length };
});

test('a tap on an empty square during it ends it, selects nothing, and leaves the board as at rest', async ({ page }) => {
  const errors = watchErrors(page), p = puzzleFor(2027, 1, 4);
  await openDay(page);
  expect(await pressPlay(page, 'Solve it')).toBe(1);
  await page.waitForTimeout(100);
  // An empty square: one the puzzle moves to is empty in a Daily.
  await square(page, p.to).tap();
  expect(await layers(page)).toBe(0);
  await expect(page.locator('.sq[aria-pressed="true"]')).toHaveCount(0);
  await expectScreen(page, 'daily-board');
  await settled(page);
  expect(errors).toEqual([]);
});

test('a tap on Poster during it goes back to the poster once', async ({ page }) => {
  await openDay(page);
  await pressPlay(page, 'Solve it');
  await page.waitForTimeout(100);
  await btn(page, 'Poster').tap();
  await expect(solveIt(page)).toBeVisible();
  expect(await layers(page)).toBe(0);
  await expectScreen(page, 'daily-poster');
  await page.waitForTimeout(700);
  await expectScreen(page, 'daily-poster');
  expect(await layers(page)).toBe(0);
});

test('a tap on the speaker during it changes the sound once', async ({ page }) => {
  await openDay(page);
  const speaker = page.getByRole('button', { name: /^Sound: / });
  const before = await speaker.getAttribute('aria-label');
  await pressPlay(page, 'Solve it');
  await page.waitForTimeout(100);
  await speaker.tap();
  expect(await layers(page)).toBe(0);
  const after = await speaker.getAttribute('aria-label');
  expect(after).not.toBe(before);
  await page.waitForTimeout(500);
  expect(await speaker.getAttribute('aria-label')).toBe(after);
  await settled(page);
});

test('a tap on Start again during it does what it does at rest', async ({ page }) => {
  const errors = watchErrors(page);
  await openDay(page);
  await pressPlay(page, 'Solve it');
  await page.waitForTimeout(100);
  await btn(page, 'Start again').tap();
  expect(await layers(page)).toBe(0);
  await expectScreen(page, 'daily-board');
  await settled(page);
  expect(errors).toEqual([]);
});

test('Back in the middle then Forward shows the whole board', async ({ page }) => {
  await openDay(page);
  await pressPlay(page, 'Solve it');
  await page.waitForTimeout(150);
  await page.goBack();
  await expect(solveIt(page)).toBeVisible();
  expect(await layers(page)).toBe(0);
  await page.goForward();
  await expectScreen(page, 'daily-board');
  await settled(page);
  await expect(page.locator('.board .piece')).not.toHaveCount(0);
});

test('two quick taps on Solve it give one change and select nothing', async ({ page }) => {
  await openDay(page);
  const b = await solveIt(page).boundingBox();
  await page.touchscreen.tap(b!.x + b!.width / 2, b!.y + b!.height / 2);
  await page.waitForTimeout(60);
  await page.touchscreen.tap(b!.x + b!.width / 2, b!.y + b!.height / 2);
  await expectScreen(page, 'daily-board');
  await settled(page);
  await expect(page.locator('.sq[aria-pressed="true"]')).toHaveCount(0);
  // Back goes to the poster, once.
  await page.goBack();
  await expectScreen(page, 'daily-poster');
});

test('turning the phone during it leaves nothing behind', async ({ page }) => {
  await openDay(page);
  await pressPlay(page, 'Solve it');
  await page.waitForTimeout(150);
  await page.setViewportSize({ width: 844, height: 390 });
  await settled(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await settled(page);
});

test('a reload during it leaves nothing behind', async ({ page }) => {
  await openDay(page);
  await pressPlay(page, 'Solve it');
  await page.waitForTimeout(150);
  await reloadPage(page);
  await settled(page);
});

test('the pieces land on the real squares of the featured pieces', async ({ page }) => {
  await openDay(page);
  await pressPlay(page, 'Solve it');
  const r = await landing(page);
  expect(r.squares).toBeGreaterThan(0);
  expect(r.off).toBe(0);
  expect(r.empty).toBe(0);
  await settled(page);
});

test('a resumed Daily never lands a piece on a wrong square', async ({ page }) => {
  const p = puzzleFor(2027, 1, 4);
  await openDay(page);
  await pressPlay(page, 'Solve it');
  await settled(page);
  await move(page, [p.from, p.to]);
  await readyToFinish(page);
  await btn(page, 'Poster').tap();
  await expect(page.locator('.actions .btn-main')).toBeVisible();
  const name = (await page.locator('.actions .btn-main').textContent())!;
  const started = await pressPlay(page, name);
  if (started) {
    const r = await landing(page);
    expect(r.off, JSON.stringify(r)).toBe(0);
    expect(r.empty, JSON.stringify(r)).toBe(0);
  }
  await settled(page);
  console.log('resumed daily land started:', started, name);
});

test('focus is on the board headline at the change, also after a key ends it', async ({ page }) => {
  await openDay(page);
  await solveIt(page).focus();
  await page.keyboard.press('Enter');
  expect(await layers(page)).toBe(1);
  await expect(headline(page)).toBeFocused();
  await page.keyboard.press('Tab');
  expect(await layers(page)).toBe(0);
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent);
  console.log('after Tab focus on', focused);
  await settled(page);
});

test('local storage blocked: Land runs and leaves nothing behind', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } }); });
  await openDay(page);
  expect(await pressPlay(page, 'Solve it')).toBe(1);
  await settled(page);
  expect(errors).toEqual([]);
});

test('a dare lands, and two phones see the same', async ({ browser }) => {
  const url = linkOf(GAMES.win, 24, 'Sam');
  const out: unknown[] = [];
  for (let i = 0; i < 2; i++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(DATE));
    await openPage(page, url);
    await expectScreen(page, 'dare-open');
    expect(await pressPlay(page, 'Take the dare')).toBe(1);
    const r = await landing(page);
    expect(r.off).toBe(0);
    expect(r.empty).toBe(0);
    out.push(r);
    await settled(page);
    await ctx.close();
  }
  expect(out[0]).toEqual(out[1]);
});

const main = (page: Page) => page.locator('.actions .btn-main');
/** From a poster: press its main button and check Land, where the pieces end, and what is left. */
async function landsFrom(page: Page, label: string) {
  await expect(main(page)).toBeVisible();
  await page.waitForTimeout(500);
  const name = (await main(page).textContent())!;
  const started = await pressPlay(page, name);
  const r = started ? await landing(page) : null;
  if (r) { expect(r.off, `${label}: ${JSON.stringify(r)}`).toBe(0); expect(r.empty, `${label}: ${JSON.stringify(r)}`).toBe(0); }
  await settled(page);
  return { started, r, name };
}

test('Beat: after a loss, New deal and Same deal both land cleanly', async ({ page }) => {
  const errors = watchErrors(page);
  await resume(page, GAMES.lose, undefined, 'no-preference');
  await move(page, GAMES.lose.last);
  await expectScreen(page, 'beat-lost');
  await page.waitForTimeout(500);
  await btn(page, 'Same deal').tap();
  await page.waitForTimeout(100);
  console.log('after Same deal:', await page.evaluate(() => document.documentElement.dataset.screen), await layers(page));
  await settled(page);
  if (await main(page).count()) console.log('same deal poster', await landsFrom(page, 'same deal'));
  expect(errors).toEqual([]);
});

test('Beat: after a loss, New deal lands cleanly', async ({ page }) => {
  await resume(page, GAMES.lose, undefined, 'no-preference');
  await move(page, GAMES.lose.last);
  await expectScreen(page, 'beat-lost');
  await page.waitForTimeout(500);
  await btn(page, 'New deal').tap();
  await settled(page);
  console.log('new deal ->', await page.evaluate(() => document.documentElement.dataset.screen));
  const r = await landsFrom(page, 'new deal');
  expect(r.started).toBe(1);
});

test('Beat: after a stalemate, the next board lands cleanly', async ({ page }) => {
  await resume(page, GAMES.stalemate, undefined, 'no-preference');
  await move(page, GAMES.stalemate.last);
  await expect(page.locator('html')).not.toHaveAttribute('data-screen', /beat-(board|check)/, { timeout: 8000 });
  await page.waitForTimeout(500);
  const names = await page.locator('button:not(.sq)').allTextContents();
  console.log('stalemate', await page.evaluate(() => document.documentElement.dataset.screen), names);
  await btn(page, 'New deal').tap();
  const r = await landsFrom(page, 'after draw');
  expect(r.started).toBe(1);
});

test('Run: after a loss, New run lands cleanly', async ({ page }) => {
  await start(page, null, 'no-preference');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openBefore(page, ROUNDS.lose);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await runTurn(page, ROUNDS.lose.last);
  await at(page, 'run-end');
  await pause(page);
  await btn(page, 'New run').tap();
  await pause(page);
  const r = await landsFrom(page, 'new run');
  expect(r.started).toBe(1);
});

test('Run: after a draw, New run lands cleanly; after a win, the next round lands', async ({ page }) => {
  await openBefore(page, ROUNDS.stalemate);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await runTurn(page, ROUNDS.stalemate.last);
  await at(page, 'run-end');
  await pause(page);
  await btn(page, 'New run').tap();
  await pause(page);
  expect((await landsFrom(page, 'run after draw')).started).toBe(1);
});

test('Run: after a win and a pick, the next round lands', async ({ page }) => {
  await openBefore(page, ROUNDS.win);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await runTurn(page, ROUNDS.win.last);
  await at(page, 'run-pick');
  await pause(page);
  await page.getByRole('button', { name: /^Take the/ }).first().tap();
  await pause(page);
  console.log('after pick', await page.evaluate(() => document.documentElement.dataset.screen));
  const r = await landsFrom(page, 'next round');
  console.log('next round', r);
});

test('Beat: reroll, play, tap a piece in the half-pace landing, it is selected', async ({ page }) => {
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  await btn(page, 'Reroll').tap();
  await page.waitForTimeout(100);
  await btn(page, 'Reroll').tap(); // twice quickly
  await page.waitForTimeout(600);
  const name = (await main(page).textContent())!;
  expect(await pressPlay(page, name)).toBe(1);
  await page.waitForTimeout(60);
  const mine = page.getByRole('button', { name: /^[a-h]2, your/ }).first(); // a piece that can move
  await mine.tap();
  expect(await layers(page)).toBe(0);
  await expect(mine).toHaveAttribute('aria-pressed', 'true');
  await settled(page);
});

test('Beat: play twice fast from the poster', async ({ page }) => {
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  await page.waitForTimeout(600);
  await main(page).dblclick();
  await settled(page);
  await expect(page.locator('html')).toHaveAttribute('data-screen', /beat-board/);
  await expect(page.locator('.sq[aria-pressed="true"]')).toHaveCount(0);
});

for (const [w, h] of [[390, 844], [844, 390], [320, 568]] as const) {
  test(`daily looks over two weeks at ${w}x${h}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: w, height: h });
    const seen: Record<string, number> = {};
    const bad: string[] = [];
    for (let d = 4; d <= 17; d++) {
      const iso = `2027-01-${String(d).padStart(2, '0')}T12:00:00`;
      if (new Date(iso).getDay() === 0) continue;
      await openDay(page, iso);
      const look = (await page.locator('.poster-art').getAttribute('data-look'))!;
      seen[look] = (seen[look] ?? 0) + 1;
      const started = await pressPlay(page, 'Solve it');
      if (started !== 1) { bad.push(`${iso} ${look}: no land`); continue; }
      const r = await landing(page);
      if (r.off || r.empty || !r.squares) bad.push(`${iso} ${look}: ${JSON.stringify(r)}`);
      await expect.poll(() => layers(page)).toBe(0);
      const hid = await leftHidden(page);
      if (hid) bad.push(`${iso} ${look}: ${hid} hidden`);
    }
    console.log(w, h, seen);
    expect(bad).toEqual([]);
  });
}

// Sound. Every note the page starts, with its time.
const ears = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { starts: number[] }, Real = AudioContext;
  w.starts = [];
  const note = <T extends AudioScheduledSourceNode>(n: T): T => { const s = n.start.bind(n) as (...a: number[]) => void; n.start = (...a: number[]) => { w.starts.push(performance.now()); s(...a); }; return n; };
  window.AudioContext = class extends Real {
    override createOscillator() { return note(super.createOscillator()); }
    override createBufferSource() { return note(super.createBufferSource()); }
  };
});
/** Presses play and returns the note starts after it, in ms from the press, over the next `ms`. */
async function notesAfterPlay(page: Page, ms = 1000, then?: () => Promise<void>) {
  const name = (await main(page).textContent())!;
  const t0 = await page.evaluate((name) => { const t = performance.now(); [...document.querySelectorAll<HTMLButtonElement>('.actions button')].find((b) => b.textContent === name)!.click(); return t; }, name);
  if (then) await then();
  await page.waitForTimeout(ms);
  return page.evaluate((t0) => (window as unknown as { starts: number[] }).starts.filter((t) => t >= t0).map((t) => Math.round(t - t0)), t0);
}
const speakerTo = async (page: Page, to: string) => {
  const sp = page.getByRole('button', { name: /^Sound: / });
  for (let i = 0; i < 3 && (await sp.getAttribute('aria-label')) !== `Sound: ${to}`; i++) { await sp.tap(); await page.waitForTimeout(450); }
  await expect(sp).toHaveAccessibleName(`Sound: ${to}`);
};

test('Sounds: Daily press gives its tap then one place about 470 ms later', async ({ page }) => {
  await ears(page);
  await openDay(page);
  await page.mouse.click(5, 420);
  await speakerTo(page, 'sounds on');
  await page.waitForTimeout(500);
  const t = await notesAfterPlay(page);
  console.log('daily note starts', t);
  const late = t.filter((x) => x > 200);
  expect(late.length).toBeGreaterThan(0);
  expect(Math.min(...late)).toBeGreaterThan(400);
  expect(Math.min(...late)).toBeLessThan(560);
});

test('Sounds: Beat after a reroll gives its place at half pace', async ({ page }) => {
  await ears(page);
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  await speakerTo(page, 'sounds on');
  await btn(page, 'Reroll').tap();
  await page.waitForTimeout(700);
  const t = await notesAfterPlay(page);
  console.log('beat reroll note starts', t);
  const late = t.filter((x) => x > 120);
  expect(late.length).toBeGreaterThan(0);
  expect(Math.min(...late)).toBeGreaterThan(190);
  expect(Math.min(...late)).toBeLessThan(300);
});

test('Sounds: a tap on a piece that ends it gives no place later', async ({ page }) => {
  const p = puzzleFor(2027, 1, 4);
  await ears(page);
  // The tap has to come well before the place (about 470 ms). A locator's tap waits for the square to be still, and under
  // many workers that took past 470 ms, so the place had rightly played. Here the tap goes by coordinates read in the
  // same task as the press, its time is taken in the page, and a late one is tried again rather than judged.
  for (let attempt = 0; ; attempt++) {
    await openDay(page);
    await page.mouse.click(5, 420);
    await speakerTo(page, 'sounds on');
    await page.waitForTimeout(500);
    const name = (await main(page).textContent())!;
    const at = await page.evaluate(([name, sq]) => {
      const w = window as unknown as { tapAt?: number };
      delete w.tapAt;
      addEventListener('pointerdown', () => { w.tapAt ??= performance.now(); }, { capture: true });
      const t0 = performance.now();
      [...document.querySelectorAll<HTMLButtonElement>('.actions button')].find((b) => b.textContent === name)!.click();
      const r = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label')?.startsWith(sq + ','))!.getBoundingClientRect();
      return { t0, x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, [name, squareName(p.from)] as const);
    await page.touchscreen.tap(at.x, at.y);
    await page.waitForTimeout(1000);
    const { t, tap } = await page.evaluate((t0) => {
      const w = window as unknown as { starts: number[]; tapAt?: number };
      return { t: w.starts.filter((x) => x >= t0).map((x) => Math.round(x - t0)), tap: Math.round((w.tapAt ?? Infinity) - t0) };
    }, at.t0);
    console.log('ended early: tap at', tap, 'note starts', t);
    if (tap > 380 && attempt < 4) continue; // too late to end it: not a fair try
    expect(tap).toBeLessThan(380);
    await expect(square(page, p.from)).toHaveAttribute('aria-pressed', 'true');
    // The tap's own sound starts at the tap; nothing may start after it up to 600 ms, where the place would have been.
    expect(t.filter((x) => x > tap + 60 && x < 600)).toEqual([]);
    break;
  }
});

test('Music: nothing new with Land compared with a plain change', async ({ browser }) => {
  const runs: Record<string, number[]> = {};
  for (const motion of ['no-preference', 'reduce'] as const) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block', reducedMotion: motion });
    const page = await ctx.newPage();
    await ears(page);
    await openDay(page);
    await page.mouse.click(5, 420);
    await speakerTo(page, 'music on');
    await page.waitForTimeout(800);
    runs[motion] = await notesAfterPlay(page, 1200);
    await ctx.close();
  }
  console.log('music', JSON.stringify(runs));
  const near = (a: number[]) => a.filter((x) => x > 380 && x < 600).length;
  expect(near(runs['no-preference']!)).toBeLessThanOrEqual(near(runs.reduce!));
});

test('Sunday is still the plain change, with no layer', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-10T12:00:00'));
  await openPage(page, '/');
  await expect(btn(page, 'Find them')).toBeVisible();
  await page.waitForTimeout(500);
  const started = await pressPlay(page, 'Find them');
  expect(started).toBe(0);
  await expect.poll(() => layers(page)).toBe(0);
});

test('screen readers hear the board at the change, not at the end', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { said: [number, string][] };
    w.said = [];
    new MutationObserver(() => { for (const e of document.querySelectorAll('[aria-live]')) if (e.textContent && w.said.at(-1)?.[1] !== e.textContent) w.said.push([performance.now(), e.textContent]); })
      .observe(document, { childList: true, subtree: true, characterData: true });
  });
  await openDay(page);
  const t0 = await page.evaluate(() => performance.now());
  await pressPlay(page, 'Solve it');
  await page.waitForTimeout(900);
  const said = await page.evaluate((t0) => (window as unknown as { said: [number, string][] }).said.filter(([t]) => t >= t0).map(([t, s]) => [Math.round(t - t0), s]), t0);
  console.log('said', JSON.stringify(said));
  for (const [t] of said) expect(t).toBeLessThan(200);
});

for (const where of ['beat', 'dare', 'run'] as const) {
  test(`${where}: focus on the headline at the change`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(DATE));
    if (where === 'dare') await openPage(page, linkOf(GAMES.win, 24, 'Sam'));
    else { await openPage(page, '/'); await btn(page, where === 'beat' ? 'Beat' : 'Run').tap(); }
    await page.waitForTimeout(600);
    const name = (await main(page).textContent())!;
    expect(await pressPlay(page, name)).toBe(1);
    const f = await page.evaluate(() => [document.activeElement?.tagName, document.activeElement?.textContent?.slice(0, 30)]);
    console.log(where, 'focus at change', f);
    await expect(headline(page)).toBeFocused();
    await settled(page);
  });
}

test('the whole Daily by keyboard with Land on', async ({ page }) => {
  const p = puzzleFor(2027, 1, 4);
  await openDay(page);
  await solveIt(page).focus();
  await page.keyboard.press('Enter');
  expect(await layers(page)).toBe(1);
  // Tab into the board, which ends it, then keys to the piece.
  await page.keyboard.press('Tab');
  expect(await layers(page)).toBe(0);
  await settled(page);
  const at = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  console.log('Tab lands on', at);
  await expect(page.locator('.sq:focus')).toHaveCount(1);
  await square(page, p.from).focus();
  await page.keyboard.press('Enter');
  await expect(square(page, p.from)).toHaveAttribute('aria-pressed', 'true');
});

test('text at 200% still lands on the real squares', async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '200%'; }));
  await openDay(page);
  await pressPlay(page, 'Solve it');
  const r = await landing(page);
  expect(r.off).toBe(0);
  await settled(page);
});

/** Presses play, then compares the first frame of the flying pieces with where the poster drew them. */
const startsWherePosterWas = (page: Page, name: string) => page.evaluate((name) => {
  const centre = (r: DOMRect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width });
  const groups = [...new Set([...document.querySelectorAll('.poster-art [data-land]')].map((e) => e.parentElement!))];
  const before = groups.map((g) => centre(g.getBoundingClientRect()));
  const scroll = [scrollX, scrollY];
  [...document.querySelectorAll<HTMLButtonElement>('.actions button')].find((b) => b.textContent === name)!.click();
  const anims = document.getAnimations();
  const flying = anims.filter((a) => { const t = (a.effect as KeyframeEffect).target as Element; return t.closest('#app > div[aria-hidden]') && t.tagName === 'g' && (a.effect as KeyframeEffect).getKeyframes().some((k) => String(k.transform ?? '').includes('translate')); });
  for (const a of anims) { a.pause(); a.currentTime = 0; }
  const at = [...new Set(flying.map((a) => (a.effect as KeyframeEffect).target as Element))].map((g) => centre(g.getBoundingClientRect()));
  for (const a of anims) a.play();
  const far = at.filter((c) => !before.some((b) => Math.abs(b.x - c.x) < 4 && Math.abs(b.y - c.y) < 4));
  return { poster: before.length, flying: at.length, far: far.length, scroll, sample: [before[0], at[0]] };
}, name);

test('the flying pieces start where the poster drew them', async ({ page }) => {
  await openDay(page);
  await page.waitForTimeout(500);
  const r = await startsWherePosterWas(page, 'Solve it');
  console.log('start', JSON.stringify(r));
  expect(r.flying).toBeGreaterThan(0);
  expect(r.far).toBe(0);
});

test('a small phone scrolled down to the button: pieces start on the poster and land on the board', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '200%'; }));
  await openDay(page);
  await solveIt(page).scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const s = await startsWherePosterWas(page, 'Solve it');
  console.log('scrolled start', JSON.stringify(s));
  expect(s.far).toBe(0);
  await settled(page);
});

// Bug: Land keeps flying to the squares measured before the turn, so the pieces come down on the buttons and the text
// column, not on the board. Expected: end Land at once on a resize (or aim again).
test('turning the phone while they fly: Land ends at once, and nothing lands on the old squares', async ({ page }) => {
  await openDay(page);
  await pressPlay(page, 'Solve it');
  await page.waitForTimeout(80);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(50);
  expect(await layers(page)).toBe(0);
  await settled(page);
});

test('a dare in two browsers: same landing, same first reply', async ({ browser }) => {
  const url = linkOf(GAMES.win, 24, '<b>Sam</b>');
  const boards: string[] = [];
  for (let i = 0; i < 2; i++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(DATE));
    await openPage(page, url);
    await expect(page.locator('b')).toHaveCount(0);
    await pressPlay(page, 'Take the dare');
    await page.waitForTimeout(100);
    const first = [Math.floor(GAMES.win.line[0]! / 64), GAMES.win.line[0]! % 64];
    await move(page, first); // the first tap ends Land and counts
    await expect(headline(page)).toHaveText(/Your\s*move|Check\s*on you/, { timeout: 8000 });
    boards.push(await readBoard(page));
    await settled(page);
    await ctx.close();
  }
  expect(boards[0]).toBe(boards[1]);
});

for (const where of ['beat', 'run', 'dare'] as const) {
  test(`${where}: Back in the middle, Forward, play again`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.clock.setFixedTime(new Date(DATE));
    if (where === 'dare') await openPage(page, linkOf(GAMES.win, 24, 'Sam'));
    else { await openPage(page, '/'); await btn(page, where === 'beat' ? 'Beat' : 'Run').tap(); }
    await page.waitForTimeout(600);
    let name = (await main(page).textContent())!;
    expect(await pressPlay(page, name)).toBe(1);
    await page.waitForTimeout(120);
    await page.goBack();
    await expect(main(page)).toBeVisible();
    expect(await layers(page)).toBe(0);
    await page.goForward();
    await page.waitForTimeout(100);
    console.log(where, 'forward ->', await page.evaluate(() => document.documentElement.dataset.screen));
    await settled(page);
    if (await main(page).count()) {
      name = (await main(page).textContent())!;
      await page.waitForTimeout(500);
      await pressPlay(page, name);
      await settled(page);
    }
    await page.goBack();
    await page.waitForTimeout(500);
    if (await main(page).count()) {
      name = (await main(page).textContent())!;
      const started = await pressPlay(page, name);
      console.log(where, 'second play', name, started);
      await settled(page);
    }
    expect(errors).toEqual([]);
  });
}

test('a reload in the middle of taking a dare, then Carry on', async ({ page }) => {
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, linkOf(GAMES.win, 24, 'Sam'));
  await pressPlay(page, 'Take the dare');
  await page.waitForTimeout(150);
  await reloadPage(page);
  await settled(page);
  console.log('after reload', await page.evaluate(() => document.documentElement.dataset.screen), await page.locator('.actions button').allTextContents());
  if (await main(page).count()) {
    await page.waitForTimeout(500);
    const name = (await main(page).textContent())!;
    const started = await pressPlay(page, name);
    if (started) expect((await landing(page)).off).toBe(0);
    await settled(page);
  }
});
