import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, openOn, openPage, puzzleFor, readBoard, readyToFinish, reloadPage, matesOnScreen, solveIt, square, tapMove, watchErrors } from './helpers';
import { btn, DATE, GAMES, goodMove, linkOf, listen, move, over, resume, said, savedGame, turn } from './beat';
import { button, cell, decoys, hunts, openSunday, settle, slot, solveHunt, startHunt } from './hunt';
import { at, openRound, record, ROUNDS, savedRun } from './run';

// Step 9: sound. What is really started in the browser's audio: every oscillator and noise source. A tune makes a room
// of its own, so the number of convolvers says how many tunes there have been.

const ears = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { audio: { contexts: number; rooms: number; starts: number[]; state(): string } };
  const starts: number[] = [], all: AudioContext[] = [], Real = AudioContext;
  w.audio = { contexts: 0, rooms: 0, starts, state: () => all.at(-1)?.state ?? 'none' };
  const note = <T extends AudioScheduledSourceNode>(n: T): T => {
    const start = n.start.bind(n) as (...a: number[]) => void;
    n.start = (...a: number[]) => { starts.push(performance.now()); start(...a); };
    return n;
  };
  window.AudioContext = class extends Real {
    constructor(o?: AudioContextOptions) { super(o); w.audio.contexts++; all.push(this); }
    override createOscillator() { return note(super.createOscillator()); }
    override createBufferSource() { return note(super.createBufferSource()); }
    override createConvolver() { w.audio.rooms++; return super.createConvolver(); }
  };
});
const audio = (page: Page) => page.evaluate(() => {
  const { contexts, rooms, starts, state } = (window as unknown as { audio: { contexts: number; rooms: number; starts: number[]; state(): string } }).audio;
  return { contexts, tunes: Math.max(0, rooms - contexts), started: starts.length, state: state() };
});
/** How many notes start while this is done, and in the given time after it. */
async function during(page: Page, does: () => Promise<unknown>, after = 100): Promise<number> {
  const before = (await audio(page)).started;
  await does();
  await page.waitForTimeout(after);
  return (await audio(page)).started - before;
}
const silent = async (page: Page, ms = 700) => expect(await during(page, async () => undefined, ms)).toBe(0);
const goesOn = async (page: Page) => expect(await during(page, async () => undefined, 1200)).toBeGreaterThan(0);

