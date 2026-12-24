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
/** Taps the speaker until it says this. */
async function set(page: Page, to: 'sounds on' | 'music on' | 'off') {
  for (let i = 0; i < 2 && (await speaker(page).getAttribute('aria-label')) !== `Sound: ${to}`; i++) await speaker(page).tap();
  await expect(speaker(page)).toHaveAccessibleName(`Sound: ${to}`);
}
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
  await goesOn(page);
  // On over help and back, the same tune.
  const { tunes } = await audio(page);
  await btn(page, 'Help').tap();
  await goesOn(page);
  await settle(page);
  await btn(page, 'Beat').tap();
  await goesOn(page);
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

test('with Music each poster with the speaker plays its tune, and leaving it, or a tap on the speaker, stops it', async ({ page }) => {
  const errors = watchErrors(page);
  await ears(page);
  for (const s of ['daily-poster', 'sunday-poster', 'beat-poster', 'run-start']) {
    await openPage(page, `/?screen=${s}`);
    await page.evaluate(() => localStorage.clear());
    await openPage(page, `/?screen=${s}`);
    // A tap on the art does nothing at all.
    await page.locator('h1 svg').tap({ position: { x: 195, y: 450 } });
    await page.waitForTimeout(300);
    expect(await audio(page), s).toMatchObject({ tunes: 0, started: 0 });
    await set(page, 'music on');
    await goesOn(page);
    expect((await audio(page)).tunes, s).toBe(1);
    await set(page, 'off');
    await page.waitForTimeout(100);
    await silent(page);
    await set(page, 'music on');
    await goesOn(page);
    await settle(page);
    const before = (await audio(page)).tunes;
    await page.locator('.btn-main').tap();
    await expect(page.locator('html')).not.toHaveAttribute('data-screen', s);
    await page.waitForTimeout(600); // the tick of the button
    if (s === 'daily-poster' || s === 'sunday-poster') await silent(page, 1200);
    else { await goesOn(page); expect((await audio(page)).tunes, s).toBe(before + 1); } // the game's own
  }
  expect(errors).toEqual([]);
});

test('there is no music where there is no speaker: posters with a date row, and results', async ({ page }) => {
  await ears(page);
  await keep(page, JSON.stringify({ v: 1, sound: 'music' }));
  for (const s of ['dare-open', 'run-round', 'run-pick', 'daily-solved', 'beat-won', 'beat-dare', 'dare-won', 'run-end', 'sunday-rules', 'sunday-found']) {
    await openPage(page, `/?screen=${s}`);
    await expect(speaker(page), s).toHaveCount(0);
    await page.keyboard.press('Shift');
    await page.waitForTimeout(1600);
    await silent(page);
    expect((await audio(page)).tunes, s).toBe(0);
    if (s === 'dare-open' || s === 'run-round') { // it starts when the board opens
      await page.locator('.btn-main').tap();
      await goesOn(page);
      expect((await audio(page)).tunes, s).toBe(1);
    }
  }
});

test('the tune goes on over the wall and help, and does not begin again there or on the way back', async ({ page }) => {
  await ears(page);
  await openPage(page, '/?screen=daily-poster');
  await set(page, 'music on');
  for (const to of ['Poster wall', 'Help']) {
    await btn(page, to).tap();
    await goesOn(page);
    await page.goBack();
    await settle(page);
    await goesOn(page);
  }
  expect((await audio(page)).tunes).toBe(1);
});

test('Off is silent, and survives a reload; back on, it plays the name', async ({ page }) => {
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
  await page.waitForTimeout(100);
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
});

test('another tab changes the setting', async ({ page, context }) => {
  await ears(page);
  await openOn(page, '2027-01-04T12:00:00');
  await set(page, 'music on');
  await goesOn(page);
  const other = await context.newPage();
  await openOn(other, '2027-01-04T12:00:00');
  await set(other, 'off');
  await expect(speaker(page)).toHaveAccessibleName('Sound: off');
  await page.waitForTimeout(100);
  await silent(page);
});

