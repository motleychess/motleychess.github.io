import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, readBoard, watchErrors, openPage, reloadPage, SITE } from './helpers';
import { btn, copied, copyDare, DATE, GAMES, linkOf, move, oldLinkOf, phone, replied, resume } from './beat';
import { note } from './hunt';

// Step 5, dares: the link, the sheet that makes it, and how a dare ends.

const WIN = GAMES.win, FIRST = [Math.floor(WIN.line[0]! / 64), WIN.line[0]! % 64];
const calm = async (page: Page) => { await page.emulateMedia({ reducedMotion: 'reduce' }); await page.clock.setFixedTime(new Date(DATE)); };
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Dare a friend' });

/** Takes the dare in WIN and wins it in two. */
async function winDare(page: Page) {
  await btn(page, 'Take the dare').tap();
  await move(page, FIRST);
  await replied(page);
  await move(page, WIN.last);
}

const good = linkOf(WIN, 24, 'Sam');
const [, , armies, , look] = good.split(/[.=]/);
const broken: Record<string, string> = {
  'cut short in the armies': good.slice(0, 30), 'cut before the moves': good.slice(0, good.indexOf('.24') + 1), 'cut before the colours': good.slice(0, good.indexOf('.24') + 3),
  'no moves': linkOf(WIN, 0), '100 moves': linkOf(WIN, 100), 'negative moves': linkOf(WIN, -4), 'moves that are not whole': good.replace('.24.', '.2e1.'),
  'an unknown colour set': good.replace(`.${look}.`, '.9911.'), 'no colours': good.replace(`.${look}.`, '..'), 'two kings': good.replace(armies!, armies!.replace('p', 'k')), 'no king': good.replace(armies!, armies!.replaceAll('k', 'q')),
  'a bad percent sign in the name': linkOf(WIN, 24, '%E0%A4%A'), 'only #d=': '/#d=', 'HTML for armies': good.replace(armies!, '<img src=x onerror=alert(1)>'),
};
for (const [kind, url] of Object.entries(broken)) {
  test(`broken link: ${kind}`, async ({ page }) => {
    const errors = watchErrors(page);
    await calm(page);
    await openPage(page, url);
    await expectScreen(page, 'dare-broken');
    await expect(headline(page)).toHaveAccessibleName('Broken link');
    await btn(page, 'Play today’s deal').tap();
    await expectScreen(page, 'beat-poster');
    expect(errors).toEqual([]);
  });
}

test('a link from another version says so, also a real one from before step 10 (version 1)', async ({ page }) => {
  await calm(page);
  expect(good).toContain('#d=2.');
  for (const link of [oldLinkOf(WIN, 24, 'Sam'), ...['1', '0', '3', '15'].map((v) => good.replace('#d=2.', `#d=${v}.`))]) {
    await page.goto('about:blank');
    await openPage(page, link);
    await expectScreen(page, 'dare-broken');
    await expect(page.getByText(/another version of the game/)).toBeVisible();
  }
});