const speaker = (page: Page) => page.getByRole('button', { name: /^Sound: / });
const tune = (page: Page) => btn(page, 'Play today’s tune');
const stop = (page: Page) => btn(page, 'Stop the tune');
const setting = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('motley') ?? '{}') as { sound?: string }).sound);
/** A record with this game or run in it, and this setting. */
const withSetting = (record: string, sound: string) => JSON.stringify({ ...JSON.parse(record) as object, sound });
const keep = (page: Page, text: string) => page.addInitScript((v) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', v); }, text);
const hide = (page: Page, hidden: boolean) => page.evaluate((hidden) => {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

test('nothing sounds before the first tap, and then every step of a Daily does', async ({ page }) => {
  const errors = watchErrors(page), p = puzzleFor(2027, 1, 4);
  await ears(page);
  await page.clock.setFixedTime(new Date('2027-01-04T12:00:00'));
  await page.goto('/');
  await page.mouse.click(200, 600); // on the loading screen
  await openOn(page, '2027-01-04T12:00:00');
  await page.waitForTimeout(500);
  expect(await audio(page)).toEqual({ contexts: 0, tunes: 0, started: 0, state: 'none' });
  expect(await during(page, () => solveIt(page).tap()), 'a button').toBeGreaterThan(0);
  expect(await audio(page)).toMatchObject({ contexts: 1, tunes: 0, state: 'running' });
  await settle(page);
  // A wrong move first.
  const board = await readBoard(page), other = [...board].findIndex((c, i) => /[A-Z]/.test(c) && i !== p.from);
  expect(await during(page, () => square(page, p.from).tap()), 'picked up').toBeGreaterThan(0);
  const wrong = page.locator('.is-target, .is-capture');
  const to = await wrong.evaluateAll((all, right) => all.map((b) => [...b.parentElement!.children].indexOf(b)).find((i) => i !== right)!, p.to);
  expect(other).toBeGreaterThanOrEqual(0);
  expect(await during(page, () => square(page, to).tap(), 600), 'not that one').toBeGreaterThan(0);
  await expectScreen(page, 'daily-wrong');
  await settle(page);
  await square(page, p.from).tap();
  const both = await during(page, async () => { await square(page, p.to).tap(); await readyToFinish(page); }, 300);
  expect(both, 'the move and the reply').toBeGreaterThan(5);
  const [f, t] = (await matesOnScreen(page))[0]!;
  await square(page, f).tap();
  expect(await during(page, async () => { await square(page, t).tap(); await expectScreen(page, 'daily-solved'); }), 'the move and the mate').toBeGreaterThan(10);
  expect(await during(page, async () => undefined, 1700), 'the streak').toBe(4);
  expect((await audio(page)).tunes).toBe(0);
  expect(errors).toEqual([]);
});

test('Music plays through a game of Beat my deal, without a sound for the moves, and the mate stops it', async ({ page }) => {
  const errors = watchErrors(page);
  await ears(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await keep(page, withSetting(savedGame(GAMES.win), 'music'));
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  await expect(speaker(page)).toHaveAccessibleName('Sound: music on');
  expect((await audio(page)).contexts).toBe(0);
  await btn(page, 'Beat').tap();
  await expect(stop(page)).toBeVisible();
  await goesOn(page);
  // On over help and back, the same tune.
  const { tunes } = await audio(page);
  await btn(page, 'Help').tap();
  await goesOn(page);
  await settle(page);
  await btn(page, 'Beat').tap();
  await expect(stop(page)).toBeVisible();
  expect((await audio(page)).tunes).toBe(tunes);
  await settle(page);
  await btn(page, 'Carry on').tap();
  await expectScreen(page, 'beat-board');
  await goesOn(page);
  expect((await audio(page)).tunes).toBe(tunes + 1);
  // The piece picked up adds nothing by itself: every note comes from the tune's own timer, never inside the press.
  const inPress = await page.evaluate((i) => {
    const { starts } = (window as unknown as { audio: { starts: number[] } }).audio, before = starts.length;
    document.querySelectorAll<HTMLElement>('.board button')[i]!.click();
    return starts.length - before;
  }, GAMES.win.last[0]!);
  expect(inPress).toBe(0);
  await square(page, GAMES.win.last[1]!).tap();
  await expectScreen(page, 'beat-won');
  await page.waitForTimeout(3000); // the mate and the win have been heard by now
  await silent(page, 1200);
  expect((await audio(page)).tunes).toBe(tunes + 1);
  expect(errors).toEqual([]);
});

test('a tap on the art plays the tune, a second one stops it, and so does leaving the poster', async ({ page }) => {
  const errors = watchErrors(page);
  await ears(page);
  for (const s of ['daily-poster', 'sunday-poster', 'beat-poster', 'dare-open', 'run-start', 'run-round']) {
    await openPage(page, `/?screen=${s}`);
    await tune(page).tap();
    await expect(stop(page)).toBeVisible();
    await goesOn(page);
    expect((await audio(page)).tunes, s).toBe(1);
    await stop(page).tap();
    await expect(tune(page)).toBeVisible();
    await page.waitForTimeout(100);
    await silent(page);
    await tune(page).tap();
    await expect(stop(page)).toBeVisible();
    await settle(page);
    await page.locator('.btn-main').tap();
    await expect(page.locator('html')).not.toHaveAttribute('data-screen', s);
    await page.waitForTimeout(100);
    await silent(page, 1200);
  }
  for (const s of ['daily-solved', 'beat-won', 'dare-won', 'run-end', 'wall', 'help', 'run-pick']) {
    await openPage(page, `/?screen=${s}`);
    await expect(tune(page), s).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('on wall and help the tapped tune stops too', async ({ page }) => {
  await ears(page);
  await openPage(page, '/?screen=daily-poster');
  for (const to of ['Poster wall', 'Help']) {
    await tune(page).tap();
    await goesOn(page);
    await btn(page, to).tap();
    await page.waitForTimeout(100);
    await silent(page);
    await page.goBack();
    await settle(page);
  }
});

test('Off is silent, hides the tune, and survives a reload; back on, it plays the name', async ({ page }) => {
  await ears(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openOn(page, '2027-01-04T12:00:00');
  await speaker(page).tap();
  await expect(speaker(page)).toHaveAccessibleName('Sound: music on');
  expect(await setting(page)).toBe('music');
  await goesOn(page);
  await speaker(page).tap();
  await expect(speaker(page)).toHaveAccessibleName('Sound: off');
  expect(await setting(page)).toBe('off');
  await expect(tune(page)).toHaveCount(0);
  await expect(stop(page)).toHaveCount(0);
  await silent(page);
  await reloadPage(page);
  await expect(speaker(page)).toHaveAccessibleName('Sound: off');
  const p = puzzleFor(2027, 1, 4);
  await solveIt(page).tap();
  await settle(page);
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
  await btn(page, 'Poster').tap();
  expect(await audio(page)).toEqual({ contexts: 0, tunes: 0, started: 0, state: 'none' });
  expect(await during(page, () => speaker(page).tap()), 'the name').toBeGreaterThan(15);
  await expect(speaker(page)).toHaveAccessibleName('Sound: sounds on');
  await expect(tune(page)).toBeVisible();
});

test('another tab changes the setting', async ({ page, context }) => {
  await ears(page);
  await openOn(page, '2027-01-04T12:00:00');
  await tune(page).tap();
  const other = await context.newPage();
  await openOn(other, '2027-01-04T12:00:00');
  await speaker(other).tap();
  await speaker(other).tap();
  await expect(speaker(page)).toHaveAccessibleName('Sound: off');
  await page.waitForTimeout(100);
  await silent(page);
});

test('hiding the page in the middle of a tune silences it, and a game in Music goes on when it is shown', async ({ page }) => {
  await ears(page);
  await openPage(page, '/?screen=beat-poster');
  await tune(page).tap();
  await goesOn(page);
  await hide(page, true);
  await page.waitForTimeout(100);
  await silent(page);
  expect((await audio(page)).state).toBe('suspended');
  await hide(page, false);
  await expect(tune(page)).toBeVisible();
  await silent(page);
  await speaker(page).tap();
  await settle(page);
  await btn(page, /^Play for/).tap();
  await goesOn(page);
  await hide(page, true);
  await page.waitForTimeout(100);
  await silent(page);
  await hide(page, false);
  await goesOn(page);
});

for (const [kind, setup] of Object.entries({
  missing: () => { delete (window as unknown as Record<string, unknown>).AudioContext; },
  refused: () => { window.AudioContext = class { constructor() { throw new Error('no sound here'); } } as unknown as typeof AudioContext; },
  broken: () => {
    AudioContext.prototype.createOscillator = () => { throw new Error('broken'); };
    AudioContext.prototype.createBufferSource = () => { throw new Error('broken'); };
  },
})) {
  test(`where sound is ${kind} the game goes on without it`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(setup);
    await resume(page, GAMES.win);
    await move(page, GAMES.win.last);
    await expectScreen(page, 'beat-won');
    await settle(page);
    await btn(page, 'New deal').tap();
    await expectScreen(page, 'beat-poster');
    await settle(page);
    await page.locator('.tune button').tap();
    await expect(tune(page)).toBeVisible();
    for (const s of ['music on', 'off', 'sounds on']) {
      await speaker(page).tap();
      await expect(speaker(page)).toHaveAccessibleName(`Sound: ${s}`);
    }
    await btn(page, 'Help').tap();
    await expectScreen(page, 'help');
    expect(errors).toEqual([]);
  });
}

test('with storage blocked the speaker works for this visit', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }); });
  await openPage(page, '/');
  await speaker(page).tap();
  await btn(page, 'Help').tap();
  await expect(speaker(page)).toHaveAccessibleName('Sound: music on');
});

test('the speaker and the tune by keyboard: labels, focus, what is said, and nothing redrawn', async ({ page }) => {
  await listen(page);
  await ears(page);
  await openPage(page, '/?screen=daily-poster');
  const focused = () => page.evaluate(() => document.activeElement!.getAttribute('aria-label'));
  await page.evaluate(() => { (window as unknown as { was: Element }).was = document.querySelector('.frame')!; });
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
  expect(await focused()).toBe('Sound: sounds on');
  for (const label of ['Sound: music on', 'Sound: off', 'Sound: sounds on']) {
    await page.keyboard.press(label.endsWith('off') ? 'Space' : 'Enter');
    expect(await focused()).toBe(label);
    await expect.poll(() => said(page)).toMatch(new RegExp(`${label}$`));
  }
  // Held down, Enter is one press.
  await page.keyboard.down('Enter');
  for (let i = 0; i < 6; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await focused()).toBe('Sound: music on');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  await expect(page.locator('.tune button')).toBeFocused();
  const ring = await page.evaluate(() => {
    const a = document.activeElement!, one = getComputedStyle(a), two = getComputedStyle(a, '::after');
    return [one.outlineStyle, parseFloat(one.outlineWidth), one.outlineColor !== two.borderTopColor, parseFloat(two.borderTopWidth)];
  });
  expect(ring).toEqual(['solid', 4, true, 3]);
  await expect(stop(page)).toBeFocused(); // Music begins once the name, played when sound came back on, is quiet
  await page.keyboard.press('Enter');
  expect(await focused()).toBe('Play today’s tune');
  await page.waitForTimeout(450);
  await page.keyboard.press('Space');
  expect(await focused()).toBe('Stop the tune');
  expect(await page.evaluate(() => (window as unknown as { was: Element }).was.isConnected)).toBe(true);
  await expect(page.locator('h1 svg')).toHaveAccessibleName('Six knights');
  await expect(page.locator('h1 button')).toHaveCount(0);
});

for (const [width, height] of [[390, 844], [320, 568], [195, 422], [844, 390], [568, 320], [667, 375], [1280, 800], [390, 664]] as const) {
  test(`at ${width} x ${height} the tune lies on the art and on no other button or word`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    for (const s of ['daily-poster', 'sunday-poster', 'beat-poster', 'dare-open', 'run-start', 'run-round']) {
      await openPage(page, `/?screen=${s}`);
      const faults = await page.evaluate(() => {
        const out: string[] = [], box = (e: Element) => e.getBoundingClientRect(), t = box(document.querySelector('.tune')!);
        if (t.width < 44 || t.height < 44) out.push('too small');
        const own = [...document.querySelectorAll('.mode-row button, .date-row > *, .armies, .hiding, .actions')];
        for (const e of own) {
          const r = box(e);
          if (Math.min(r.right, t.right) - Math.max(r.left, t.left) > 0.5 && Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top) > 0.5) out.push(e.className);
        }
        // The headline's ink: its block is 212 units high and starts where its transform says.
        const m = (document.querySelector('.headline') as SVGGElement).getScreenCTM()!, left = m.e, bottom = m.f + 212 * m.d;
        if (t.top < bottom - 0.5 && t.bottom > m.f + 0.5 && t.right > left + 18 && t.left < left + 18) out.push('headline');
        // A press in its middle lands on it, and on a piece as well.
        const under = document.elementsFromPoint(t.left + t.width / 2, t.top + t.height / 2);
        if (!under[0]?.closest('.tune')) out.push('covered by ' + under[0]?.className);
        if (!under.some((e) => e.closest('h1 svg'))) out.push('not on the art');
        return out;
      });
      expect(faults, s).toEqual([]);
    }
  });
}

