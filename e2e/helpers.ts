import { expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

const kit = path.resolve(here, '..', 'kit', 'data');
export const puzzles = JSON.parse(fs.readFileSync(path.join(kit, 'puzzles.json'), 'utf8')) as {
  firstDay: number; puzzles: { piece: string; n: number }[];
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

/** Opens the site with the clock fixed at a local time such as "2027-01-03T12:00:00". */
export async function openAt(page: Page, localIso: string, url = '/'): Promise<void> {
  await page.clock.install({ time: new Date(localIso) });
  await page.goto(url);
  await expect(page.locator('h1')).toBeVisible();
}

/** The poster's one text label: its headline. */
export function headline(page: Page) {
  return page.locator('h1').first();
}

export async function screenName(page: Page): Promise<string | undefined> {
  return page.evaluate(() => document.documentElement.dataset.screen);
}