const names: [string, string, string][] = [
  ['HTML', '%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E', '<img src=x o'], ['a tag', '%3Cb%3EBo%3C%2Fb%3E', '<b>Bo</b>'], ['quotes', '%22%27%26amp%3B', '"\'&amp;'],
  ['12 emoji', encodeURIComponent('🐎'.repeat(12)), '🐎'.repeat(12)], ['Arabic', encodeURIComponent('سامي'), 'سامي'], ['no name', '', 'A friend'], ['only spaces', '%20%20%20', 'A friend'],
  ['too long', 'Bartholomew%20the%20Third', 'Bartholomew'], ['a full stop', 'J%2ER%2E', 'J.R.'],
];
for (const [kind, raw, shown] of names) {
  test(`the sender's name as plain text: ${kind}`, async ({ page }) => {
    const errors = watchErrors(page);
    await calm(page);
    await openPage(page, linkOf(WIN, 5, raw));
    await expectScreen(page, 'dare-open');
    await expect(headline(page)).toHaveAccessibleName('Beat 5');
    await expect(page.locator('main')).toContainText(shown);
    await expect(page.locator('main img, main b')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await winDare(page);
    await expectScreen(page, 'dare-won');
    await expect(page.locator('main')).toContainText(shown === 'A friend' ? 'Your friend took 5.' : `${shown} took 5.`);
    await expect(page.locator('main img, main b')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

// Were bugs: a line break in an edited name split the top row over two lines, and a name of invisible characters
// reads " dares you".
test('an edited name with a line break keeps the top row on one line', async ({ page }) => {
  await calm(page);
  const height = async (raw: string) => {
    await page.goto('about:blank');
    await openPage(page, linkOf(WIN, 24, raw));
    await expectScreen(page, 'dare-open');
    return (await page.locator('main bdi').first().boundingBox())!.height;
  };
  expect(await height('a%0Ab')).toBe(await height('ab'));
});
test('a name of invisible characters only counts as no name', async ({ page }) => {
  await calm(page);
  await openPage(page, linkOf(WIN, 24, '%E2%80%8B'));
  await expect(page.getByText('A friend dares you')).toBeVisible();
});

for (const [kind, raw, shown] of [
  ['a zero-width joiner and spaces', ' \u200D \uFEFF ', 'A friend'], ['Hangul filler', '\u3164\u3164', 'A friend'], ['blank Braille', '\u2800', 'A friend'], ['tag characters', '\u{E0041}\u{E0042}', 'A friend'],
  ['only text-direction marks', '\u202E\u2066', 'A friend'], ['only control characters', '\0\x07\t\r\n', 'A friend'], ['a tab and a bell inside', 'a\t\x07b', 'a b'], ['line separators', 'a\u2028\u2029b', 'a b'],
  ['a right-to-left override', '\u202Elive', '\u202Elive'], ['an open isolate', 'Sam\u2067', 'Sam\u2067'],
] as const) {
  test(`a name from a link with ${kind}`, async ({ page }) => {
    const errors = watchErrors(page);
    await calm(page);
    await openPage(page, linkOf(WIN, 5, encodeURIComponent(raw)));
    await expectScreen(page, 'dare-open');
    const left = page.locator('.date-row > span').first();
    expect(await left.evaluate((e) => e.textContent)).toBe(`${shown} dares you`);
    // The words after the name stay to the right of it, on the same line.
    const [row, after] = await left.evaluate((e) => {
      const range = document.createRange(), last = e.lastChild!;
      range.selectNodeContents(last);
      return [e.getBoundingClientRect(), range.getBoundingClientRect()].map((r) => [r.top, r.right, r.height]);
    });
    expect(Math.abs(after![1]! - row![1]!)).toBeLessThan(2);
    expect(row![2]!).toBeLessThan(30);
    await winDare(page);
    await expect(page.locator('main')).toContainText(`${shown === 'A friend' ? 'Your friend' : shown} took 5.`);
    expect(errors).toEqual([]);
  });
}

test('a link without its last full stop still works', async ({ page }) => {
  await calm(page);
  await openPage(page, linkOf(WIN, 24).slice(0, -1));
  await expectScreen(page, 'dare-open');
});

test('a dare pasted into an open tab opens, a reload keeps it, and Back returns', async ({ page }) => {
  const errors = watchErrors(page);
  await calm(page);
  await openPage(page, '/');
  await expectScreen(page, 'daily-poster');
  for (const n of [24, 9]) {
    await page.evaluate((h) => { location.hash = h; }, linkOf(WIN, n, 'Sam').slice(1));
    await expect(headline(page)).toHaveAccessibleName(`Beat ${n}`);
    await reloadPage(page);
    await expect(headline(page)).toHaveAccessibleName(`Beat ${n}`);
  }
  await page.goBack();
  await expect(headline(page)).toHaveAccessibleName('Beat 24');
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  await page.goForward();
  await expect(headline(page)).toHaveAccessibleName('Beat 24');
  await btn(page, 'Take the dare').tap();
  await expectScreen(page, 'beat-board');
  expect(page.url()).not.toContain('#');
  // Pasted over a game in progress.
  await move(page, FIRST);
  await page.evaluate((h) => { location.hash = h; }, linkOf(GAMES.lose, 7, 'Ann').slice(1));
  await expect(headline(page)).toHaveAccessibleName('Beat 7');
  await page.waitForTimeout(900);
  await expectScreen(page, 'dare-open');
  await page.goBack();
  await expectScreen(page, 'beat-board');
  await replied(page);
  expect(errors).toEqual([]);
});

test('a dare has no Undo, names its target, and carries on after a reload', async ({ page }) => {
  await calm(page);
  await openPage(page, linkOf(WIN, 24, 'Sam'));
  await btn(page, 'Take the dare').tap();
  await expect(note(page)).toContainText('Move 1. Beat 24.');
  await expect(btn(page, 'Undo')).toHaveCount(0);
  await move(page, FIRST);
  await replied(page);
  const board = await readBoard(page);
  await page.goBack();
  await expectScreen(page, 'dare-open');
  await expect(btn(page, 'Carry on')).toBeVisible();
  await reloadPage(page);
  await btn(page, 'Carry on').tap();
  expect(await readBoard(page)).toBe(board);
  await reloadPage(page);
  await btn(page, 'Beat').tap();
  await expect(headline(page)).toHaveAccessibleName('Beat 24');
  await btn(page, 'Carry on').tap();
  await expect(note(page)).toContainText('Move 2. Beat 24.');
  await expect(btn(page, 'Undo')).toHaveCount(0);
});

test('a dare works with storage blocked', async ({ page }) => {
  const errors = watchErrors(page);
  await calm(page);
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } }); });
  await openPage(page, linkOf(WIN, 24, 'Sam'));
  await winDare(page);
  await expectScreen(page, 'dare-won');
  expect(errors).toEqual([]);
});