test('the game, its replies and its timing are the same with sound on, with Music and off', async ({ browser }) => {
  test.setTimeout(120_000);
  const play = async (sound: string) => {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' })).newPage();
    await keep(page, withSetting(savedGame(GAMES.castle), sound));
    await page.clock.setFixedTime(new Date(DATE));
    await openPage(page, '/');
    await btn(page, 'Beat').tap();
    await settle(page);
    await btn(page, 'Carry on').tap();
    await expect(page.locator('.board')).toBeVisible();
    // From the press on the second square to the words after the reply has landed.
    await page.evaluate(() => {
      const w = window as unknown as { times: number[] }, title = document.querySelector('h1')!;
      w.times = [];
      let from = 0;
      addEventListener('click', () => { from = performance.now(); }, true);
      new MutationObserver(() => { if (/Your|Check/.test(title.textContent!) && from) { w.times.push(performance.now() - from); from = 0; } }).observe(title, { childList: true, subtree: true });
    });
    const boards: string[] = [];
    for (let i = 0; i < 4 && !(await over(page)); i++) boards.push(await turn(page, goodMove(await readBoard(page), new Map())) ?? 'over');
    const times = await page.evaluate(() => (window as unknown as { times: number[] }).times.filter((t) => t > 400)).catch(() => []);
    await page.context().close();
    return { boards, times };
  };
  const [on, music, off] = [await play('sounds'), await play('music'), await play('off')];
  expect(on.boards).toEqual(off.boards);
  expect(music.boards).toEqual(off.boards);
  const middle = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;
  for (const x of [on, music]) expect(Math.abs(middle(x.times) - middle(off.times)), JSON.stringify([on.times, music.times, off.times])).toBeLessThan(80);
});

