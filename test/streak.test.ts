// Step 11, the rules half: Show me, the streak past midnight and with shown days, and the first-visit help flag.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { apply, ending } from '../kit/src/chess.js';
import { createStore, empty, upgrade, type Store } from '../src/store';
import { checkHunt, start as startHunt, tapSquare, tapTray } from '../src/game/hunt';
import {
  answer, canShow, helpSeen, isShown, markHelpSeen, play, restart, resultHeadline, SAMPLE_DAY, show, solvedParams, start, streakNow, targets,
  type Move, type PuzzleState,
} from '../src/game/puzzle';
import { wallMonth, monthOf } from '../src/game/wall';

const mem = () => createStore(null);
const at = (day: number) => { vi.useFakeTimers(); vi.setSystemTime(new Date(day * 864e5 + 12 * 36e5 + new Date().getTimezoneOffset() * 6e4)); };
afterEach(() => vi.useRealTimers());
const tabs = () => {
  const m = new Map<string, string>();
  const b = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  return [createStore(b), createStore(b)] as const;
};

// The sample day is a Saturday: 20824 to 20827 are Wednesday to Saturday, 20828 is a Sunday.
const D = 20825;
const WRONG: Move = [5, 40]; // on the sample day, queen to a3
function wrong(st: PuzzleState, s: Store, n = 1): PuzzleState {
  for (let k = 0; k < n; k++) {
    let m: Move | null = null;
    for (let i = 0; i < 64 && !m; i++) for (const t of targets(st, i)) if (st.phase !== 'first' || !(i === st.puzzle.from && t === st.puzzle.to)) {
      if (ending(apply(st.board, i, t), false) !== 'mate') { m = [i, t]; break; }
    }
    st = play(st, ...m!, s).state;
  }
  return st;
}
const found = (st: PuzzleState, s: Store) => answer(play(st, st.puzzle.from, st.puzzle.to, s).state);
function mate(st: PuzzleState, s: Store) {
  for (let i = 0; i < 64; i++) for (const t of targets(st, i)) if (ending(apply(st.board, i, t), false) === 'mate') return play(st, i, t, s).state;
  throw new Error('no mate');
}
const solve = (day: number, s: Store) => mate(found(start(day, s), s), s);
const shown = (day: number, s: Store) => show(wrong(start(day, s), s, 3), s);
const playOut = (st: PuzzleState, line: Move[]) => line.reduce((b, m) => apply(b, ...m) as typeof b, st.board);

