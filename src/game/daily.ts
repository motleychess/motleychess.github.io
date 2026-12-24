// What a given day holds. The day number decides everything, so no server is needed.
import { dayNumber, LOOKS, PALETTES, rng, styleOfTheDay } from '../../kit/src/poster.js';
import daily from '../../kit/data/puzzles.json';
import sundays from '../../kit/data/sundays.json';

export type Piece = 'p' | 'n' | 'b' | 'r' | 'q';
export type LookName = (typeof LOOKS)[number];
// look: one of the kit's LOOKS; without it, tiles: true means tiles and anything else stripes, as before step 10.
// tiles is true exactly when look is 'tiles', for code that knows only tiles. Rooks are never striped (the kit's lookOf).
export interface Style { palette: (typeof PALETTES)[number]; flip: boolean; low: boolean; look?: LookName; tiles?: boolean }

// --- The day rule ----------------------------------------------------------------------------
// One rule for every day, past and future, Sundays too, the same on every device: only rng(seed), never the clock.

// Shuffles 0 .. n-1 for block b.
function cycle(n: number, b: number, salt: number): number[] {
  const r = rng(b * 7919 + salt), a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}
// One of n things for a day. Each block of n days has every one once, in shuffled order, and a block never starts with
// the one the block before ended on, so neighbouring days never share it.
function inCycle(n: number, day: number, salt: number): number {
  const b = Math.floor(day / n), a = cycle(n, b, salt);
  if (a[0] === cycle(n, b - 1, salt)[n - 1]) [a[0], a[1]] = [a[1]!, a[0]!];
  return a[day - b * n]!;
}
const SETS = 1, ARTS = 3, ROOKS = 5; // salts

// The colours and look of a day. piece: the featured piece of the poster it is for (a day's puzzle and its deal may
// differ), or none on Sundays.
// - The set: shuffled cycles of all of PALETTES, a new cycle every 18 days.
// - The look: shuffled cycles of the six LOOKS, a new cycle every 6 days. A rook on a striped day takes one of the
//   other five, fairly.
// - Facing and headline: as the kit has always drawn them.
// A reroll uses this too, with its far-off day (game.ts rerollDay), so it has the same odds.
export function styleOfDay(day: number, piece?: string): Style {
  const { flip, low } = styleOfTheDay(day);
  let look: LookName = LOOKS[inCycle(LOOKS.length, day, ARTS)]!;
  if (piece === 'r' && look === 'stripes') look = LOOKS[1 + Math.floor(rng(day * 31 + ROOKS)() * (LOOKS.length - 1))]!;
  return { palette: PALETTES[inCycle(PALETTES.length, day, SETS)]!, flip, low, look, tiles: look === 'tiles' };
}

export const FIRST_DAY = daily.firstDay;

export const isSunday = (day: number) => (day + 3) % 7 === 6;

// Today's local date, but never before the first puzzle (the site may open before launch).
export const today = (d = new Date()): number => Math.max(dayNumber(d), FIRST_DAY);

export interface DailyPuzzle { kind: 'daily'; day: number; board: string; from: number; to: number; piece: Piece; n: number; level: string; style: Style }
// style: the day's colours, as on other days. The Sunday screens draw Black for now .
export interface SundayPuzzle { kind: 'sunday'; day: number; pieces: string; at: number[]; open: number[]; par: number; style: Style }

export function puzzleOf(day: number): DailyPuzzle | SundayPuzzle {
  if (isSunday(day)) {
    const list = sundays.puzzles, i = Math.floor((day - sundays.firstDay) / 7);
    const p = list[((i % list.length) + list.length) % list.length]!;
    return { kind: 'sunday', day, pieces: p.pieces, at: p.at, open: p.open, par: p.par, style: styleOfDay(day) };
  }
  const list = daily.puzzles, p = list[(((day - daily.firstDay) % list.length) + list.length) % list.length]!;
  return { kind: 'daily', day, board: p.board, from: p.from, to: p.to, piece: p.piece as Piece, n: p.n, level: p.kind, style: styleOfDay(day, p.piece) };
}

const WEEKDAYS = ['Thursday', 'Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// "9 January"
export function dayMonth(day: number): string {
  const d = new Date(day * 864e5);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

// "Saturday 9 January". Day 0 (1 January 1970) was a Thursday.
export function dateLine(day: number): string {
  return `${WEEKDAYS[((day % 7) + 7) % 7]} ${dayMonth(day)}`;
}

// --- Sample data for /?screen=<name>, matching design/screens/ --------------------------------
// The pictures are older than step 10 and than tiles: they show the nine sets of then, the date picking
// PALETTES[(day * 4) % 9], in stripes (rooks on tiles), facing and headline as the kit gives them. The samples keep
// that look, so they can be compared with their pictures. Real days use styleOfDay.
export function pictureStyle(day: number, piece?: string): Style {
  const { flip, low } = styleOfTheDay(day), look: LookName = piece === 'r' ? 'tiles' : 'stripes';
  return { palette: PALETTES[(day * 4) % 9]!, flip, low, look, tiles: look === 'tiles' };
}
// A day as its sample shows it.
export function samplePuzzle(day: number): DailyPuzzle | SundayPuzzle {
  const p = puzzleOf(day);
  return p.kind === 'daily' ? { ...p, style: pictureStyle(day, p.piece) } : p;
}
