import { expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { matesNow, parse } from '../kit/src/chess.js';

/** The site under test, as in playwright.config.ts. */
export const SITE = `http://localhost:${process.env.PORT ?? '4173'}`;

const here = path.dirname(fileURLToPath(import.meta.url));

const kit = path.resolve(here, '..', 'kit', 'data');
export const puzzles = JSON.parse(fs.readFileSync(path.join(kit, 'puzzles.json'), 'utf8')) as {
  firstDay: number; puzzles: { board: string; from: number; to: number; piece: string; n: number }[];
};
export const sundays = JSON.parse(fs.readFileSync(path.join(kit, 'sundays.json'), 'utf8')) as {
  firstDay: number; puzzles: { pieces: string }[];
};

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const PLURAL: Record<string, string> = { p: 'pawns', n: 'knights', b: 'bishops', r: 'rooks', q: 'queens', k: 'kings' };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Day number of a calendar date (y, m 1-12, d), as in SPEC "Daily content". */
export function dayNumber(y: number, m: number, d: number): number {
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Expected Daily headline and date line for a calendar date inside 2027. */
export function expectedFor(y: number, m: number, d: number): { headline: string; dateLine: string; sunday: boolean } {
  const day = dayNumber(y, m, d);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const dateLine = `${DAYS[wd]} ${d} ${MONTHS[m - 1]}`;
  if (wd === 0) {
    const s = sundays.puzzles[(day - sundays.firstDay) / 7]!;
    return { headline: `${WORDS[s.pieces.length]} hidden`, dateLine, sunday: true };
  }
  const p = puzzles.puzzles[day - puzzles.firstDay]!;
  return { headline: `${WORDS[p.n]} ${PLURAL[p.piece]}`, dateLine, sunday: false };
}

/** Collects page errors and console errors so a test can assert there were none. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('dialog', (d) => { errors.push(`dialog: ${d.message()}`); void d.dismiss(); });
  return errors;
}

/** Waits until the loading screen has gone. It plays for about three seconds on every opening and cannot be skipped. */
export async function loaded(page: Page): Promise<void> {
  await expect(page.locator('#app')).toBeAttached();
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 20_000 });
}
/** page.goto and page.reload, and then the loading screen. */
export async function openPage(page: Page, url: string, options?: Parameters<Page['goto']>[1]): Promise<void> {
  await page.goto(url, options);
  await loaded(page);
}
export async function reloadPage(page: Page): Promise<void> {
  await page.reload();
  await loaded(page);
}

/** Looks at the page again, as after another app or tab. */
export const lookAgain = (page: Page) => page.evaluate(() => {
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('focus'));
});
/** Shows the poster of a day as it slides in. The first poster never slides, it rises as the loading screen ends, so this opens the day before and lets the day change. */
export async function slideTo(page: Page, localIso: string): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // the loading screen's shorter form
  await page.clock.setFixedTime(new Date(new Date(localIso).getTime() - 86_400_000));
  await openPage(page, '/');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.setFixedTime(new Date(localIso));
  await lookAgain(page);
}

/** Opens the site with the clock fixed at a local time such as "2027-01-03T12:00:00". */
export async function openAt(page: Page, localIso: string, url = '/'): Promise<void> {
  await page.clock.install({ time: new Date(localIso) });
  await openPage(page, url);
  await expect(page.locator('h1')).toBeVisible();
}

/** The poster's one text label: its headline. */
export function headline(page: Page) {
  return page.locator('h1').first();
}

export async function screenName(page: Page): Promise<string | undefined> {
  return page.evaluate(() => document.documentElement.dataset.screen);
}

// ---- Daily board (step 2) ----

const LETTER: Record<string, string> = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };

export function squareName(i: number): string {
  return 'abcdefgh'[i % 8]! + (8 - (i >> 3));
}

/** The puzzle for a calendar date in 2027. */
export function puzzleFor(y: number, m: number, d: number) {
  return puzzles.puzzles[dayNumber(y, m, d) - puzzles.firstDay]!;
}

export function square(page: Page, i: number) {
  return page.getByRole('button', { name: new RegExp(`^${squareName(i)},`) });
}

export async function tapMove(page: Page, from: number, to: number): Promise<void> {
  await square(page, from).tap();
  await square(page, to).tap();
}

/** Reads the position from the squares' labels, as a screen reader would. Same shape as puzzles.json. */
export async function readBoard(page: Page): Promise<string> {
  const labels = await page.locator('main button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label') ?? ''));
  const squares = labels.filter((l) => /^[a-h][1-8],/.test(l));
  expect(squares).toHaveLength(64);
  return squares.map((l) => {
    const m = l.match(/^.., (your|their) (\w+)/);
    if (!m) return '.';
    return m[1] === 'your' ? LETTER[m[2]!]!.toUpperCase() : LETTER[m[2]!]!;
  }).join('');
}

export async function expectScreen(page: Page, name: string | RegExp): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-screen', name);
}

/** Waits until the reply has finished sliding and the board takes taps again. */
export async function readyToFinish(page: Page): Promise<void> {
  await expectScreen(page, 'daily-finish');
  await page.waitForTimeout(300);
}

/** All mating moves in the position on screen. */
export async function matesOnScreen(page: Page): Promise<[number, number][]> {
  return matesNow(parse(await readBoard(page))) as [number, number][];
}

/** From the board: the right first move, the reply, then a mate, all by touch. */
export async function solvePuzzle(page: Page, y: number, m: number, d: number): Promise<void> {
  const p = puzzleFor(y, m, d);
  await tapMove(page, p.from, p.to);
  await readyToFinish(page);
  const [from, to] = (await matesOnScreen(page))[0]!;
  await tapMove(page, from, to);
  await expectScreen(page, 'daily-solved');
}

export function solveIt(page: Page) {
  return page.getByRole('button', { name: 'Solve it', exact: true });
}

/** What a solved day's poster offers instead of "Solve it". */
export function seeResult(page: Page) {
  return page.getByRole('button', { name: 'See result', exact: true });
}

/** Sets the date without stopping timers, then opens the site. */
// With reduced motion: these tests press on at once, and take pictures, so poster to board is a plain change (land.e2e.ts
// tests Land itself).
export async function openOn(page: Page, localIso: string): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date(localIso));
  await openPage(page, '/');
  await expect(page.locator('h1')).toBeVisible();
}

/** The height of the footer at the foot of every screen: a screen has the window's height without it. */
export const FOOTER = 44;