for (const [target, screen, title] of [[5, 'dare-won', 'Beat by three'], [2, 'dare-even', 'Dead even'], [1, 'dare-lost', 'Missed by one'], [17, 'dare-won', 'Beat by fifteen'], [18, 'dare-won', 'Beat by 16'], [22, 'dare-won', 'Beat by 20'], [23, 'dare-won', 'Beat by 21'], [99, 'dare-won', 'Beat by 97']] as const) {
  test(`winning in 2 against ${target} reads "${title}"`, async ({ page }) => {
    await calm(page);
    await openPage(page, linkOf(WIN, target, 'Sam'));
    await winDare(page);
    await expectScreen(page, screen);
    await expect(headline(page)).toHaveAccessibleName(title);
    if (screen === 'dare-won') return;
    await btn(page, 'Try again').tap();
    await expectScreen(page, 'beat-board');
    await expect(note(page)).toContainText(`Move 1. Beat ${target}.`);
  });
}

for (const [moves, title] of [[17, 'Missed by fifteen'], [18, 'Missed by 16'], [22, 'Missed by 20'], [100, 'Missed by 98']] as const) {
  test(`winning in ${moves} against ${moves - (title.endsWith('fifteen') ? 15 : +title.slice(10))} reads "${title}"`, async ({ page }) => {
    // Own moves are only recorded in the saved game, and a dare allows no undone ones, so the count is set on the way in.
    const target = moves - (title.endsWith('fifteen') ? 15 : +title.slice(10));
    await calm(page);
    await openPage(page, '/?screen=dare-lost');
    await page.evaluate(([m, t]) => { const s = history.state; s.params.moves = m; s.params.dare.moves = t; history.replaceState(s, '', '/'); history.pushState({ name: 'help', params: null }, ''); history.back(); }, [moves, target]);
    await expect(headline(page)).toHaveAccessibleName(title);
  });
}

