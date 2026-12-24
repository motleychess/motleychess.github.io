import { expect, type Browser, type Page } from '@playwright/test';
import { apply, allMoves, ending, matesNow, parse, points, reply } from '../kit/src/chess.js';
import { expectScreen, headline, readBoard, square, openPage } from './helpers';
import { encodeDare } from '../src/game/link';
import type { LookName } from '../src/game/daily';
import type { Cell } from '../src/game/puzzle';

// Helpers for Beat my deal.

/** look.art: one of the kit's LOOKS; without it, stripes. */
export interface Fix { armies: string; look: { paletteIndex: number; flip: boolean; low: boolean; art?: LookName }; line: number[]; moves: number; last: number[] }
/** Real deals, each one player's move before something happens. line: legal moves so far, from * 64 + to. last: the move that does it. */
export const GAMES = {
  win: { armies: 'prppkprpqpqpppbbpqnqbrbbqnpqkprp', look: {"paletteIndex": 1, "flip": false, "low": false}, line: [3359,945], moves: 1, last: [31, 13] },
  lose: { armies: 'pbpqkpqpnpqqrrnnbpbnbpbpbnbpkbrb', look: {"paletteIndex": 7, "flip": false, "low": true}, line: [3092,788,3559,231], moves: 2, last: [54, 47] },
  stalemate: { armies: 'rrnpkbpqprpbrnnnrnrrnrprqrbqkrnp', look: {"paletteIndex": 5, "flip": true, "low": true}, line: [3535,536,3096,593,3210,804,651,1109,3413,136,974,346,1357,462,1562,537,707,67,846,243,1689,8,3827,544,3616,2356], moves: 13, last: [60, 52] },
  repetition: { armies: 'rqqbknprrprnrnbnpbbbbpbrnbbpkpbn', look: {"paletteIndex": 1, "flip": false, "low": true}, line: [3112,342,3625,1413,2680,342,3625,1413], moves: 4, last: [41, 56] },
  promote: { armies: 'prppknnpppnpbbbbnpnnbpbnnppqknbp', look: {"paletteIndex": 5, "flip": false, "low": true}, line: [3169,1010,2137,3259,1617,952,1096,3828], moves: 4, last: [8, 1] },
  castle: { armies: 'ppppkppppnpbppppppppppnpppprkbpr', look: {"paletteIndex": 8, "flip": false, "low": false}, line: [3493,733,3951,1903,4022,666], moves: 3, last: [60, 62] },
  passant: { armies: 'prpqkpqbnrpnqnpnbnbbnpppppbbkbbb', look: {"paletteIndex": 2, "flip": true, "low": false}, line: [3437,807,3502,860,2917,1830,2397,926], moves: 4, last: [29, 22] },
  fifty: { armies: 'rbrrkrnqrprrnqnbrrrqrpnrrrrpknpb', look: {"paletteIndex": 6, "flip": true, "low": false}, line: [3437,536,3543,982,3177,1561,3307,72,3891,1,3388,1439,3892,64,3697,916,3641,405,3495,326,3088,723,3226,529,3754,462,3186,918,1479,847,2550,129,1691,1422,3356,269,2714,1234,1706,8,3697,837,2787,512,1836,8,3258,333,2278,836,2664,797,2464,1112,3493,389,2616,966,3762,1891,3169,652,3322,2022,2096,66,3255,333,2146,1285,3955,340,1041,779,3574,1633,2202,926,2722,1375,3129,138,2856,2137,2209,528,3632,1285,2388,847,1317,1173,2153,269,1108,398,1332,983,454,196], moves: 50, last: [6, 7] },
} satisfies Record<string, Fix>;

export const startOf = (armies: string) => armies.slice(0, 16) + '.'.repeat(32) + armies.slice(16).toUpperCase();
/** A dare link in the site's own format, version 2 (src/game/link.ts). The name goes in as it is given, so a test can
 *  send one that is badly encoded. */
export const linkOf = ({ armies, look }: Fix, moves: number, name = '') =>
  '/' + encodeDare({ board: parse(startOf(armies)) as Cell[], moves, paletteIndex: look.paletteIndex, art: look.art ?? 'stripes', flip: look.flip, low: look.low }) + name;
/** The same dare in the kit's version 1, from before step 10. The site no longer reads it. */
export const oldLinkOf = ({ armies, look }: Fix, moves: number, name = '') =>
  `/#d=1.${armies}.${moves}.${look.paletteIndex}${+look.flip}${+look.low}.${name}`;

/** The record a player would have in local storage with this game in progress. */
export const savedGame = ({ armies, look, line, moves }: Fix, dare?: { name: string; moves: number }) => JSON.stringify({
  v: 1, daily: {}, streak: { current: 0, best: 0, lastDay: null }, run: { current: null, best: 0 }, seen: { rules: false },
  beat: { best: {}, game: { game: { v: 1, opponent: 1, start: startOf(armies), line, moves, undo: !dare }, deal: { armies, look }, ...(dare ? { dare } : {}) } },
});
export const DATE = '2027-02-10T12:00:00';

