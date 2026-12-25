import { expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expectScreen, openPage } from './helpers';

// Helpers for the Sunday special. The attack count here is written from the rules
// in SPEC, not taken from the kit, so the two can be compared.

const here = path.dirname(fileURLToPath(import.meta.url));
export interface Hunt { pieces: string; at: number[]; open: number[]; par: number }
export const hunts = (JSON.parse(fs.readFileSync(path.join(here, '..', 'kit', 'data', 'sundays.json'), 'utf8')) as { puzzles: Hunt[] }).puzzles;

export const FIRST_SUNDAY = 20821;
export const PIECE: Record<string, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
export const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

/** The date of the nth Sunday special (0 is 3 January 2027), as "2027-01-03". */
export const sundayDate = (week: number) => new Date(Date.UTC(2027, 0, 3 + 7 * week)).toISOString().slice(0, 10);

/** How many pieces attack each square, pieces blocking each other. */
export function attacks(army: Map<number, string>): number[] {
  const straight = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  const slant = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const count = new Array<number>(36).fill(0);
  for (const [from, kind] of army) {
    const row = Math.floor(from / 6);
    const col = from % 6;
    const hit = (r: number, c: number) => {
      if (r < 0 || c < 0 || r > 5 || c > 5) return false;
      count[r * 6 + c]!++;
      return !army.has(r * 6 + c);
    };
    if (kind === 'n') {
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) if (Math.abs(dr * dc) === 2) hit(row + dr, col + dc);
      continue;
    }
    for (const [dr, dc] of [...(kind !== 'b' ? straight : []), ...(kind !== 'r' ? slant : [])]) {
      for (let s = 1; hit(row + dr! * s, col + dc! * s) && kind !== 'k'; s++);
    }
  }
  return count;
}

export const armyOf = (h: Hunt) => new Map(h.at.map((s, i) => [s, h.pieces[i]!]));

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const cell = (page: Page, i: number) =>
  page.getByRole('button', { name: new RegExp(`^row ${Math.floor(i / 6) + 1}, column ${(i % 6) + 1},`) });
export const tray = (page: Page) => page.getByRole('group', { name: 'Pieces to place' }).getByRole('button');
export const slot = (page: Page, kind: string) => button(page, `${PIECE[kind]}, to place`).first();
export const note = (page: Page) => page.locator('.play-note');

export async function label(page: Page, i: number): Promise<string> {
  return (await cell(page, i).getAttribute('aria-label'))!.split(', ').slice(2).join(', ');
}

/** Waits out the guard: a repeat press on one control, or on the same spot of a new screen, is ignored for 400 ms. */
export const settle = (page: Page) => page.waitForTimeout(450);

export async function openSunday(page: Page, week: number, time = '12:00:00'): Promise<void> {
  await page.clock.setFixedTime(new Date(`${sundayDate(week)}T${time}`));
  await openPage(page, '/');
  await expect(page.locator('h1')).toBeVisible();
}

/** Poster to hunt by touch, through the rules if they show. */
export async function startHunt(page: Page): Promise<void> {
  await settle(page);
  await button(page, 'Find them').tap();
  await expect(page.locator('html')).not.toHaveAttribute('data-screen', 'sunday-poster');
  await settle(page);
  if (await button(page, 'Got it').count()) {
    await button(page, 'Got it').tap();
    await expect(page.locator('html')).not.toHaveAttribute('data-screen', 'sunday-rules');
    await settle(page);
  }
}

export async function place(page: Page, kind: string, at: number): Promise<void> {
  await slot(page, kind).tap();
  await cell(page, at).tap();
}

/** Places every piece that is still in the tray on its true square. */
export async function placeAll(page: Page, h: Hunt): Promise<void> {
  for (const [i, s] of h.at.entries()) {
    if (await label(page, s) === 'closed') await place(page, h.pieces[i]!, s);
  }
}

export async function solveHunt(page: Page, h: Hunt): Promise<void> {
  await placeAll(page, h);
  await expectScreen(page, 'sunday-all');
  await button(page, 'Check').tap();
  await expect(page.locator('html')).toHaveAttribute('data-screen', /sunday-(found|over-par)/);
}

export interface SavedHunt { tries: number; solved: boolean; hunt: { open: number[]; placed: [number, number][]; woken: number[]; wrong: number } }
export async function saved(page: Page, week: number): Promise<SavedHunt | undefined> {
  return page.evaluate((day) => JSON.parse(localStorage.getItem('motley') ?? '{}').daily?.[day], FIRST_SUNDAY + 7 * week);
}
/** The current streak, as the poster wall reads it in another tab. Since step 11 only the best is stored; the current
 *  streak is worked out from the day records. */
export async function streak(page: Page): Promise<number> {
  const other = await page.context().newPage();
  await openPage(other, '/');
  await button(other, 'Poster wall').tap();
  await expectScreen(other, 'wall');
  const text = await other.locator('main p').first().innerText();
  await other.close();
  const m = /Streak (\w+) days?/.exec(text);
  return m ? NUMBER.indexOf(m[1]!) : 0;
}

/** A wrong but legal arrangement: closed squares that hold no hidden piece. */
export function decoys(h: Hunt): number[] {
  return [...Array(36).keys()].filter((i) => !h.at.includes(i) && !h.open.includes(i));
}