test('a dare opened from a link sounds on the first tap', async ({ page }) => {
  await ears(page);
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, linkOf(GAMES.win, 9, 'Sam'));
  await expectScreen(page, 'dare-open');
  await page.waitForTimeout(300);
  expect((await audio(page)).started).toBe(0);
  expect(await during(page, () => btn(page, 'Take the dare').tap(), 300)).toBe(8); // two woodblocks and two bells, and no tap beside them
});

test('a Sunday hunt sounds at each step, and its tune gives nothing away', async ({ page }) => {
  await ears(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const week = 4, h = hunts[week]!, d = decoys(h);
  await openSunday(page, week);
  // Two rounds of the same length: only the bass and brush, whichever pieces are hiding.
  await tune(page).tap();
  await goesOn(page);
  await startHunt(page);
  await page.waitForTimeout(200);
  await silent(page);
  for (const [what, does] of Object.entries({
    'open a number': () => cell(page, d[0]!).tap(), 'pick up': () => slot(page, h.pieces[0]!).tap(), place: () => cell(page, d[1]!).tap(),
    'pick up again': () => cell(page, d[1]!).tap(), 'place it right': () => cell(page, h.at[0]!).tap(), wake: () => cell(page, h.at[1]!).tap(),
  })) {
    expect(await during(page, does, 150), what).toBeGreaterThan(0);
    await settle(page);
  }
  await solveHunt(page, h);
  expect(await during(page, async () => undefined, 1700), 'the streak').toBeGreaterThan(0);
  await silent(page);
});

test('a run: a round won, and one piece taken', async ({ page }) => {
  await ears(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await keep(page, record(savedRun(ROUNDS.win)));
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  await openRound(page);
  expect(await during(page, async () => { await move(page, ROUNDS.win.last); await at(page, 'run-pick'); })).toBeGreaterThan(10);
  await page.waitForTimeout(2500);
  expect(await during(page, () => page.locator('.offer').first().tap()), 'take').toBe(6);
  await at(page, 'run-round');
});

test('held Enter and double taps do not pile up', async ({ page }) => {
  await ears(page);
  await openPage(page, '/?screen=beat-won');
  await btn(page, 'Dare a friend').tap();
  await settle(page);
  await page.getByRole('dialog').getByRole('button', { name: /^Copy link$/ }).focus();
  const one = await during(page, () => page.keyboard.press('Enter'));
  await settle(page);
  expect(one).toBeGreaterThan(0);
  expect(await during(page, async () => { for (let i = 0; i < 20; i++) await page.keyboard.down('Enter'); await page.keyboard.up('Enter'); })).toBeLessThanOrEqual(one);
  await openPage(page, '/?screen=daily-poster');
  await tune(page).dblclick();
  await expect(stop(page)).toBeVisible();
  expect((await audio(page)).tunes).toBe(1);
  await expect(headline(page)).toBeVisible();
  await expect(button(page, 'Solve it')).toBeVisible();
});
