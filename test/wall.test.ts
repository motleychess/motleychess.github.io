import { afterEach, describe, expect, test, vi } from 'vitest';
import { FIRST_DAY, isSunday } from '../src/game/daily';
import { foundHeadline, SAMPLE_ART_DAY, start } from '../src/game/hunt';
import { monthOf, streakLine, wallMonth, wallSample, type WallDay } from '../src/game/wall';
import { createStore, KEY, type DayResult } from '../src/store';

afterEach(() => vi.useRealTimers());
const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 864e5;
const withDays = (l: Record<number, DayResult>) => {
  const s = createStore(null);
  s.update((x) => { Object.assign(x.daily, l); });
  return s;
};
const none = () => createStore(null);
const one = (n: number, saved: DayResult) => wallMonth(monthOf(n), withDays({ [n]: saved }), n).days.at(-1)!;

describe('months', () => {
  test('the key of a day', () => {
    expect([FIRST_DAY, FIRST_DAY + 30, FIRST_DAY + 31, day(2028, 2, 29)].map(monthOf)).toEqual(['2027-01', '2027-01', '2027-02', '2028-02']);
  });
  test('the first month has none before it, and stops at today', () => {
    const w = wallMonth(undefined, none(), FIRST_DAY + 9);
    expect(w).toMatchObject({ month: '2027-01', name: 'January', year: 2027, previous: null });
    expect(w.days.map((d) => d.date)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(wallMonth(undefined, none(), FIRST_DAY).days).toHaveLength(1);
  });
  test('an earlier month is whole, also in a leap year', () => {
    const w = wallMonth('2028-02', none(), day(2028, 3, 5));
    expect(w).toMatchObject({ name: 'February', year: 2028, previous: { month: '2028-01', name: 'January' } });
    expect([w.days.length, w.days[0]!.day, w.days.at(-1)!.day]).toEqual([29, day(2028, 2, 1), day(2028, 2, 29)]);
    expect(wallMonth('2028-01', none(), day(2028, 3, 5)).previous).toEqual({ month: '2027-12', name: 'December' });
  });
  test('following "previous" from 2029 visits every day once, back to the first', () => {
    const now = day(2029, 3, 14), seen: number[] = [];
    for (let k: string | undefined = monthOf(now); k;) {
      const w = wallMonth(k, none(), now);
      seen.unshift(...w.days.map((d) => d.day));
      k = w.previous?.month;
    }
    expect(seen).toEqual(Array.from({ length: now - FIRST_DAY + 1 }, (_, i) => FIRST_DAY + i));
  });
  test('a bad or out-of-range month gives the current one', () => {
    for (const bad of [null, 5, '', '2027-1', '2027-13', '2027-00', '2026-12', '2027-04', '9999-01', {}, '__proto__']) {
      expect(wallMonth(bad, none(), day(2027, 3, 2)).month).toBe('2027-03');
    }
  });
});

describe('days', () => {
  test('a weekday: poster, label and route', () => {
    const w = wallMonth(undefined, withDays({ 20827: { tries: 2, solved: true } }), 20828);
    expect(w.days[8]).toMatchObject({
      kind: 'daily', day: 20827, date: 9, piece: 'n', n: 6, style: { palette: { name: 'Mint' } }, solved: true, result: 'Second',
      label: 'Saturday 9 January, six knights, solved on the second try', route: { name: 'daily-poster', params: { day: 20827 } },
    });
    expect(w.days[8]!.route.params).not.toHaveProperty('home');
    expect(w.days[9]!.route).toEqual({ name: 'sunday-poster', params: { day: 20828, home: true } });
  });
  test('weekday result words', () => {
    expect([1, 2, 3, 4, 5, 6, 40].map((tries) => one(20827, { tries, solved: true }).result))
      .toEqual(['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Got there', 'Got there']);
    expect(one(20827, { tries: 7, solved: true }).label).toMatch(/, solved in seven tries$/);
    expect(one(20827, { tries: 3, solved: false })).toMatchObject({ solved: false, result: '', label: 'Saturday 9 January, six knights, not solved yet' });
  });
  test('Sunday result words', () => {
    const word = (tries: number) => one(20828, { tries, solved: true });
    expect([1, 9, 20, 21, 60, 61, 0].map((n) => word(n).result)).toEqual(['One', 'Nine', 'Twenty', '21', '60', 'Got there', 'Got there']);
    expect(word(1).label).toMatch(/^Sunday 10 January, three hidden, found in one look$/);
    expect(word(9).label).toMatch(/found in nine looks$/);
    expect(one(20828, { tries: 5, solved: false })).toMatchObject({ lit: false, result: '', label: 'Sunday 10 January, three hidden, not found yet' });
  });
  test('the wall and the Sunday poster agree on damaged saves', () => {
    const hunts: DayResult[] = [
      { tries: 2, solved: true, hunt: { open: [], placed: [], woken: [], wrong: 9 } }, // solved, but not on its board
      { tries: 2, solved: false, hunt: { open: [1, 2, 3], placed: [[4, 15]], woken: [], wrong: 1 } },
      { tries: 2, solved: true },
    ];
    for (const h of hunts) {
      const s = withDays({ 20828: h }), st = start(20828, s), d = wallMonth(undefined, s, 20828).days[9] as WallDay & { kind: 'sunday' };
      expect([d.solved, d.lit]).toEqual([st.solved, st.solved]);
      if (st.solved) expect(d.result.toLowerCase()).toBe(foundHeadline(st.looks)[1]);
    }
    // A save that counted fewer looks than its board shows: both use the board.
    const p = start(20828, none()).puzzle;
    const s = withDays({ 20828: { tries: 1, solved: true, hunt: { open: [], placed: p.at.map((at, i) => [at, i]), woken: [p.at[0]!], wrong: 2 } } });
    expect(start(20828, s).looks).toBe(6);
    expect(wallMonth(undefined, s, 20828).days[9]!.result).toBe('Six');
  });
});

test('the streak line', () => {
  expect([streakLine(7, 14), streakLine(1, 1), streakLine(21, 21), streakLine(0, 14), streakLine(0, 0)]).toEqual([
    'Streak seven days. Best 14.', 'Streak one day. Best 1.', 'Streak 21 days. Best 21.', 'No streak now. Best 14.', 'Solve today’s puzzle to start a streak.',
  ]);
  const s = none();
  s.update((d) => { d.streak = { best: 5 }; for (const day of [20824, 20825, 20826]) d.daily[String(day)] = { tries: 1, solved: true, counts: true }; });
  expect([20826, 20827, 20828].map((n) => wallMonth(undefined, s, n).streak)).toEqual(['Streak three days. Best 5.', 'Streak three days. Best 5.', 'No streak now. Best 5.']);
});

test('the sample is the picture, and leaves saved progress alone', () => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
  const w = wallSample();
  vi.unstubAllGlobals();
  expect(m.has(KEY)).toBe(false);
  expect(w).toMatchObject({ name: 'January', year: 2027, streak: 'Streak seven days. Best 14.', previous: { name: 'December' } });
  expect(w.days.map((d) => d.date + ' ' + d.result)).toEqual(['1 First', '2 Third', '3 ', '4 First', '5 First', '6 Second', '7 First', '8 Fourth', '9 Second', '10 Nine']);
  expect(w.days.map((d) => (d.kind === 'daily' ? d.n + d.piece : d.pieces)).slice(1)).toEqual(['5b', 'qrnn', '4q', '7p', '6r', '2q', '3b', '6n', 'qrnn']);
  expect(w.days.filter((d) => d.kind === 'sunday').map((d) => [isSunday(d.day), d.artDay, d.lit, d.label])).toEqual([
    [true, SAMPLE_ART_DAY, false, 'Sunday 3 January, four hidden, not found yet'],
    [true, SAMPLE_ART_DAY, true, 'Sunday 10 January, four hidden, found in nine looks'],
  ]);
  expect(structuredClone(w)).toEqual(w);
});
