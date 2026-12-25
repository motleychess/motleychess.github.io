// The poster wall: one month of days, with the result on each. Pure, no page code.
import { headline } from '../../kit/src/poster.js';
import { dateLine, FIRST_DAY, isSunday, MONTHS, puzzleOf, samplePuzzle, today, type Piece, type Style, type SundayPuzzle } from './daily';
import { foundHeadline, SAMPLE_ART_DAY, SAMPLE_PUZZLE, SAMPLE_SUNDAY, start } from './hunt';
import { cap, inWords, resultHeadline, streakNow } from './puzzle';
import { createStore, store, type Store } from '../store';

export type MonthKey = string; // "2027-01". Keys sort in date order
export type WallParams = { month?: MonthKey } | { sample: 'wall' };

export interface WallRoute { name: 'daily-poster' | 'sunday-poster'; params: { day: number; home?: true } }
interface WallDayBase {
  day: number;
  date: number; // of the month, from 1
  solved: boolean;
  result: string; // "Second", "Nine", "Got there". Empty until solved
  label: string; // for screen readers
  route: WallRoute;
}
export type WallDay = WallDayBase & (
  | { kind: 'daily'; piece: Piece; n: number; style: Style }
  | { kind: 'sunday'; pieces: string; artDay: number; lit: boolean }); // for sundayArt({ pieces }, artDay, lit)

export interface WallMonth {
  month: MonthKey;
  name: string; // "January"
  year: number;
  previous: { month: MonthKey; name: string } | null; // null in the month of the first puzzle
  days: WallDay[]; // in date order, never later than today
  streak: string;
}

const dayOf = (year: number, month: number) => Date.UTC(year, month, 1) / 864e5; // month from 0; -1 and 12 roll over
const nameOf = (key: MonthKey) => MONTHS[Number(key.slice(5)) - 1]!;

export const monthOf = (day: number): MonthKey => new Date(day * 864e5).toISOString().slice(0, 7);

// A month that is damaged, before the first puzzle or in the future gives the current one.
export function wallMonth(month?: unknown, s: Store = store(), now = today(), puzzle: typeof puzzleOf = puzzleOf): WallMonth {
  const first = monthOf(FIRST_DAY), current = monthOf(now);
  const ok = typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month >= first && month <= current;
  const key = ok ? month : current, year = Number(key.slice(0, 4)), m = Number(key.slice(5)) - 1;
  const from = Math.max(dayOf(year, m), FIRST_DAY), to = Math.min(dayOf(year, m + 1) - 1, now);
  const before = monthOf(dayOf(year, m - 1));
  return {
    month: key, name: nameOf(key), year,
    previous: before >= first ? { month: before, name: nameOf(before) } : null,
    days: Array.from({ length: to - from + 1 }, (_, i) => wallDay(from + i, s, now, puzzle)),
    streak: streakLine(streakNow(now, s), s.get().streak.best),
  };
}

function wallDay(day: number, s: Store, now: number, puzzle: typeof puzzleOf): WallDay {
  const p = puzzle(day), date = new Date(day * 864e5).getUTCDate();
  const params = day === now ? { day, home: true as const } : { day };
  if (p.kind === 'sunday') {
    const { solved, looks } = start(day, s, p); // the hunt itself decides, so the wall and the poster always agree
    const [a, b] = foundHeadline(looks);
    const how = solved ? `found in ${inWords(looks)} ${looks === 1 ? 'look' : 'looks'}` : 'not found yet';
    return {
      kind: 'sunday', day, date, solved, lit: solved, pieces: p.pieces, artDay: day,
      result: !solved ? '' : a === 'Got' ? `${a} ${b}` : cap(b),
      label: `${dateLine(day)}, ${inWords(p.pieces.length)} hidden, ${how}`,
      route: { name: 'sunday-poster', params },
    };
  }
  const saved = s.get().daily[String(day)], solved = !!saved?.solved, tries = saved?.tries ?? 0;
  const [a, b] = resultHeadline(tries);
  const how = saved?.shown ? 'shown the answer' : !solved ? 'not solved yet' : a === 'Got' ? `solved in ${inWords(tries)} tries` : `solved on the ${a.toLowerCase()} try`;
  return {
    kind: 'daily', day, date, solved, piece: p.piece, n: p.n, style: p.style,
    result: !solved ? '' : a === 'Got' ? `${a} ${b}` : a,
    label: `${dateLine(day)}, ${headline(p.piece, p.n).join(' ').toLowerCase()}, ${how}`,
    route: { name: 'daily-poster', params },
  };
}

export function streakLine(now: number, best: number): string {
  if (now > 0) return `Streak ${inWords(now)} ${now === 1 ? 'day' : 'days'}. Best ${Math.max(now, best)}.`;
  return best > 0 ? `No streak now. Best ${best}.` : 'Solve today’s puzzle to start a streak.';
}

// --- Sample data for /?screen=wall, matching design/screens/wall.png (Sunday 10 January 2027) ------------

// Tries for 1 to 9 January; the 3rd was missed. The picture is scrolled down past the 1st.
const SAMPLE_TRIES: Record<number, number> = { 1: 1, 2: 3, 4: 1, 5: 1, 6: 2, 7: 1, 8: 4, 9: 2 };

// Built in a throwaway store, so opening the sample never touches saved progress.
export function wallSample(): WallMonth {
  const mem = createStore(null);
  mem.update((d) => {
    for (const [date, tries] of Object.entries(SAMPLE_TRIES)) d.daily[String(FIRST_DAY + Number(date) - 1)] = { tries, solved: true, counts: true };
    d.daily[String(SAMPLE_SUNDAY)] = { tries: 9, solved: true, counts: true };
    d.streak = { best: 14 };
  });
  // The pictures use a made-up Sunday puzzle, and its own art.
  const w = wallMonth(undefined, mem, SAMPLE_SUNDAY, (day) => (isSunday(day) ? { ...SAMPLE_PUZZLE, day } as SundayPuzzle : samplePuzzle(day)));
  const days = w.days.map((d): WallDay => {
    const route = { ...d.route, params: { day: d.day } }; // the sample's today is not the real one
    return d.kind === 'sunday' ? { ...d, artDay: SAMPLE_ART_DAY, route } : { ...d, route };
  });
  // Only the picture has a December: there were no puzzles then. Its month opens the current one.
  return { ...w, days, previous: { month: '2026-12', name: 'December' } };
}