/** Opens the site with this game in progress, saved once only so a reload keeps what the site wrote. */
export async function resume(page: Page, fix: Fix, dare?: { name: string; moves: number }, reducedMotion: 'reduce' | 'no-preference' = 'reduce') {
  await page.emulateMedia({ reducedMotion });
  await page.addInitScript((v) => { if (!localStorage.getItem('motley')) localStorage.setItem('motley', v); }, savedGame(fix, dare));
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  await btn(page, 'Beat').tap();
  await btn(page, 'Carry on').tap();
  await expectScreen2(page, /beat-(board|check)/);
}
/** Everything said to screen readers so far. Call listen first, before the page opens. */
export const listen = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { said: string[] };
  w.said = [];
  new MutationObserver(() => {
    for (const e of document.querySelectorAll('[aria-live]')) if (e.textContent && w.said.at(-1) !== e.textContent) w.said.push(e.textContent);
  }).observe(document, { childList: true, subtree: true, characterData: true });
});
/** Times how long the final position stays on screen: from the last change on the board until the board goes. */
export const showsLastBoard = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { last: number; gone: number }, board = document.querySelector('.board')!;
  new MutationObserver(() => { w.last = performance.now(); }).observe(board, { attributes: true, subtree: true, attributeFilter: ['aria-label'] });
  new MutationObserver((_, o) => { if (!board.isConnected) { w.gone = performance.now(); o.disconnect(); } }).observe(document.body, { childList: true, subtree: true });
});
export const lastBoardFor = (page: Page) => page.evaluate(() => { const w = window as unknown as { last: number; gone: number }; return w.gone - w.last; });
export const said = (page: Page) => page.evaluate(() => (window as unknown as { said: string[] }).said.join(' | '));
export const btn = (page: Page, name: string | RegExp) => page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
export const expectScreen2 = (page: Page, name: RegExp) => expect(page.locator('html')).toHaveAttribute('data-screen', name);
export const move = async (page: Page, [from, to]: readonly number[]) => { await square(page, from!).tap(); await square(page, to!).tap(); };
export const replied = (page: Page) => expect(headline(page)).toHaveText(/Your\s*move|Check\s*on you/, { timeout: 8000 });
export const over = (page: Page) => page.evaluate(() => !/^beat-(board|check)$/.test(document.documentElement.dataset.screen ?? ''));

/** A strong move for the player, who knows what the opponent will answer. */
export function goodMove(text: string, seen: Map<string, number>): [number, number] {
  const b = parse(text), mates = matesNow(b);
  if (mates.length) return mates[0] as [number, number];
  let best: [number, number] = [0, 0], high = -Infinity;
  for (const [f, t] of allMoves(b, true) as [number, number][]) {
    const a = apply(b, f, t), r = reply(a);
    if (!r) continue; // stalemate
    const c = apply(a, r[0]!, r[1]!), end = ending(c, true);
    if (end) continue;
    const key = c.map((p) => p ?? '.').join('');
    const s = (points(c, true) - points(c, false)) * 10 + (matesNow(c).length ? 5000 : 0) - allMoves(c, false).length * 0.3
      - (seen.get(key) ?? 0) * 100 + ((f * 7 + t * 13) % 10) / 100 + (b[f] === 'P' ? 0.5 : 0);
    if (s > high) { high = s; best = [f, t]; }
  }
  return best;
}

/** One move and the reply to it. Returns the board after the reply, or null when the game has ended. */
export async function turn(page: Page, m: readonly number[]): Promise<string | null> {
  const before = await readBoard(page);
  await move(page, m);
  await expect.poll(async () => (await over(page)) || (/Your\s*move|Check\s*on/.test((await headline(page).textContent()) ?? '') && (await readBoard(page)) !== before), { timeout: 8000, intervals: [30] }).toBe(true);
  return (await over(page)) ? null : readBoard(page);
}

export const phone = async (browser: Browser, date = DATE) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(date));
  // Remembers what was copied, and offers no share sheet, as on a computer.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { (window as unknown as { copied: string }).copied = t; } } });
  });
  return page;
};
export const copied = (page: Page) => page.evaluate(() => (window as unknown as { copied?: string }).copied ?? '');
/** Copies the dare from an open sheet and returns its address. */
export async function copyDare(page: Page): Promise<string> {
  await btn(page, 'Copy link').tap();
  await expect(btn(page, 'Copied')).toBeVisible();
  return /https?:\S+$/.exec(await copied(page))![0];
}
/** The colours in use, and the armies as drawn. */
export const look = (page: Page) => page.evaluate(() => {
  const css = (q: string) => { const e = document.querySelector(q); if (!e) return ''; const c = getComputedStyle(e); return `${c.backgroundColor} ${c.color}`; };
  return { body: css('body'), frame: css('.frame'), light: css('.sq-light'), dark: css('.sq-dark'), armies: document.querySelector('.armies')?.innerHTML ?? '' };
});
