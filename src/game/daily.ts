// What a given day holds. The day number decides everything, so no server is needed.
import { dayNumber, styleOfTheDay, PALETTES } from '../../kit/src/poster.js';
import daily from '../../kit/data/puzzles.json';
import sundays from '../../kit/data/sundays.json';

export type Piece = 'p' | 'n' | 'b' | 'r' | 'q';
export interface Style { palette: (typeof PALETTES)[number]; flip: boolean; low: boolean; tiles?: boolean } // without tiles: stripes, as always in The Run

export const FIRST_DAY = daily.firstDay;

export const isSunday = (day: number) => (day + 3) % 7 === 6;

// Today's local date, but never before the first puzzle (the site may open before launch).
export const today = (d = new Date()): number => Math.max(dayNumber(d), FIRST_DAY);

export interface DailyPuzzle { kind: 'daily'; day: number; board: string; from: number; to: number; piece: Piece; n: number; level: string; style: Style }
export interface SundayPuzzle { kind: 'sunday'; day: number; pieces: string; at: number[]; open: number[]; par: number }

export function puzzleOf(day: number): DailyPuzzle | SundayPuzzle {
  if (isSunday(day)) {
    const list = sundays.puzzles, i = Math.floor((day - sundays.firstDay) / 7);
    const p = list[((i % list.length) + list.length) % list.length]!;
    return { kind: 'sunday', day, pieces: p.pieces, at: p.at, open: p.open, par: p.par };
  }
  const list = daily.puzzles, p = list[(((day - daily.firstDay) % list.length) + list.length) % list.length]!;
  return { kind: 'daily', day, board: p.board, from: p.from, to: p.to, piece: p.piece as Piece, n: p.n, level: p.kind, style: styleOfTheDay(day) as Style };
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