for (const [set, paletteIndex] of [['Yellow', 1], ['Paper', 8]] as const) {
  test(`in ${set} a won dare is not in the colours of a lost one`, async ({ page }) => {
    await calm(page);
    const seen: string[] = [];
    for (const target of [5, 1]) {
      await page.goto('about:blank');
      await openPage(page, linkOf({ ...WIN, look: { ...WIN.look, paletteIndex } }, target, 'Sam'));
      await winDare(page);
      await expectScreen(page, target === 5 ? 'dare-won' : 'dare-lost');
      seen.push(await page.locator('.frame').evaluate((e) => { const c = getComputedStyle(e); return `${c.backgroundColor}|${c.color}`; }));
    }
    const [won, lost] = seen.map((v) => v.split('|'));
    expect(won![0]).not.toBe(lost![0]);
    expect(won![1]).not.toBe(lost![1]);
    expect(won![1], 'dark text').toMatch(/^rgb\((\d\d?), (\d\d?), (\d\d?)\)$/);
  });
}

for (const [kind, screen] of [['lose', 'beat-lost'], ['repetition', 'beat-draw']] as const) {
  test(`a dare that ends in ${screen} offers the same dare again`, async ({ page }) => {
    await resume(page, GAMES[kind], { name: 'Sam', moves: 24 });
    await move(page, GAMES[kind].last);
    await expectScreen(page, screen);
    await btn(page, 'Try again').tap();
    await expect(note(page)).toContainText('Move 1. Beat 24.');
    const b = await readBoard(page);
    expect((b.slice(0, 16) + b.slice(48)).toLowerCase()).toBe(GAMES[kind].armies);
  });
}

test('Send it back makes a new link with the better score, which opens as the same deal', async ({ browser }) => {
  const page = await phone(browser);
  await openPage(page, linkOf(WIN, 5, 'Sam'));
  await winDare(page);
  await btn(page, 'Send it back').tap();
  await expect(dialog(page)).toContainText('2 moves to beat');
  await page.getByLabel('Your name (optional)').fill('J.R. <b>');
  const link = await copyDare(page);
  expect(link).toContain(`#d=2.${WIN.armies}.2.01000.`);
  expect(await copied(page)).toContain('I won this deal in 2 moves.');
  const back = await phone(browser);
  await openPage(back, link);
  await expect(headline(back)).toHaveAccessibleName('Beat 2');
  await expect(back.locator('main')).toContainText('J.R. <b>');
  await page.context().close();
  await back.context().close();
});

// ---- The sheet ----

async function openSheet(page: Page, setup: () => void) {
  await page.addInitScript(setup);
  await resume(page, WIN);
  await move(page, WIN.last);
  await expectScreen(page, 'beat-won');
  await page.waitForTimeout(450);
  await btn(page, 'Dare a friend').tap();
  await expect(dialog(page)).toBeVisible();
  await page.waitForTimeout(450);
}
const none = () => {
  const w = window as any;
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { if (w.refuse) throw new Error('no'); w.copied = t; } } });
};
const sharing = () => {
  const w = window as any;
  w.shared = [];
  Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: ShareData) => { w.shared.push(d); await new Promise((r) => setTimeout(r, 200)); if (w.fail) throw new DOMException('x', w.fail); } });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { if (w.refuse) throw new Error('no'); w.copied = t; } } });
};

test('Send dare hands the link to the phone once, also when tapped twice; cancelling is quiet and refusing copies', async ({ page }) => {
  const errors = watchErrors(page);
  await openSheet(page, sharing);
  await page.getByLabel('Your name (optional)').fill('Zoë');
  await btn(page, 'Send dare').dblclick();
  await page.waitForTimeout(700);
  const shared = await page.evaluate(() => (window as any).shared);
  expect(shared).toHaveLength(1);
  expect(shared[0].url).toContain(`.2.01000.${encodeURIComponent('Zoë')}`);
  await page.evaluate(() => { (window as any).fail = 'AbortError'; });
  await btn(page, 'Send dare').tap();
  await page.waitForTimeout(700);
  expect(await copied(page)).toBe('');
  await expect(dialog(page)).toBeVisible();
  await page.evaluate(() => { (window as any).fail = 'NotAllowedError'; });
  await btn(page, 'Send dare').tap();
  await expect(btn(page, 'Copied')).toBeVisible();
  expect(await copied(page)).toContain('#d=2.');
  await page.evaluate(() => { (window as any).fail = ''; });
  await page.waitForTimeout(450);
  await page.getByLabel('Your name (optional)').press('Enter');
  await expect.poll(() => page.evaluate(() => (window as any).shared.length)).toBe(4);
  expect(errors).toEqual([]);
});

