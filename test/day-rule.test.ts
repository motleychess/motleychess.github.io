// Step 10's day rule: which colour set and look each day has, and each reroll.
import { expect, test } from 'vitest';
import { LOOKS, lookOf, PALETTES, styleOfTheDay } from '../kit/src/poster.js';
import { dealOfDay, freshDeal, styleOf } from '../src/game/beat';
import { FIRST_DAY, isSunday, puzzleOf, styleOfDay } from '../src/game/daily';

const YEAR = Array.from({ length: 365 }, (_, i) => FIRST_DAY + i); // 2027
const tally = <T>(l: T[]) => l.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>());

test('"The same day must give the same style on every device": the rule depends on the day alone', () => {
  for (const day of [...YEAR, -400, 0, 100000, 4294967295 + 100000]) for (const piece of [undefined, 'p', 'n', 'b', 'r', 'q']) {
    expect(styleOfDay(day, piece)).toEqual(styleOfDay(day, piece));
  }
  // Pinned, so a change to the rule cannot slip by: it would change every poster and every reroll.
  const pinned = [20817, 20821, 20827, 20828, 20834].map((d) => { const s = styleOfDay(d); return [s.palette.name, s.look, s.flip, s.low]; });
  expect(pinned).toEqual([
    ['Plum', 'bands', false, true], ['Rust', 'tiles', false, true], ['Plum', 'tiles', true, false], ['Sky', 'sixteen', true, false], ['Black', 'parade', false, false],
  ]);
});

test('"Keep flip and low as they are", and tiles is true exactly when the look is tiles', () => {
  for (const day of YEAR) for (const piece of [undefined, 'r']) {
    const s = styleOfDay(day, piece), kit = styleOfTheDay(day);
    expect([s.flip, s.low]).toEqual([kit.flip, kit.low]);
    expect(s.tiles).toBe(s.look === 'tiles');
  }
});

test('"Use one rule for every day, choosing from all 18 sets": over 2027 each set comes up about evenly, and never two days running', () => {
  const sets = tally(YEAR.map((d) => styleOfDay(d).palette.name));
  expect(sets.size).toBe(18);
  for (const n of sets.values()) expect(n === 20 || n === 21 || n === 22, String(n)).toBe(true); // 365 / 18 = 20.3
  for (let day = FIRST_DAY - 3650; day < FIRST_DAY + 3650; day++) expect(styleOfDay(day).palette).not.toBe(styleOfDay(day + 1).palette);
});

test('"The six looks come up equally often on days": each about a sixth of 2027', () => {
  const looks = tally(YEAR.map((d) => styleOfDay(d).look));
  expect([...looks.keys()].sort()).toEqual([...LOOKS].sort());
  for (const n of looks.values()) expect(n === 60 || n === 61 || n === 62).toBe(true); // 365 / 6 = 60.8
  // On the real posters, puzzles and deals, rooks move some stripes to the others, fairly.
  for (const posters of [YEAR.flatMap((d) => { const p = puzzleOf(d); return p.kind === 'daily' ? [p.style.look] : []; }), YEAR.map((d) => dealOfDay(d).look.art)]) {
    const t = tally(posters), each = posters.length / 6;
    for (const look of LOOKS) expect(t.get(look)!, look).toBeGreaterThan(each * (look === 'stripes' ? 0.6 : 0.85));
    for (const look of LOOKS) expect(t.get(look)!, look).toBeLessThan(each * 1.25);
  }
});

test('"Rooks never use stripes: a rook day that would be stripes picks fairly from the other five"', () => {
  const instead: string[] = [];
  for (let day = FIRST_DAY - 3000; day < FIRST_DAY + 3000; day++) {
    const any = styleOfDay(day), rook = styleOfDay(day, 'r');
    expect(rook.look).not.toBe('stripes');
    if (any.look === 'stripes') instead.push(rook.look!);
    else expect(rook).toEqual(any); // only the striped days change, and only their look
  }
  const t = tally(instead);
  expect(t.size).toBe(5);
  for (const n of t.values()) expect(n).toBeGreaterThan((instead.length / 5) * 0.8);
  // The real rook posters of 2027.
  for (const day of YEAR) {
    const p = puzzleOf(day), d = dealOfDay(day);
    if (p.kind === 'daily' && p.piece === 'r') expect(p.style.look, String(day)).not.toBe('stripes');
    if (d.piece === 'r') expect(d.look.art, String(day)).not.toBe('stripes');
  }
});

test('"Sundays pick a colour set like any other day instead of always Black", and the game layer has it', () => {
  const sundays = YEAR.filter(isSunday), names = new Set<string>();
  for (const day of sundays) {
    const p = puzzleOf(day);
    if (p.kind !== 'sunday') throw new Error('expected a Sunday');
    expect(p.style).toEqual(styleOfDay(day));
    names.add(p.style.palette.name);
  }
  expect(names.size).toBeGreaterThan(12);
  expect(sundays.filter((d) => styleOfDay(d).palette.name === 'Black').length).toBeLessThan(8);
});

test('"A reroll picks a look from the same equal odds (rooks never stripes) and a set from all 18"', () => {
  const looks: string[] = [], sets = new Set<string>();
  for (let seed = 0; seed < 600; seed++) {
    const d = freshDeal(seed * 7919), style = styleOf(d);
    expect(freshDeal(seed * 7919)).toEqual(d);
    looks.push(style.look!);
    sets.add(style.palette.name);
    if (d.piece === 'r') expect(style.look).not.toBe('stripes');
    expect(lookOf(d.piece, style)).toBe(style.look); // the kit draws the look the deal names
  }
  const t = tally(looks);
  for (const look of LOOKS) expect(t.get(look)!, look).toBeGreaterThan(600 / 6 * (look === 'stripes' ? 0.6 : 0.8));
  expect(sets.size).toBe(PALETTES.length);
});