test('hiding the page in the middle of a tune silences it, and a game in Music goes on when it is shown', async ({ page }) => {
  await ears(page);
  await openPage(page, '/?screen=beat-poster');
  await set(page, 'music on');
  await goesOn(page);
  await hide(page, true);
  await page.waitForTimeout(100);
  await silent(page);
  expect((await audio(page)).state).toBe('suspended');
  await hide(page, false);
  await silent(page);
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

test('the speaker by keyboard: labels, focus, what is said, and nothing redrawn', async ({ page }) => {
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
  const ring = await page.evaluate(() => { const c = getComputedStyle(document.activeElement!); return [c.outlineStyle, parseFloat(c.outlineWidth)]; });
  expect(ring).toEqual(['solid', 3]);
  expect(await page.evaluate(() => (window as unknown as { was: Element }).was.isConnected)).toBe(true);
  await expect(page.locator('h1 svg')).toHaveAccessibleName('Six knights');
  await expect(page.locator('.frame button')).toHaveCount(7); // six in the row and Solve it: the art is no button
});

// ---- The speaker on the boards

/** What is less than 8 px from the ink of the speaker (each of its three icons), and whether it stands in its place. */
const crowded = (page: Page) => page.evaluate(() => {
  const out: string[] = [], frame = document.querySelector('.frame')!, button = document.querySelector<HTMLElement>('.corner button')!;
  const svg = button.querySelector('svg')!, icon = svg.querySelector('path')!, target = button.getBoundingClientRect(), box = svg.getBoundingClientRect();
  const board = document.querySelector('.board, .hunt-board')!.getBoundingClientRect(), sideways = board.left > box.right, column = frame.getBoundingClientRect();
  const edge = sideways ? document.querySelector('.actions')!.getBoundingClientRect().right - parseFloat(getComputedStyle(document.querySelector('.actions')!).paddingRight) : column.right - 18;
  if (Math.abs(box.right - edge) > 0.6) out.push(`ends at ${box.right}, not ${edge}`);
  if (Math.abs((box.top + box.bottom) / 2 - column.top - (sideways ? 23 : 28)) > 0.6) out.push('not at its height');
  if (target.width < 44 || target.height < 44 || Math.abs(box.width - 22) > 0.1) out.push('wrong size');
  if (Math.min(board.right, target.right) > Math.max(board.left, target.left) && Math.min(board.bottom, target.bottom) > Math.max(board.top, target.top)) out.push('on the board');
  if (!button.contains(document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2))) out.push('covered');
  type P = { x: number; y: number };
  // Every half pixel of a shape that is inked, in the window, within `around`.
  const inked = (shape: SVGGeometryElement, l: number, t: number, r: number, b: number) => {
    const back = shape.getScreenCTM()!.inverse(), list: P[] = [];
    for (let x = l; x <= r; x += 0.5) for (let y = t; y <= b; y += 0.5) if (shape.isPointInFill(new DOMPoint(x, y).matrixTransform(back))) list.push({ x, y });
    return list;
  };
  const near = (name: string, ink: P[], other: P[], most: number) => {
    let least = Infinity;
    for (const a of ink) for (const b of other) least = Math.min(least, Math.hypot(a.x - b.x, a.y - b.y));
    if (least < most) out.push(`${name} is ${least.toFixed(1)} px away`);
  };
  const boxed = (l: number, t: number, r: number, b: number) => {
    const list: P[] = [];
    for (let x = Math.max(l, box.left - 10); x <= Math.min(r, box.right + 10); x += 0.5) for (let y = Math.max(t, box.top - 10); y <= Math.min(b, box.bottom + 10); y += 0.5) list.push({ x, y });
    return list;
  };
  const pen = document.createElement('canvas').getContext('2d')!;
  const things: [string, P[]][] = [];
  const art = document.querySelector<SVGSVGElement>('.play-art, .hunt-figure');
  if (art && art.getBoundingClientRect().width) {
    const path = art.querySelector('path'), number = art.querySelector('text');
    if (path) things.push(['the silhouette', inked(path, box.left - 10, box.top - 10, box.right + 10, box.bottom + 10)]);
    if (number) {
      pen.font = `400 ${number.getAttribute('font-size')}px Anton`;
      pen.textAlign = 'center';
      const m = pen.measureText(number.textContent!), k = number.getScreenCTM()!, x = Number(number.getAttribute('x')), y = Number(number.getAttribute('y'));
      things.push(['the number', boxed(k.e + (x - m.actualBoundingBoxLeft) * k.a, k.f + (y - m.actualBoundingBoxAscent) * k.a, k.e + (x + m.actualBoundingBoxRight) * k.a, k.f + y * k.a)]);
    }
  }
  const words = document.createTreeWalker(document.querySelector('.play-top')!, NodeFilter.SHOW_TEXT);
  for (let n = words.nextNode(); n; n = words.nextNode()) {
    if (!n.textContent!.trim() || n.parentElement!.closest('svg')) continue;
    const range = document.createRange(), c = getComputedStyle(n.parentElement!);
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    pen.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
    pen.textAlign = 'left';
    const m = pen.measureText(n.textContent!), base = (r.top + r.bottom) / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
    things.push([`“${n.textContent!}”`, boxed(r.left - m.actualBoundingBoxLeft, base - m.actualBoundingBoxAscent, r.left + m.actualBoundingBoxRight, base + m.actualBoundingBoxDescent)]);
  }
  const was = icon.getAttribute('d')!;
  for (const d of [was, ...((window as unknown as { icons?: string[] }).icons ?? [])]) {
    icon.setAttribute('d', d);
    const ink = inked(icon, box.left, box.top, box.right, box.bottom);
    if (!ink.length) out.push('no icon');
    for (const [name, other] of things) near(name, ink, other, 7.9);
  }
  icon.setAttribute('d', was);
  return [...new Set(out)];
});
/** Clear, once the first layout has given the silhouette its size, just before the screen is painted. */
const clear = (page: Page, what: string) => expect.poll(() => crowded(page), { message: what, timeout: 2000 }).toEqual([]);
/** The three icons, as the button shows them. */
async function learnIcons(page: Page) {
  const icons: string[] = [];
  for (let i = 0; i < 3; i++) { icons.push((await page.locator('.corner path').getAttribute('d'))!); await speaker(page).tap(); }
  expect(new Set(icons).size).toBe(3);
  return icons;
}
const ART = '.play-art, .hunt-figure';

for (const [width, height] of [[390, 844], [360, 640], [320, 568], [430, 932], [195, 422], [844, 390], [740, 360], [667, 375], [568, 320], [1280, 800], [390, 664]] as const) {
  test(`at ${width} x ${height} the speaker on every board stands in its corner, clear of the words and of every piece`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await openPage(page, '/?screen=beat-board');
    const icons = await learnIcons(page);
    await page.addInitScript((list) => { (window as unknown as { icons: string[] }).icons = list; }, icons);
    for (const s of ['daily-board', 'daily-selected', 'daily-wrong', 'daily-finish', 'beat-board', 'beat-check', 'run-board',
      'sunday-start', 'sunday-open', 'sunday-pick', 'sunday-place', 'sunday-woke', 'sunday-all', 'sunday-wrong']) {
      await openPage(page, `/?screen=${s}`);
      await expect(speaker(page), s).toHaveCount(1);
      await clear(page, s);
    }
    // Every kind of piece in the hand, in a dare: all of one size.
    const every = { armies: 'ppppkppp' + 'pppppppp' + 'prnbqbpp' + 'ppppkppp', look: { paletteIndex: 1, flip: false, low: false }, line: [], moves: 0, last: [] };
    await openPage(page, linkOf(every, 9));
    await page.locator('.btn-main').click();
    await settle(page);
    const sizes = new Set<string>();
    for (const [i, title] of [[48, 'Pawn'], [49, 'Rook'], [50, 'Knight'], [51, 'Bishop'], [52, 'Queen'], [60, 'King']] as const) {
      if (title === 'King') await turn(page, [53, 44]); // a bishop makes room for it
      await square(page, i).click();
      await expect(headline(page)).toContainText(title);
      await clear(page, title);
      sizes.add(await page.locator(ART).evaluate((e) => getComputedStyle(e).width));
    }
    expect([...sizes]).toHaveLength(1);
  });
}