test('without a share sheet only Copy link shows, Enter copies, and a refused copy shows the address', async ({ page }) => {
  await openSheet(page, none);
  await expect(btn(page, 'Send dare')).toHaveCount(0);
  const name = page.getByLabel('Your name (optional)');
  await name.focus();
  await page.keyboard.insertText('🐎'.repeat(12));
  await name.press('Enter');
  await expect(btn(page, 'Copied')).toBeVisible();
  await page.evaluate(() => { (window as any).refuse = true; });
  await page.waitForTimeout(450);
  await btn(page, 'Copied').tap();
  await expect(page.locator('.sheet-address')).toHaveValue(new RegExp(WIN.armies));
  await name.fill('Ann');
  await expect(page.locator('.sheet-address')).toBeHidden();
});

// Was a bug: the field counted an emoji as two characters, so only six fitted, while a link holds twelve.
test('12 characters that are emoji fit in the name, as in a link', async ({ page }) => {
  await openSheet(page, none);
  await page.getByLabel('Your name (optional)').focus();
  for (let i = 0; i < 12; i++) await page.keyboard.insertText('🐎');
  await btn(page, 'Copy link').tap();
  await expect(btn(page, 'Copied')).toBeVisible();
  expect(await copied(page)).toContain('.' + encodeURIComponent('🐎'.repeat(12)));
});

// The link must carry exactly what the field shows, however it got there.
const family = '👩‍👩‍👧‍👦'; // one picture, seven characters in a link
test('the name field: typing in the middle, pasting, deleting and joined emoji', async ({ page }) => {
  const errors = watchErrors(page);
  await openSheet(page, none);
  const name = page.getByLabel('Your name (optional)');
  const linked = async () => {
    await page.waitForTimeout(450);
    await page.evaluate(() => { (window as any).copied = ''; });
    await name.press('Enter');
    await expect.poll(() => copied(page)).not.toBe('');
    return decodeURIComponent((await copied(page)).split('.').at(-1)!);
  };
  const paste = async (text: string) => { await name.fill(''); await page.keyboard.insertText(text); };
  await paste('ABCDEFGHIJKL');
  await name.evaluate((e: HTMLInputElement) => e.setSelectionRange(3, 3));
  await page.keyboard.type('xy');
  expect(await name.evaluate((e: HTMLInputElement) => e.selectionStart), 'the caret stays where the typing is').toBe(5);
  expect((await name.inputValue()).slice(0, 5)).toBe('ABCxy');
  expect(await name.inputValue()).toHaveLength(12);
  expect(await linked()).toBe(await name.inputValue());
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  expect(await name.inputValue()).toBe('ABCDEFGHIJ');
  await page.keyboard.press('Delete');
  expect(await linked()).toBe('ABCEFGHIJ');
  await paste('Bartholomew the Third of Somewhere');
  expect(await name.inputValue()).toBe('Bartholomew ');
  expect(await linked()).toBe('Bartholomew');
  for (const [text, kept] of [[family + family, family], ['Sam ' + family, 'Sam ' + family], ['Samuel' + family, 'Samuel'], ['👍🏽'.repeat(7), '👍🏽'.repeat(6)], ['🇬🇷'.repeat(7), '🇬🇷'.repeat(6)], ['e\u0301'.repeat(8), 'e\u0301'.repeat(6)], ['', '']] as const) {
    await paste(text);
    expect(await name.inputValue()).toBe(kept);
    expect(await linked()).toBe(kept);
  }
  await paste('Ann ' + family);
  await page.keyboard.press('Backspace');
  expect(await linked()).toBe((await name.inputValue()).trim());
  expect(errors).toEqual([]);
});