describe('Show me: after three wrong tries on a weekday, the answer can be shown', () => {
  test('it is offered from the third wrong try, not before', () => {
    const s = mem();
    let st = start(SAMPLE_DAY, s);
    for (let n = 0; n < 3; n++) {
      expect(canShow(st)).toBe(false);
      expect(show(st, s)).toEqual({ line: [], state: st });
      st = play(st, ...WRONG, s).state;
    }
    expect(canShow(st)).toBe(true);
  });
  test('before the first move is found, it plays the right first move, the reply and the mate, and saves the day as shown', () => {
    const s = mem(), st = wrong(start(SAMPLE_DAY, s), s, 3), r = show(st, s);
    expect(r.line).toEqual([[5, 21], [2, 1], r.state.mate]);
    expect(r.state).toMatchObject({ phase: 'shown', tries: 3, first: [5, 21], answer: [2, 1], last: r.state.mate });
    expect(playOut(st, r.line)).toEqual(r.state.board);
    expect(ending(r.state.board, false)).toBe('mate');
    expect(s.get().daily[String(SAMPLE_DAY)]).toMatchObject({ tries: 3, solved: false, shown: true });
    expect(isShown(SAMPLE_DAY, s)).toBe(true);
  });
  test('after the first move is found it plays only the mate, the same mate either way', () => {
    const s = mem(), before = start(SAMPLE_DAY, mem());
    const fromFirst = show(wrong(before, mem(), 3), mem()).state;
    const st = wrong(found(wrong(start(SAMPLE_DAY, s), s, 2), s), s, 1);
    expect(st.phase).toBe('finish');
    const r = show(st, s);
    expect(r.line).toEqual([fromFirst.mate]);
    expect(playOut(st, r.line)).toEqual(fromFirst.board);
  });
  test('it works from the saved position after a reload, and after Start again once the move is found again', () => {
    const s = mem();
    found(wrong(start(SAMPLE_DAY, s), s, 3), s);
    const reloaded = start(SAMPLE_DAY, s);
    expect(reloaded.phase).toBe('finish');
    expect(show(reloaded, mem()).line).toHaveLength(1);
    const again = found(restart(reloaded, s), s);
    expect(again.tries).toBe(3);
    const r = show(again, s);
    expect(r.line).toHaveLength(1);
    expect(playOut(again, r.line)).toEqual(r.state.board);
    const s2 = mem(), back = restart(found(wrong(start(SAMPLE_DAY, s2), s2, 3), s2), s2);
    expect(show(back, s2).line).toHaveLength(3);
  });
  test('a shown day is final: it reopens shown, and moves, Start again and Show me do nothing', () => {
    const s = mem(), { state } = shown(SAMPLE_DAY, s), saved = JSON.stringify(s.get());
    const again = start(SAMPLE_DAY, s);
    expect(again).toEqual(state);
    expect(canShow(again)).toBe(false);
    expect(play(again, ...WRONG, s).outcome).toBe('illegal');
    expect(restart(again, s)).toBe(again);
    expect(JSON.stringify(s.get())).toBe(saved);
  });
  test('the result reads "Shown it", with the mating piece', () => {
    const s = mem(), { state } = shown(SAMPLE_DAY, s), p = solvedParams(state, s);
    expect(p).toMatchObject({ day: SAMPLE_DAY, tries: 3, firstPiece: 'q', firstTo: 21, shown: true });
    expect(p.matePiece).toBe(state.board[state.mate![1]]!.toLowerCase());
    expect(resultHeadline(p.tries, p.shown)).toEqual(['Shown', 'it']);
    expect(resultHeadline(3)).toEqual(['Third', 'try']);
    expect(solvedParams(solve(SAMPLE_DAY, mem()), mem()).shown).toBeUndefined();
  });
  test('a day solved in another tab before Show me is pressed stays solved, not shown', () => {
    const [one, two] = tabs(), stale = wrong(start(SAMPLE_DAY, one), one, 3);
    mate(found(start(SAMPLE_DAY, two), two), two);
    const r = show(stale, one);
    expect(r.line).toEqual([]);
    expect(r.state.phase).toBe('solved');
    expect(one.get().daily[String(SAMPLE_DAY)]).toMatchObject({ solved: true });
    expect(one.get().daily[String(SAMPLE_DAY)]!.shown).toBeUndefined();
  });
  test('a shown day stays shown when a stale tab plays on, or shows it again', () => {
    const [one, two] = tabs(), stale = found(wrong(start(SAMPLE_DAY, one), one, 3), one);
    const first = shown(SAMPLE_DAY, two), saved = structuredClone(two.get());
    mate(stale, one);
    restart(stale, one);
    expect(one.get()).toEqual(saved);
    const again = show(stale, one);
    expect(again.state).toEqual(first.state);
    expect(again.line).toEqual([first.state.mate]);
  });
});