test('changing the sound in the middle of a game disturbs nothing: the piece picked up, the slide, the reply, the focus', async ({ page }) => {
  const errors = watchErrors(page);
  await listen(page);
  await ears(page);
  await resume(page, GAMES.castle);
  await expect(headline(page)).toBeFocused();
  // Tab goes to the board; the speaker is the step before the headline, as in the row of a poster.
  await page.keyboard.press('Tab');
  await expect(page.locator('.board button:focus')).toHaveCount(1);
  await page.keyboard.press('Shift+Tab');
  await expect(speaker(page)).toBeFocused();
  const [from, to] = goodMove(await readBoard(page), new Map());
  await square(page, from).tap();
  const board = await page.locator('.board').innerHTML(), title = await headline(page).textContent();
  await speaker(page).focus();
  for (const label of ['music on', 'off', 'sounds on', 'music on']) {
    await page.keyboard.press('Enter');
    await expect(speaker(page)).toHaveAccessibleName(`Sound: ${label}`);
    await expect(speaker(page)).toBeFocused();
    await expect(page.locator('.frame > [aria-live]')).toHaveText(`Sound: ${label}`);
    if (label === 'music on') await goesOn(page); // at once
    if (label === 'off') { await page.waitForTimeout(100); await silent(page); }
  }
  expect(await page.locator('.board').innerHTML()).toBe(board);
  expect(await headline(page).textContent()).toBe(title);
  // During the slide and while they think.
  const before = await readBoard(page);
  await square(page, to).tap();
  for (let i = 0; i < 6; i++) { await speaker(page).tap(); await page.waitForTimeout(90); }
  await expect(headline(page)).toHaveText(/Your\s*move|Check\s*on/, { timeout: 8000 });
  expect(await readBoard(page)).not.toBe(before);
  await expect(speaker(page)).toHaveAccessibleName('Sound: music on');
  await goesOn(page);
  expect(errors).toEqual([]);
});

