import { expect, type Browser, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { choose } from '../src/opponent/opponent';
import { parse } from '../kit/src/chess.js';
import { btn, DATE, listen, move } from './beat';
import { headline, readBoard, openPage, reloadPage } from './helpers';

// Helpers for The Run.

export interface RunFix { seed: number; look: { paletteIndex: number; flip: boolean; low: boolean }; round: number; army: string; start: string; line: number[] }
/** games: real rounds, each one player's move (`last`) before something happens. mates: rounds waiting for a reply that
 *  should give mate now (kind 1) or start a mate in two (kind 2). line: legal moves so far, from * 64 + to. */
export const { games: ROUNDS, mates: MATES } = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'run-games.json'), 'utf8')) as {
  games: Record<'win' | 'lose' | 'loseAlone' | 'promoted' | 'stalemate' | 'repetition' | 'fifty', RunFix & { last: [number, number] }>;
  mates: (RunFix & { kind: 1 | 2 })[];
};

type Piece = string | null;
const swap = (p: Piece) => p && (p === p.toUpperCase() ? p.toLowerCase() : p.toUpperCase());
/** The board from the opponent's side: their pieces become the player's. */
export const flipped = (b: readonly Piece[]) => b.map((_, i) => swap(b[i ^ 56]!));
export const flipMove = ([f, t]: readonly number[]): [number, number] => [f! ^ 56, t! ^ 56];
/** A player as strong as the opponent. */
export const strongMove = (text: string) => flipMove(choose(flipped(parse(text)) as Parameters<typeof choose>[0], 'run')!);

/** The run as it would be saved. more: anything to change, such as the round, the score or `double`. */
export const savedRun = ({ seed, look, round, army, start, line }: RunFix, more: Record<string, unknown> = {}) => ({
  v: 1, seed, look, round, score: (round * (round - 1)) / 2, double: false, army, lost: '',
  game: { v: 1, opponent: 1, start, line, moves: Math.ceil(line.length / 2), undo: false }, ...more,
});
export const record = (current: unknown, best = 0) => JSON.stringify({
  v: 1, daily: {}, streak: { current: 0, best: 0, lastDay: null }, beat: { game: null, best: {} }, run: { current, best }, seen: { rules: false },
});
/** Opens the site with this record saved, once only, so later pages keep what the site wrote. */
export async function start(page: Page, saved: string | null, reducedMotion: 'reduce' | 'no-preference' = 'reduce') {
  await page.emulateMedia({ reducedMotion });
  await listen(page);
  await page.clock.setFixedTime(new Date(DATE));
  await openPage(page, '/');
  if (saved) { await page.evaluate((v) => localStorage.setItem('motley', v), saved); await reloadPage(page); }
  await expect(headline(page)).toBeVisible();
}
export interface SavedRun { seed: number; round: number; score: number; double: boolean; army: string; lost: string; game: { line: number[]; start: string } | null }
export const stored = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('motley') ?? 'null') as { run: { current: unknown; best: number } } | null)?.run ?? null) as Promise<{ current: SavedRun | null; best: number } | null>;

/** Longer than a double tap, so the next tap counts by itself. */
export const pause = (page: Page) => page.waitForTimeout(450);
export const at = (page: Page, name: string | RegExp, timeout = 8000) => expect(page.locator('html')).toHaveAttribute('data-screen', name, { timeout });
export const PLAY = /^(Start the run|Play round|Carry on)/;
export async function openRound(page: Page) {
  await btn(page, 'Run').tap();
  await at(page, /run-(start|round)/);
  await pause(page);
  await btn(page, PLAY).tap();
  await at(page, 'run-board');
}
/** With their saved round on the board, one move before something happens. */
export async function openBefore(page: Page, fix: RunFix, more: Record<string, unknown> = {}, best = 0) {
  await start(page, record(savedRun(fix, more), best));
  await openRound(page);
}
/** One move and the reply. The board after it, or null when the round has ended. */
export async function runTurn(page: Page, m: readonly number[]): Promise<string | null> {
  const before = await readBoard(page);
  await move(page, m);
  return afterReply(page, before);
}
export async function afterReply(page: Page, before: string): Promise<string | null> {
  const over = async () => (await page.evaluate(() => document.documentElement.dataset.screen)) !== 'run-board';
  await expect.poll(async () => (await over()) || (/Your\s*move|Check\s*on/.test((await headline(page).textContent()) ?? '') && (await readBoard(page).catch(() => before)) !== before),
    { timeout: 20000, intervals: [30] }).toBe(true);
  return (await over()) ? null : readBoard(page);
}
/** "king, queen, 2 rooks" from the label of an army strip, as letters. */
export async function strip(page: Page, who: 'You' | 'Them') {
  const label = (await page.locator('.armies [aria-label]').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')!))).find((l) => l.startsWith(who))!;
  const letters = (words = '') => [...words.matchAll(/(\d+ )?(king|queen|rook|bishop|knight|pawn)/g)].flatMap(([, n, p]) => Array<string>(+(n ?? 1)).fill({ king: 'k', queen: 'q', rook: 'r', bishop: 'b', knight: 'n', pawn: 'p' }[p!]!)).sort().join('');
  const [alive, lost] = label.split('Lost:');
  return { points: +/(\d+) points?/.exec(label)![1]!, alive: letters(alive!.split(/points?\./)[1]), lost: letters(lost) };
}
export const sorted = (s: string) => [...s].sort().join('');

export async function runPhone(browser: Browser, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block', ...options });
  return context.newPage();
}