for (const width of [320, 390]) {
  test(`a refused copy at ${width} px: the whole link can be reached and read with the keyboard`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await openSheet(page, none);
    await page.evaluate(() => { (window as any).refuse = true; });
    await page.getByLabel('Your name (optional)').fill('🐎'.repeat(12)); // the longest link
    await page.getByLabel('Your name (optional)').press('Enter');
    const address = page.locator('.sheet-address');
    await expect(address).toBeInViewport({ ratio: 1 });
    for (const b of await dialog(page).getByRole('button').all()) await expect(b).toBeInViewport({ ratio: 1 });
    const want = `${SITE}${linkOf(WIN, 2, encodeURIComponent('🐎'.repeat(12)))}`;
    await expect(address).toHaveValue(want);
    await page.keyboard.press('Tab');
    await expect(address).toBeFocused();
    const hidden = () => address.evaluate((e) => e.scrollWidth - e.clientWidth - e.scrollLeft);
    for (let i = 0; i < 80 && (await hidden()) > 1; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60); }
    expect(await hidden(), 'the end of the link can be scrolled to').toBeLessThanOrEqual(1);
  });
}

// BUG (low): the address takes focus only because Chrome lets a scrolling box have it (it has no tabindex, and Safari
// does not), and Select all there takes every word on the sheet, so the link cannot be copied alone without a mouse.
test('a refused copy: the link alone can be selected with the keyboard', async ({ page }) => {
  await openSheet(page, none);
  await page.evaluate(() => { (window as any).refuse = true; });
  const name = page.getByLabel('Your name (optional)');
  await name.fill('Sam');
  await name.press('Enter');
  await expect(page.locator('.sheet-address')).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ControlOrMeta+a');
  // A read-only field keeps its own selection, so look there as well.
  const picked = await page.evaluate(() => {
    const a = document.activeElement as HTMLInputElement;
    return typeof a.selectionStart === 'number' ? a.value.slice(a.selectionStart, a.selectionEnd!) : getSelection()!.toString();
  });
  expect(picked.trim()).toBe(`${SITE}${linkOf(WIN, 2, 'Sam')}`);
});

test('Escape, Back and the cross each close the sheet only; Forward does not break the page', async ({ page }) => {
  const errors = watchErrors(page);
  await openSheet(page, none);
  const closers = [() => page.keyboard.press('Escape'), () => page.goBack(), () => btn(page, 'Close').tap()];
  for (const close of closers) {
    if (!(await dialog(page).isVisible())) await btn(page, 'Dare a friend').tap();
    await expect(dialog(page)).toBeVisible();
    await page.waitForTimeout(450);
    await close();
    await expect(dialog(page)).toHaveCount(0);
    await expectScreen(page, 'beat-won');
    await page.waitForTimeout(450);
  }
  await page.evaluate(() => history.forward());
  await page.waitForTimeout(400);
  await expectScreen(page, 'beat-won');
  await expect(headline(page)).toHaveAccessibleName('Won in 2');
  await btn(page, 'Dare a friend').tap();
  await expect(dialog(page)).toBeVisible();
  await page.goBack();
  await expect(dialog(page)).toHaveCount(0);
  await page.goBack();
  await expectScreen(page, 'beat-poster');
  expect(errors).toEqual([]);
});

test('a win in 100 moves reads "Got there" and cannot be sent', async ({ page }) => {
  await resume(page, { ...WIN, moves: 99 });
  await move(page, WIN.last);
  await expect(headline(page)).toHaveAccessibleName('Got there');
  await expect(btn(page, 'Dare a friend')).toHaveCount(0);
});