test('fast taps on the speaker all count on a Sunday’s board too, and a hunt goes on as it was', async ({ page }) => {
  await ears(page);
  await openPage(page, '/?screen=sunday-pick');
  const board = await page.locator('.hunt-board').innerHTML(), tray = await page.locator('.tray').innerHTML();
  await speaker(page).dblclick();
  await expect(speaker(page)).toHaveAccessibleName('Sound: off');
  await speaker(page).tap();
  await expect(speaker(page)).toHaveAccessibleName('Sound: sounds on');
  expect([await page.locator('.hunt-board').innerHTML(), await page.locator('.tray').innerHTML()]).toEqual([board, tray]);
  await speaker(page).tap();
  await page.waitForTimeout(100);
  await silent(page); // no tune on this board, and the name was cut off
  await expectScreen(page, 'sunday-pick');
  for (const s of ['daily-board', 'daily-selected']) {
    await openPage(page, `/?screen=${s}`);
    await speaker(page).tap();
    await expect(speaker(page)).toHaveAccessibleName(/Sound: /);
    await expectScreen(page, s);
  }
});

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
  await set(page, 'music on');
  await goesOn(page);
  await set(page, 'off');
  await set(page, 'sounds on');
  await page.waitForTimeout(1800); // the name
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
  await speaker(page).dblclick(); // two taps: past Music, whose tune is cut off, to Off
  await expect(speaker(page)).toHaveAccessibleName('Sound: off');
  expect((await audio(page)).tunes).toBe(1);
  await page.waitForTimeout(100);
  await silent(page);
  await expect(headline(page)).toBeVisible();
  await expect(button(page, 'Solve it')).toBeVisible();
});

test('a call takes the sound away during a game: when it comes back, the moves made meanwhile do not all sound at once', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { taken: boolean }, resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () { return w.taken ? Promise.reject(new DOMException('in a call', 'InvalidStateError')) : resume.call(this); };
    (window as unknown as { calls: AudioContext[] }).calls = [];
    const Real = AudioContext;
    window.AudioContext = class extends Real { constructor(o?: AudioContextOptions) { super(o); (window as unknown as { calls: AudioContext[] }).calls.push(this); } };
  });
  await ears(page);
  await resume(page, GAMES.castle);
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const w = window as unknown as { taken: boolean; calls: AudioContext[] };
    w.taken = true;
    return w.calls[0]!.suspend();
  });
  const waiting = await during(page, async () => {
    for (let i = 0; i < 2; i++) { await turn(page, goodMove(await readBoard(page), new Map())); await page.waitForTimeout(1100); }
  });
  expect(waiting, 'sounds waiting to play together').toBeLessThanOrEqual(12); // those of the latest tap at most
});

test('fast taps on the speaker play the name once at a time', async ({ page }) => {
  await ears(page);
  await openPage(page, '/?screen=daily-poster');
  const to = async (label: string) => { await speaker(page).tap(); await expect(speaker(page)).toHaveAccessibleName(`Sound: ${label}`); };
  await to('music on');
  await to('off');
  const one = await during(page, () => to('sounds on'), 1800);
  expect(one).toBeGreaterThan(15);
  // The notes of a name are all planned at once, so one that is cut off must be stopped, not only left out.
  await page.evaluate(() => {
    const w = window as unknown as { live: number };
    w.live = 0;
    const make = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () { const n = make.call(this); w.live++; n.addEventListener('ended', () => { w.live--; }); return n; };
  });
  for (let i = 0; i < 2; i++) for (const s of ['music on', 'off', 'sounds on']) await to(s);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => (window as unknown as { live: number }).live), 'notes planned').toBeLessThanOrEqual(one);
});