describe('the streak: a day counts if started on its date and solved before the end of the next day', () => {
  test('solved on its date, it counts, and records the day it was started', () => {
    const s = mem();
    at(D); solve(D, s);
    expect(s.get().daily[String(D)]).toMatchObject({ solved: true, started: D, counts: true });
    expect(streakNow(D, s)).toBe(1);
  });
  test('a shown day in the middle of a run neither adds to it nor breaks it', () => {
    const s = mem();
    at(D - 1); solve(D - 1, s);
    at(D); shown(D, s);
    at(D + 1); solve(D + 1, s);
    expect(streakNow(D + 1, s)).toBe(2);
    expect(s.get().streak.best).toBe(2);
  });
  test('a day shown today keeps yesterday’s run alive, today and tomorrow', () => {
    const s = mem();
    at(D - 2); solve(D - 2, s);
    at(D - 1); solve(D - 1, s);
    at(D); shown(D, s);
    expect(streakNow(D, s)).toBe(2);
    expect(streakNow(D + 1, s)).toBe(2);
    expect(streakNow(D + 2, s)).toBe(0);
  });
  test('a day solved the next day, after that day was solved first, joins the run', () => {
    const s = mem();
    at(D - 1); solve(D - 1, s);
    at(D); wrong(start(D, s), s);
    expect(streakNow(D, s)).toBe(1);
    at(D + 1);
    expect(streakNow(D + 1, s)).toBe(1); // D can still count: the run of D - 1 stands
    solve(D + 1, s);
    expect(streakNow(D + 1, s)).toBe(2);
    solve(D, s);
    expect(s.get().daily[String(D)]).toMatchObject({ started: D, counts: true });
    expect(streakNow(D + 1, s)).toBe(3);
    expect(s.get().streak.best).toBe(3);
  });
  test('a past day first started later never counts', () => {
    const s = mem();
    at(D - 1); solve(D - 1, s);
    at(D + 1); solve(D, s);
    expect(s.get().daily[String(D)]).toMatchObject({ solved: true, started: D + 1 });
    expect(s.get().daily[String(D)]!.counts).toBeUndefined();
    expect(streakNow(D + 1, s)).toBe(0);
  });
  test('once its window closes unsolved, a started day breaks the streak, and solving it later does not count', () => {
    const s = mem();
    at(D - 1); solve(D - 1, s);
    at(D); wrong(start(D, s), s);
    at(D + 1); solve(D + 1, s);
    expect(streakNow(D + 1, s)).toBe(2);
    at(D + 2);
    expect(streakNow(D + 2, s)).toBe(1);
    solve(D, s);
    expect(s.get().daily[String(D)]!.counts).toBeUndefined();
    expect(streakNow(D + 2, s)).toBe(1);
    expect(s.get().streak.best).toBe(2);
  });
  test('a Sunday started on its date and solved past midnight counts', () => {
    const SUN = 20828, s = mem();
    at(SUN - 1); solve(SUN - 1, s);
    at(SUN);
    const p = startHunt(SUN, s).puzzle, empty36 = [...Array(36).keys()].find((q) => !p.open.includes(q) && !p.at.includes(q))!;
    const st = tapSquare(startHunt(SUN, s), empty36, s).state;
    expect(s.get().daily[String(SUN)]).toMatchObject({ started: SUN, solved: false });
    at(SUN + 1);
    expect(streakNow(SUN + 1, s)).toBe(1);
    let h = st;
    st.puzzle.at.forEach((q, slot) => { h = tapSquare(tapTray(h, slot, s).state, q, s).state; });
    expect(checkHunt(h, s).outcome).toBe('solved');
    expect(s.get().daily[String(SUN)]).toMatchObject({ solved: true, started: SUN, counts: true });
    expect(streakNow(SUN + 1, s)).toBe(2);
  });
  test('today’s day, unstarted or started, never breaks it', () => {
    const s = mem();
    at(D - 1); solve(D - 1, s);
    expect(streakNow(D, s)).toBe(1);
    at(D); wrong(start(D, s), s);
    expect(streakNow(D, s)).toBe(1);
  });
});

describe('the wall', () => {
  test('a shown day stays dark, and says it was shown', () => {
    const s = mem();
    at(SAMPLE_DAY); shown(SAMPLE_DAY, s);
    const d = wallMonth(monthOf(SAMPLE_DAY), s, SAMPLE_DAY).days.at(-1)!;
    expect(d).toMatchObject({ day: SAMPLE_DAY, solved: false, result: '' });
    expect(d.label).toMatch(/, shown the answer$/);
  });
});

describe('saved data', () => {
  test('a record from before step 11 keeps its streak: the days of the old run count, older solved days do not', () => {
    const old = { v: 1, daily: { [D - 3]: { tries: 1, solved: true }, [D - 1]: { tries: 2, solved: true }, [D]: { tries: 1, solved: true } }, streak: { current: 2, best: 5, lastDay: D } };
    const s = upgrade(old);
    expect(s.streak).toEqual({ best: 5 });
    expect(s.daily[String(D)]).toEqual({ tries: 1, solved: true, counts: true });
    expect(s.daily[String(D - 3)]).toEqual({ tries: 1, solved: true });
    expect(upgrade(JSON.parse(JSON.stringify(s)))).toEqual(s); // upgrading again changes nothing
    const store = mem();
    store.update((x) => { Object.assign(x, s); });
    expect(streakNow(D + 1, store)).toBe(2);
  });
  test('the new marks are kept when they make sense, and dropped when not', () => {
    const s = upgrade({ v: 1, daily: {
      1: { tries: 3, solved: false, shown: true, started: 1 }, 2: { tries: 1, solved: true, counts: true, started: 2 },
      3: { tries: 3, solved: true, shown: true, counts: 'yes', started: -4 }, 4: { tries: 1, solved: false, counts: true, started: 1.5 },
    } });
    expect(s.daily).toEqual({
      1: { tries: 3, solved: false, shown: true, started: 1 }, 2: { tries: 1, solved: true, counts: true, started: 2 },
      3: { tries: 3, solved: true }, 4: { tries: 1, solved: false },
    });
  });
});

describe('the Daily board’s hint, until the first move', () => {
  test('it is not seen at first, is remembered once seen, and survives an upgrade', () => {
    expect(empty().seen.help).toBe(false);
    const s = mem();
    expect(helpSeen(s)).toBe(false);
    markHelpSeen(s);
    expect(helpSeen(s)).toBe(true);
    expect(upgrade({ ...s.get() }).seen.help).toBe(true);
    expect(upgrade({ v: 1, seen: { rules: true, help: 'yes' } }).seen).toEqual({ rules: true, help: false });
  });
});