test('the wall slides open from “Your posters” as it does from its icon', async ({ page }) => {
  await ears(page);
  await openPage(page, '/?screen=daily-poster');
  const icon = await during(page, () => btn(page, 'Poster wall').tap(), 300);
  for (const s of ['daily-solved', 'sunday-found']) {
    await openPage(page, `/?screen=${s}`);
    const sources = await page.evaluate(() => {
      const w = window as unknown as { noises: number }, make = AudioContext.prototype.createBufferSource;
      w.noises = 0;
      AudioContext.prototype.createBufferSource = function () { w.noises++; return make.call(this); };
      return w.noises;
    });
    expect(sources).toBe(0);
    expect(await during(page, () => btn(page, 'Your posters').tap(), 300), s).toBe(icon);
    // Sliding open is a rush of air and a card; a button is a card alone.
    expect(await page.evaluate(() => (window as unknown as { noises: number }).noises), s).toBe(2);
  }
});

test('with Music, a Sunday’s tune is the same on every Sunday, and with a piece already placed', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { tune: string[] }, make = AudioContext.prototype.createOscillator;
    w.tune = [];
    AudioContext.prototype.createOscillator = function () {
      const n = make.call(this), set = n.frequency.setValueAtTime.bind(n.frequency);
      n.frequency.setValueAtTime = (f, at) => { w.tune.push(f.toFixed(1)); return set(f, at); };
      return n;
    };
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await keep(page, JSON.stringify({ v: 1, sound: 'music' }));
  const tunes: string[] = [];
  const hear = async () => {
    await page.keyboard.press('Shift');
    await expect.poll(() => page.evaluate(() => (window as unknown as { tune: string[] }).tune.length), { timeout: 10_000 }).toBeGreaterThanOrEqual(14);
    tunes.push(await page.evaluate(() => (window as unknown as { tune: string[] }).tune.slice(0, 14).join(' ')));
  };
  await openSunday(page, 4);
  await hear();
  await openSunday(page, 5);
  await hear();
  await startHunt(page);
  await slot(page, hunts[5]!.pieces[0]!).tap();
  await cell(page, hunts[5]!.at[0]!).tap();
  await reloadPage(page);
  await hear();
  expect(new Set(tunes).size, tunes.join('\n')).toBe(1);
});

test('after a call the next tap brings the sound back by itself, and the music of a game too', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { taken: boolean; calls: AudioContext[] }, resume = AudioContext.prototype.resume, Real = AudioContext;
    AudioContext.prototype.resume = function () { return w.taken ? Promise.reject(new DOMException('in a call', 'InvalidStateError')) : resume.call(this); };
    w.calls = [];
    window.AudioContext = class extends Real { constructor(o?: AudioContextOptions) { super(o); w.calls.push(this); } };
  });
  const call = (on: boolean) => page.evaluate((on) => {
    const w = window as unknown as { taken: boolean; calls: AudioContext[] };
    w.taken = on;
    return on ? w.calls[0]!.suspend() : undefined;
  }, on);
  await ears(page);
  await resume(page, GAMES.castle);
  await page.waitForTimeout(1200);
  const [from] = goodMove(await readBoard(page), new Map());
  await call(true);
  expect(await during(page, () => square(page, from).tap(), 1200), 'in the call').toBe(0);
  await settle(page);
  await square(page, from).tap(); // put down again
  await settle(page);
  await call(false);
  expect(await during(page, () => square(page, from).tap(), 400), 'the first tap after it').toBeGreaterThan(0);
  await set(page, 'music on');
  await goesOn(page);
  await call(true);
  await silent(page, 1200);
  await call(false);
  await square(page, from).tap();
  await goesOn(page);
});

test('changing Sounds to Music as the king tips: the mate is heard to its end, and then the win alone', async ({ page }) => {
  await page.addInitScript(() => { // counts what is cut off: stopped again after its end was set
    const w = window as unknown as { cut: number }, make = AudioContext.prototype.createOscillator;
    w.cut = 0;
    AudioContext.prototype.createOscillator = function () {
      const n = make.call(this), stop = n.stop.bind(n);
      let times = 0;
      n.stop = (at?: number) => { if (times++) w.cut++; stop(at); };
      return n;
    };
  });
  await ears(page);
  await resume(page, GAMES.win, undefined, 'no-preference');
  await page.waitForTimeout(1500);
  await move(page, GAMES.win.last);
  await page.waitForTimeout(400); // the piece has landed and the mate sounds
  await set(page, 'music on');
  await expectScreen(page, 'beat-won');
  expect(await during(page, async () => undefined, 2200), 'the win').toBeGreaterThan(10);
  expect(await page.evaluate(() => (window as unknown as { cut: number }).cut)).toBe(0);
  expect((await audio(page)).tunes).toBe(0);
});
