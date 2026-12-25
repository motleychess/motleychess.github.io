import { afterEach, describe, expect, test, vi } from 'vitest';
import heads from '../kit/data/headlines.json';
import sundays from '../kit/data/sundays.json';
import { armyOf, check, clues, sundayArt } from '../kit/src/hidden.js';
import { SHAPES } from '../kit/src/poster.js';
import { createStore, KEY, upgrade, type DayResult, type Store } from '../src/store';
import { answer, play, start as startPuzzle, streakNow, targets } from '../src/game/puzzle';
import { apply, ending } from '../kit/src/chess.js';
import {
  armyInWords, canCheck, catchUp, cells, checkHunt, figure, foundHeadline, foundNote, foundParams, huntHeadline, huntNote, huntSample, markRulesSeen,
  rulesSeen, SAMPLE_ART_DAY, SAMPLE_FOUND, SAMPLE_OVER_PAR, SAMPLE_PUZZLE, SAMPLE_SUNDAY, start, tapSquare, tapTray, tray,
  type FoundParams, type HuntSample, type HuntState,
} from '../src/game/hunt';

// The sample puzzle: queen 9, rook 25, knights 13 and 28. Slots: queen 0, rook 1, knights 2 and 3.
const DAY = SAMPLE_SUNDAY, KEY_DAY = String(DAY);
const at = (day: number) => { vi.useFakeTimers(); vi.setSystemTime(new Date(day * 864e5 + 12 * 36e5 + new Date().getTimezoneOffset() * 6e4)); };
afterEach(() => vi.useRealTimers());

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const tabs = () => { const b = memory(); return [createStore(b), createStore(b)] as const; };
const begin = (s: Store) => start(DAY, s, SAMPLE_PUZZLE);
const open = (st: HuntState, s: Store, ...l: number[]) => l.reduce((x, sq) => tapSquare(x, sq, s).state, st);
const put = (st: HuntState, s: Store, ...l: [slot: number, sq: number][]) => l.reduce((x, [slot, sq]) => tapSquare(tapTray(x, slot, s).state, sq, s).state, st);
const RIGHT: [number, number][] = [[0, 9], [1, 25], [2, 13], [3, 28]];
const WRONG: [number, number][] = [[0, 9], [1, 25], [2, 13], [3, 27]];
const fresh = () => { const s = createStore(null); return { s, st: begin(s) }; };
const sampleState = (n: HuntSample) => huntSample(n).state;
const states = (st: HuntState) => tray(st).map((t) => t.state);
const board = ({ looks, opened, placed, wrongChecks, checked, solved }: HuntState) => ({ looks, opened, placed, wrongChecks, checked, solved });

describe('Hidden army on a 6 x 6 board', () => {
  test('four squares start open and are free', () => {
    const { s, st } = fresh();
    expect(cells(st)).toHaveLength(36);
    expect(cells(st).flatMap((c, i) => (c.kind === 'number' ? [[i, c.n]] : []))).toEqual([[0, 1], [14, 1], [23, 1], [32, 1]]);
    expect(st.looks).toBe(0);
    expect(tapSquare(st, 14, s)).toEqual({ state: st, outcome: 'none' });
    expect(s.get().daily).toEqual({});
  });
  test('tapping a closed square opens it and costs one look', () => {
    const { s, st } = fresh(), r = tapSquare(st, 21, s);
    expect(r.outcome).toBe('opened');
    expect(r.state).toMatchObject({ looks: 1, opened: [21], event: { kind: 'opened', at: 21, n: 2 } });
    expect(cells(r.state)[21]).toEqual({ kind: 'number', n: 2, red: false, last: true });
    expect(tapSquare(r.state, 21, s)).toEqual({ state: r.state, outcome: 'none' });
  });
  test('opening a square with a piece on it wakes the piece: revealed, placed, three extra looks', () => {
    const { s, st } = fresh(), r = tapSquare(st, 25, s);
    expect(r.outcome).toBe('woke');
    expect(r.state.looks).toBe(4);
    expect(r.state.event).toEqual({ kind: 'woke', at: 25, piece: 'r', before: 1 });
    expect(cells(r.state)[25]).toEqual({ kind: 'piece', piece: 'r', woken: true, last: true });
    expect(states(r.state)).toEqual(['free', 'woken', 'free', 'free']);
  });
  test('a woken piece is fixed: it cannot be picked up from the board or the tray', () => {
    const { s, st } = fresh(), woke = open(st, s, 25);
    expect(tapSquare(woke, 25, s)).toEqual({ state: woke, outcome: 'none' });
    expect(tapTray(woke, 1, s)).toEqual({ state: woke, outcome: 'none' });
  });
  test('to place a piece, pick it from the tray and tap a closed square; it is free', () => {
    const { s, st } = fresh(), p = tapTray(st, 0, s);
    expect(p.outcome).toBe('picked');
    expect(states(p.state)[0]).toBe('picked');
    const r = tapSquare(p.state, 9, s);
    expect(r.outcome).toBe('placed');
    expect(r.state).toMatchObject({ looks: 0, picked: null, placed: [{ at: 9, slot: 0, woken: false }] });
    expect(states(r.state)[0]).toBe('placed');
  });
  test('a piece can be placed on a hidden piece without waking it', () => {
    const { s, st } = fresh(), r = put(st, s, [0, 25]);
    expect(r).toMatchObject({ looks: 0, event: { kind: 'placed', piece: 'q' } });
  });
  test('tapping the picked tray piece again puts it down, and another tray piece swaps', () => {
    const { s, st } = fresh(), q = tapTray(st, 0, s).state, n = tapTray(q, 2, s);
    expect(n.outcome).toBe('picked');
    expect(states(n.state)).toEqual(['free', 'free', 'picked', 'free']);
    const down = tapTray(n.state, 2, s);
    expect(down.outcome).toBe('put-down');
    expect(down.state.picked).toBeNull();
    expect(huntHeadline(down.state)).toEqual(['Open a', 'square']);
  });
  test('tapping a placed piece picks it up again, off the board', () => {
    const { s, st } = fresh(), r = tapSquare(put(st, s, [0, 8]), 8, s);
    expect(r.outcome).toBe('picked');
    expect(r.state).toMatchObject({ picked: 0, placed: [], looks: 0 });
    expect(cells(r.state)[8]).toEqual({ kind: 'closed' });
    expect(tapSquare(r.state, 9, s).state.placed).toEqual([{ at: 9, slot: 0, woken: false }]);
  });
  test('a picked-up piece cannot go on an open or occupied square', () => {
    const { s, st } = fresh(), p = tapTray(put(open(st, s, 7, 25), s, [0, 9]), 2, s).state;
    for (const sq of [0, 7, 9, 25]) expect(tapSquare(p, sq, s)).toEqual({ state: p, outcome: 'none' });
  });
  test('taps off the board or the tray do nothing', () => {
    const { s, st } = fresh();
    for (const n of [-1, 36, 1.5, NaN]) expect(tapSquare(st, n, s).outcome).toBe('none');
    for (const n of [-1, 4, 0.5]) expect(tapTray(st, n, s).outcome).toBe('none');
  });
});

describe('waking a piece when all of its kind are placed', () => {
  test('the placed one returns to the tray and the woken one takes its slot', () => {
    const { s, st } = fresh(), r = open(put(st, s, [1, 24]), s, 25);
    expect(r.placed).toEqual([{ at: 25, slot: 1, woken: true }]);
    expect(cells(r)[24]).toEqual({ kind: 'closed' });
    expect(r.looks).toBe(4);
  });
  test('of two knights, the most recently placed one returns', () => {
    const { s, st } = fresh(), r = open(put(st, s, [3, 1], [2, 2]), s, 13);
    expect(r.placed).toEqual([{ at: 1, slot: 3, woken: false }, { at: 13, slot: 2, woken: true }]);
  });
  test('with one knight still in the tray, no placed knight returns', () => {
    const { s, st } = fresh(), r = open(put(st, s, [2, 1]), s, 13);
    expect(r.placed).toEqual([{ at: 1, slot: 2, woken: false }, { at: 13, slot: 3, woken: true }]);
  });
  test('a woken knight never returns: the guess does, even when it was placed first', () => {
    const { s, st } = fresh(), r = open(put(st, s, [2, 1]), s, 13, 28);
    expect(r.placed.map((x) => [x.at, x.woken])).toEqual([[13, true], [28, true]]);
    expect(states(r)).toEqual(['free', 'free', 'woken', 'woken']);
    expect(r.looks).toBe(8);
  });
  test('with the whole army placed, all four are still placed and Check still works', () => {
    const { s, st } = fresh(), all = put(st, s, [0, 9], [2, 13], [3, 28], [1, 24]);
    expect(canCheck(all)).toBe(true);
    const r = open(all, s, 25);
    expect(r.event).toEqual({ kind: 'all', at: 25, woke: 'r' });
    expect(canCheck(r)).toBe(true);
    expect(checkHunt(r, s).outcome).toBe('solved');
  });
});

describe('Check works once every piece is placed', () => {
  test('before that it does nothing', () => {
    const { s, st } = fresh(), three = put(st, s, [0, 9], [1, 25], [2, 13]);
    expect(canCheck(three)).toBe(false);
    expect(checkHunt(three, s)).toEqual({ state: three, outcome: 'none' });
  });
  test('right: solved, at no cost; two knights can swap', () => {
    const { s, st } = fresh(), r = checkHunt(put(open(st, s, 7), s, [0, 9], [1, 25], [2, 28], [3, 13]), s);
    expect(r.outcome).toBe('solved');
    expect(r.state).toMatchObject({ solved: true, looks: 1, wrongChecks: 0 });
    expect(s.get().daily[KEY_DAY]).toMatchObject({ tries: 1, solved: true });
  });
  test('a wrong check costs one look, and numbers that do not fit turn red until the next action', () => {
    const st = sampleState('sunday-wrong'), s = createStore(null);
    expect(st).toMatchObject({ looks: 10, wrongChecks: 1, solved: false });
    expect([...st.red].sort((a, b) => a - b)).toEqual([14, 16, 23, 32, 33]);
    expect(cells(st).flatMap((c, i) => (c.kind === 'number' && c.red ? [i] : []))).toEqual([14, 16, 23, 32, 33]);
    let live = checkHunt(put(begin(s), s, ...WRONG), s).state;
    expect(live.red.length).toBeGreaterThan(0);
    live = tapSquare(live, 27, s).state;
    expect(live.red).toEqual([]);
  });
  test('wrong with every number fitting: nothing is red, and the note names the cost', () => {
    // 13, 19 and 24 all fit every number in the pictures as the second knight, but only 28 is right.
    const { s, st } = fresh(), r = checkHunt(put(open(st, s, 7, 16, 21, 34, 3, 10, 5, 18, 33), s, [0, 9], [1, 25], [2, 13], [3, 19]), s);
    expect(r.outcome).toBe('wrong');
    expect(r.state).toMatchObject({ red: [], looks: 10 });
    expect(huntNote(r.state)).toEqual(['One extra look.', 'Every number fits.']);
  });
  test('checking the same wrong army again is free and changes nothing', () => {
    const { s, st } = fresh(), first = checkHunt(put(st, s, ...WRONG), s).state, saved = JSON.stringify(s.get());
    expect(first).toMatchObject({ looks: 1, wrongChecks: 1, event: { kind: 'wrong' } });
    for (let n = 0; n < 3; n++) expect(checkHunt(first, s)).toEqual({ state: first, outcome: 'none' });
    for (let i = 0; i < 4; i++) expect(tapTray(first, i, s).state).toBe(first); // every tray piece is on the board
    expect(tapSquare(first, 14, s).state).toBe(first); // an open square
    expect(checkHunt(first, s).state.red).toEqual(first.red);
    expect(JSON.stringify(s.get())).toBe(saved);
  });
  test('any real change makes the next wrong check cost a look again', () => {
    const changes: [string, number, (st: HuntState, s: Store) => HuntState][] = [
      ['opening', 1, (st, s) => open(st, s, 7)],
      ['picking a placed piece up and putting it back', 0, (st, s) => open(st, s, 27, 27)],
      ['placing somewhere else', 0, (st, s) => open(st, s, 27, 26)],
      ['waking', 4, (st, s) => open(st, s, 28, 9, 8)], // the knight wakes and takes the guess's slot; then the queen is moved
    ];
    for (const [name, cost, go] of changes) {
      const { s, st } = fresh(), changed = go(checkHunt(put(st, s, ...WRONG), s).state, s);
      expect(changed, name).toMatchObject({ checked: false, red: [], looks: 1 + cost });
      expect(checkHunt(changed, s), name).toMatchObject({ outcome: 'wrong', state: { looks: 2 + cost, wrongChecks: 2 } });
    }
  });
  test('nothing can change once solved', () => {
    const { s, st } = fresh(), done = checkHunt(put(st, s, ...RIGHT), s).state, saved = JSON.stringify(s.get());
    for (let i = 0; i < 36; i++) expect(tapSquare(done, i, s)).toEqual({ state: done, outcome: 'none' });
    for (let i = 0; i < 4; i++) expect(tapTray(done, i, s)).toEqual({ state: done, outcome: 'none' });
    expect(checkHunt(done, s)).toEqual({ state: done, outcome: 'none' });
    expect(JSON.stringify(s.get())).toBe(saved);
  });
});

describe('a reload keeps the hunt', () => {
  const reload = (after: (st: HuntState, s: Store) => HuntState) => {
    const b = memory(), s = createStore(b);
    const before = after(begin(s), s);
    return { before, now: begin(createStore(b)) };
  };
  test('after opening, placing, waking, all placed and a wrong check', () => {
    const stages: ((st: HuntState, s: Store) => HuntState)[] = [
      (st) => st,
      (st, s) => open(st, s, 7, 16),
      (st, s) => put(open(st, s, 7), s, [3, 13]),
      (st, s) => open(put(open(st, s, 7), s, [3, 13]), s, 25),
      (st, s) => put(open(st, s, 7), s, ...WRONG),
      (st, s) => checkHunt(put(open(st, s, 7), s, ...WRONG), s).state,
      (st, s) => checkHunt(put(open(st, s, 7, 25), s, [0, 9], [2, 13], [3, 28]), s).state,
    ];
    for (const stage of stages) {
      const { before, now } = reload(stage);
      expect(board(now)).toEqual(board(before));
    }
  });
  test('a picked-up piece is back in the tray', () => {
    const { now } = reload((st, s) => tapSquare(put(st, s, [0, 9]), 9, s).state);
    expect(now).toMatchObject({ picked: null, placed: [] });
    expect(states(now)[0]).toBe('free');
  });
  test('with all placed it asks "Sure?" again, and a solved day comes back solved with the same result', () => {
    expect(huntHeadline(reload((st, s) => put(st, s, ...WRONG)).now)).toEqual(['All four', 'placed']);
    const b = memory(), s = createStore(b);
    const done = checkHunt(put(open(begin(s), s, 7, 25), s, [0, 9], [2, 13], [3, 28]), s).state;
    const again = createStore(b);
    expect(foundParams(begin(again), again)).toEqual(foundParams(done, s));
    expect(foundParams(done, s)).toMatchObject({ looks: 5, woken: 'r', wrongChecks: 0, par: 10 });
  });
  test('a wrong check comes back as "Not quite" with the same red numbers, and the same check stays free', () => {
    const { before, now } = reload((st, s) => checkHunt(put(open(st, s, 7, 16), s, ...WRONG), s).state);
    expect(before.red.length).toBeGreaterThan(0);
    expect(now).toEqual(before);
    expect(huntHeadline(now)).toEqual(['Not', 'quite']);
    const b = memory(), s = createStore(b), wrong = checkHunt(put(begin(s), s, ...WRONG), s).state, later = createStore(b);
    expect(checkHunt(begin(later), later)).toEqual({ state: wrong, outcome: 'none' });
    open(begin(later), later, 27, 27); // up, and back on the same square
    expect(huntHeadline(begin(createStore(b)))).toEqual(['All four', 'placed']);
  });
  test('the hunt still works for this visit when storage is blocked', () => {
    const no = () => { throw new Error('SecurityError'); };
    const s = createStore({ getItem: no, setItem: no });
    expect(checkHunt(put(open(begin(s), s, 7), s, ...RIGHT), s).state).toMatchObject({ solved: true, looks: 1 });
  });
  test('looks made while storage was full are saved once there is room', () => {
    const b = memory(), write = b.setItem, s = createStore(b);
    b.setItem = () => { throw new Error('QuotaExceededError'); };
    let st = open(begin(s), s, 7, 25);
    b.setItem = write;
    st = open(st, s, 16);
    expect(board(begin(createStore(b)))).toEqual(board(st));
    expect(st.looks).toBe(6);
  });
});

describe('damaged or impossible saves', () => {
  const HUNT = { open: [7], placed: [[25, 1]], woken: [25], wrong: 1 };
  const load = (hunt: unknown, tries = 6, solved = false) => {
    const b = memory();
    b.setItem(KEY, JSON.stringify({ v: 1, daily: { [KEY_DAY]: { tries, solved, hunt } } }));
    return begin(createStore(b));
  };
  test('a good hunt is read back', () => {
    expect(load(HUNT)).toMatchObject({ looks: 6, opened: [7], placed: [{ at: 25, slot: 1, woken: true }], wrongChecks: 1 });
  });
  test('the store drops a hunt with the wrong shape and keeps the day', () => {
    const bad: unknown[] = [
      null, 7, '<b>', [], {}, { ...HUNT, open: 'x' }, { ...HUNT, open: [36] }, { ...HUNT, open: [-1] }, { ...HUNT, open: [7, 7] }, { ...HUNT, open: [25] },
      { ...HUNT, placed: [25] }, { ...HUNT, placed: [[25, 1], [25, 2]] }, { ...HUNT, placed: [[25, 1], [3, 1]] }, { ...HUNT, placed: [[25, 1.5]] },
      { ...HUNT, woken: [9] }, { ...HUNT, woken: [25, 25] }, { ...HUNT, wrong: -1 }, { ...HUNT, wrong: '1' }, { ...HUNT, wrong: undefined },
    ];
    for (const hunt of bad) expect(upgrade({ v: 1, daily: { 5: { tries: 6, solved: false, hunt } } }).daily).toEqual({ 5: { tries: 6, solved: false } });
  });
  test('a hunt that cannot happen on this puzzle starts again, but looks are never refunded', () => {
    const impossible = [
      { ...HUNT, open: [9] }, // the queen's square shown as a number
      { ...HUNT, open: [14] }, // already open at the start
      { ...HUNT, placed: [[25, 1], [14, 0]] }, // a piece on an open square
      { ...HUNT, placed: [[25, 4]] }, // a fifth piece
      { ...HUNT, placed: [[25, 0]] }, // the wrong piece woken
      { ...HUNT, placed: [[24, 1]], woken: [24] }, // nobody there to wake
    ];
    for (const h of impossible) expect(load(h)).toMatchObject({ looks: 6, opened: [], placed: [], wrongChecks: 0, solved: false });
  });
  test('the mark of a wrong check is believed only when it can be true', () => {
    const wrong = { open: [], placed: [[9, 0], [25, 1], [13, 2], [27, 3]], woken: [], wrong: 1 };
    expect(load({ ...wrong, checked: true })).toMatchObject({ checked: true, event: { kind: 'wrong' } });
    expect(load(wrong)).toMatchObject({ checked: false, event: { kind: 'all' } }); // a save from before the mark
    for (const checked of [false, 1, 'true', null, {}]) expect(load({ ...wrong, checked })).toMatchObject({ checked: false, placed: { length: 4 } });
    expect(load({ ...wrong, wrong: 0, checked: true }).checked).toBe(false);
    expect(load({ ...wrong, placed: wrong.placed.slice(0, 3), checked: true })).toMatchObject({ checked: false, event: { kind: 'start' } });
    const right = load({ ...wrong, placed: [[9, 0], [25, 1], [13, 2], [28, 3]], checked: true });
    expect(right.checked).toBe(false);
    expect(load({ ...wrong, placed: [[9, 0], [25, 1], [13, 2], [28, 3]], checked: true }, 6, true)).toMatchObject({ checked: false, solved: true });
  });
  test('looks lower than the hunt itself cost are corrected', () => {
    expect(load(HUNT, 0).looks).toBe(6);
  });
  test('a solved day stays solved without its hunt, and does not claim nobody was woken', () => {
    for (const h of [undefined, HUNT]) {
      const st = load(h, 9, true), s = createStore(null);
      expect(st).toMatchObject({ solved: true, looks: 9 });
      expect(st.placed.map((x) => x.at)).toEqual(SAMPLE_PUZZLE.at);
      expect(foundNote(foundParams(st, s))).toEqual(['Nine looks.', 'Par was ten.']);
      expect(foundNote({ ...foundParams(st, s), looks: 16 })).toEqual(['Six over par.']);
    }
  });
  test('weekday records and existing saves keep working', () => {
    const daily: Record<string, DayResult> = { 20827: { tries: 2, solved: true, mate: [43, 37] }, 20826: { tries: 1, solved: false, found: true } };
    expect(upgrade({ v: 1, daily }).daily).toEqual(daily);
  });
  test('a weekday has no hunt', () => {
    expect(() => start(20827, createStore(null))).toThrow('not a Sunday');
  });
});

describe('two tabs on the same Sunday', () => {
  test('squares opened and pieces placed in both tabs all count', () => {
    const [one, two] = tabs();
    const a = begin(one), b = begin(two);
    open(a, one, 7);
    const r = put(open(b, two, 16), two, [0, 9]);
    expect(r).toMatchObject({ looks: 2, opened: [7, 16] });
    const back = open(a, one, 21);
    expect(back).toMatchObject({ looks: 3, opened: [7, 16, 21], placed: [{ at: 9, slot: 0 }] });
  });
  test('opening a square that the other tab opened costs nothing', () => {
    const [one, two] = tabs(), stale = begin(one);
    open(begin(two), two, 7);
    const r = tapSquare(stale, 7, one);
    expect(r.outcome).toBe('none');
    expect(r.state).toMatchObject({ looks: 1, opened: [7] });
  });
  test('picking up a piece the other tab has removed never opens the square under it', () => {
    const [one, two] = tabs(), stale = put(begin(one), one, [1, 25]);
    tapSquare(begin(two), 25, two);
    const r = tapSquare(stale, 25, one);
    expect(r).toMatchObject({ outcome: 'none', state: { looks: 0, placed: [] } });
  });
  test('placing a piece the other tab has placed changes nothing; a second knight takes the free slot', () => {
    const [one, two] = tabs();
    const q = tapTray(begin(one), 0, one).state, n = tapTray(begin(one), 2, one).state;
    put(begin(two), two, [0, 9], [2, 13]);
    expect(tapSquare(q, 10, one)).toMatchObject({ outcome: 'none', state: { picked: null, placed: [{ at: 9 }, { at: 13 }] } });
    expect(tapSquare(n, 28, one).state.placed.map((x) => [x.at, x.slot])).toEqual([[9, 0], [13, 2], [28, 3]]);
  });
  test('a wrong check is not charged when the other tab has moved a piece', () => {
    const [one, two] = tabs(), stale = put(begin(one), one, ...WRONG);
    tapSquare(begin(two), 27, two);
    expect(checkHunt(stale, one)).toMatchObject({ outcome: 'none', state: { looks: 0, wrongChecks: 0 } });
  });
  test('an army the other tab has checked is not charged twice, and shows as "Not quite"', () => {
    const [one, two] = tabs(), stale = put(begin(one), one, ...WRONG);
    const wrong = checkHunt(begin(two), two).state;
    expect(catchUp(stale, one)).toMatchObject({ looks: 1, red: wrong.red, event: { kind: 'wrong' } });
    expect(checkHunt(stale, one)).toMatchObject({ outcome: 'none', state: { looks: 1, wrongChecks: 1, red: wrong.red, event: { kind: 'wrong' } } });
  });
  test('checking again on a "Not quite" screen is free even if the other tab has changed the hunt', () => {
    const [one, two] = tabs(), stale = checkHunt(put(begin(one), one, ...WRONG), one).state;
    open(begin(two), two, 7);
    const r = checkHunt(stale, one);
    expect(r).toMatchObject({ outcome: 'none', state: { looks: 2, wrongChecks: 1, checked: false, event: { kind: 'all' } } });
    expect(checkHunt(r.state, one)).toMatchObject({ outcome: 'wrong', state: { looks: 3, wrongChecks: 2 } });
  });
  test('the right answer on screen solves the day even if the other tab has moved a piece, and keeps who woke', () => {
    const [one, two] = tabs(), stale = put(begin(one), one, ...RIGHT);
    open(begin(two), two, 25); // picks the rook up
    open(begin(two), two, 25); // wakes it
    tapSquare(begin(two), 28, two);
    expect(checkHunt(stale, one)).toMatchObject({ outcome: 'solved', state: { looks: 4, solved: true } });
    expect(foundParams(begin(two), two).woken).toBe('r');
  });
  test('a solved day stays solved, and looks and streak do not change', () => {
    at(DAY);
    const [one, two] = tabs(), stale = begin(one), staleAll = put(begin(one), one, ...WRONG);
    tapSquare(begin(two), 27, two);
    checkHunt(put(begin(two), two, [3, 28]), two);
    const saved = JSON.stringify(two.get());
    for (const r of [tapSquare(stale, 7, one), tapTray(stale, 0, one), checkHunt(staleAll, one), tapSquare(staleAll, 9, one)]) {
      expect(r).toMatchObject({ outcome: 'none', state: { solved: true, event: { kind: 'solved' } } });
    }
    expect(JSON.stringify(one.get())).toBe(saved);
    expect(one.get().streak).toEqual({ best: 1 });
    expect(streakNow(DAY, one)).toBe(1);
  });
  test('catchUp shows the other tab\'s work, and returns the same state when there is none', () => {
    const [one, two] = tabs(), st = tapTray(begin(one), 0, one).state;
    expect(catchUp(st, one)).toBe(st);
    open(begin(two), two, 7);
    expect(catchUp(st, one)).toMatchObject({ looks: 1, picked: 0, event: { kind: 'picked', piece: 'q' } });
    put(begin(two), two, [0, 9]);
    expect(catchUp(st, one)).toMatchObject({ picked: null, event: { kind: 'start' } });
  });
});

const solveSunday = (day: number, s: Store) => {
  const st = start(day, s);
  return checkHunt(put(st, s, ...st.puzzle.at.map((sq, slot) => [slot, sq] as [number, number])), s);
};
function solveWeekday(day: number, s: Store) {
  let st = startPuzzle(day, s);
  st = answer(play(st, st.puzzle.from, st.puzzle.to, s).state);
  for (let i = 0; i < 64; i++) for (const t of targets(st, i)) if (ending(apply(st.board, i, t), false) === 'mate') return play(st, i, t, s);
  throw new Error('no mate');
}

describe('a Sunday counts towards the streak like any other Daily', () => {
  test('Saturday, Sunday and Monday make three', () => {
    const s = createStore(null);
    at(DAY - 1); solveWeekday(DAY - 1, s);
    at(DAY);
    expect(foundParams(solveSunday(DAY, s).state, s).streak).toBe(2);
    at(DAY + 1); solveWeekday(DAY + 1, s);
    expect(s.get().streak).toEqual({ best: 3 });
    expect(streakNow(DAY + 1, s)).toBe(3);
  });
  test('a missed Sunday breaks it, and solving that Sunday later does not count', () => {
    const s = createStore(null);
    at(DAY - 1); solveWeekday(DAY - 1, s);
    at(DAY + 1);
    expect(solveSunday(DAY, s).outcome).toBe('solved');
    expect(s.get().streak).toEqual({ best: 1 });
    expect(streakNow(DAY + 1, s)).toBe(0);
    solveWeekday(DAY + 1, s);
    expect(streakNow(DAY + 1, s)).toBe(1);
  });
  test('a wrong check does not count', () => {
    at(DAY);
    const s = createStore(null);
    checkHunt(put(begin(s), s, ...WRONG), s);
    expect(streakNow(DAY, s)).toBe(0);
    expect(s.get().streak.best).toBe(0);
  });
});

test('the rules screen shows the first time only', () => {
  const s = createStore(null);
  expect(rulesSeen(s)).toBe(false);
  markRulesSeen(s);
  expect(rulesSeen(s)).toBe(true);
});

describe('hunt words', () => {
  const words = (st: HuntState) => [huntHeadline(st).join('|'), huntNote(st).join(' / ')];
  test('every sample matches the words in its picture', () => {
    expect(words(sampleState('sunday-start'))).toEqual(['Open a|square', 'Four hidden. / No looks yet.']);
    expect(words(sampleState('sunday-open'))).toEqual(['Nobody|attacks', 'Four looks']);
    expect(words(sampleState('sunday-pick'))).toEqual(['Queen|to place', 'Six looks. / Tap a closed square.']);
    expect(words(sampleState('sunday-place'))).toEqual(['Knight|placed', 'Six looks. / Two to go.']);
    expect(words(sampleState('sunday-woke'))).toEqual(['Woke|the rook', 'Seven looks, / plus three.']);
    expect(words(sampleState('sunday-all'))).toEqual(['All four|placed', 'Nine looks. / Sure?']);
    expect(words(sampleState('sunday-wrong'))).toEqual(['Not|quite', 'One extra look. / Red numbers don’t fit.']);
  });
  test('one, two or more attack, and "One look"', () => {
    const { s, st } = fresh();
    expect(words(open(st, s, 7))).toEqual(['One|attacks', 'One look']);
    expect(words(open(st, s, 21))).toEqual(['Two|attack', 'Two looks']);
  });
  test('"Woke a knight" when the army has more than one', () => {
    const { s, st } = fresh();
    expect(words(open(st, s, 13))).toEqual(['Woke a|knight', 'One look, / plus three.']);
  });
  test('waking the last piece says "All four placed", who woke and the full total', () => {
    const { s, st } = fresh(), r = open(put(st, s, [0, 9], [2, 13], [3, 28]), s, 25);
    expect(words(r)).toEqual(['All four|placed', 'You woke the rook. / Four looks. Sure?']);
    expect(r.event).toEqual({ kind: 'all', at: 25, woke: 'r' });
    const k = fresh(), last = open(put(k.st, k.s, [0, 9], [1, 25], [2, 13]), k.s, 28);
    expect(words(last)).toEqual(['All four|placed', 'You woke a knight. / Four looks. Sure?']);
  });
  test('the large number or piece is the one in the picture', () => {
    const f = (['sunday-start', 'sunday-open', 'sunday-pick', 'sunday-place', 'sunday-woke', 'sunday-all', 'sunday-wrong'] as const).map((n) => figure(sampleState(n)));
    expect(f).toEqual([{ number: 4 }, { number: 0 }, { piece: 'q' }, { piece: 'n' }, { piece: 'r' }, { number: 4 }, { piece: 'n' }]);
  });
  test('the army in words', () => {
    expect(armyInWords('qrnn')).toBe('A queen, a rook and two knights');
    expect(armyInWords('qbnk')).toBe('A queen, a bishop, a knight and a king');
    expect(armyInWords('rrbn')).toBe('Two rooks, a bishop and a knight');
    expect(armyInWords('kqn')).toBe('A king, a queen and a knight');
    expect(armyInWords('rr')).toBe('Two rooks');
  });
});

describe('result words', () => {
  const note = (r: Partial<FoundParams>) => foundNote({ ...SAMPLE_FOUND, ...r });
  test('"Found in nine" uses the measured headlines to 60, then "Got there"', () => {
    expect(foundHeadline(9)).toEqual(['Found in', 'nine']);
    expect([20, 21, 60, 61, 0].map((n) => foundHeadline(n)[1])).toEqual(['twenty', '21', '60', 'there', 'there']);
    for (let n = 0; n <= 200; n++) expect(heads, String(n)).toHaveProperty([foundHeadline(n).join('|')]);
    for (const k of Object.keys(heads).filter((x) => x.startsWith('Found in|'))) {
      expect(Array.from({ length: 60 }, (_, i) => foundHeadline(i + 1).join('|'))).toContain(k);
    }
  });
  test('at or under par', () => {
    expect(foundNote(SAMPLE_FOUND)).toEqual(['Nine looks, and nobody woken.', 'Par was ten. Streak: seven days.']);
    expect(note({ looks: 10, streak: 0 })).toEqual(['Ten looks, and nobody woken.', 'Par was ten.']);
    expect(note({ looks: 1, streak: 1 })).toEqual(['One look, and nobody woken.', 'Par was ten. Streak: one day.']);
    expect(note({ looks: 0 })[0]).toBe('No looks, and nobody woken.');
    expect(note({ woken: 'r' })[0]).toBe('Nine looks, and the rook woken.');
    expect(note({ woken: 'n' })[0]).toBe('Nine looks, and a knight woken.');
    expect(note({ woken: 'nn' })[0]).toBe('Nine looks, and both knights woken.');
    expect(note({ woken: 'qr' })[0]).toBe('Nine looks, queen and rook woken.');
  });
  test('over par', () => {
    expect(foundNote(SAMPLE_OVER_PAR)).toEqual(['Six over par. You woke the rook and guessed wrong once.']);
    const over = (woken: string, wrongChecks: number) => note({ looks: 16, woken, wrongChecks })[0]!.replace('Six over par. ', '');
    expect(over('', 0)).toBe('Nobody woken, no wrong guesses.');
    expect(over('', 1)).toBe('You guessed wrong once.');
    expect(over('', 3)).toBe('You guessed wrong three times.');
    expect(over('r', 0)).toBe('You woke the rook.');
    expect(over('nn', 2)).toBe('You woke both knights and guessed wrong twice.');
    expect(over('qn', 1)).toBe('You woke the queen and a knight and guessed wrong once.');
    expect(over('qr', 3)).toBe('You woke the queen and rook. Three wrong guesses.');
    expect(over('qrn', 1)).toBe('You woke all but a knight and guessed wrong once.');
    expect(over('rnn', 1)).toBe('You woke all but the queen and guessed wrong once.');
    expect(over('qrnn', 1)).toBe('You woke all four and guessed wrong once.');
    expect(note({ pieces: 'kqn', looks: 18, woken: 'kqn', wrongChecks: 0 })[0]).toBe('Eight over par. You woke all three.');
  });
  test('words up to twenty, then digits, in the notes as in the headline', () => {
    expect(note({ looks: 13, par: 13, streak: 20 })).toEqual(['Thirteen looks, and nobody woken.', 'Par was thirteen. Streak: twenty days.']);
    expect(note({ looks: 30, woken: 'r', wrongChecks: 1 })[0]).toBe('Twenty over par. You woke the rook and guessed wrong once.');
    expect(note({ looks: 31, woken: 'r' })[0]).toBe('21 over par. You woke the rook.');
    expect(note({ streak: 21 })[1]).toBe('Par was ten. Streak: 21 days.');
    const { s, st } = fresh();
    expect(huntNote(open(st, s, 13, 28, 25, 7))).toEqual(['Thirteen looks']);
    expect(huntNote({ ...st, looks: 21 })[1]).toBe('21 looks.');
  });
  test('a note too long for two lines is said more briefly', () => {
    const long = (wrongChecks: number) => note({ pieces: 'qrbn', par: 6, looks: 23, woken: 'bn', wrongChecks })[0]!;
    expect(long(1)).toBe('Seventeen over par. You woke the bishop and knight. One wrong guess.');
    expect(long(8)).toBe('Seventeen over par. Woke the bishop and knight. Eight wrong guesses.');
  });
  // Widths were measured once in a browser: 354 px at 19 px holds at least 38 characters of these words.
  test('every note fits two lines, across every army, waking and up to 20 wrong checks', () => {
    const lines = (t: string) => t.split(' ').reduce((l, w) => ((l.at(-1) + ' ' + w).trim().length <= 38 ? [...l.slice(0, -1), (l.at(-1) + ' ' + w).trim()] : [...l, w]), ['']).length;
    for (const p of sundays.puzzles) for (let m = 0; m < 2 ** p.pieces.length; m++) for (let w = 0; w <= 20; w++) {
      const woken = [...p.pieces].filter((_, i) => (m >> i) & 1).join(''), least = woken.length * 4 + w;
      for (let looks = least; looks <= least + 32; looks++) {
        const n = foundNote({ day: DAY, artDay: DAY, pieces: p.pieces, par: p.par, looks, woken, wrongChecks: w, streak: 365 });
        const total = n.reduce((sum, t) => sum + lines(t), 0);
        if (total > 2) throw new Error(n.join(' / '));
      }
    }
  }, 30_000); // about 1.5 s alone, over 5 s while the machine is busy
});

describe('the samples match the pictures', () => {
  // Every number shown across the seven hunt pictures.
  const shown = { 0: 1, 3: 1, 5: 0, 7: 1, 10: 1, 14: 1, 16: 1, 18: 0, 21: 2, 23: 1, 32: 1, 33: 1, 34: 0 };
  test('the made-up puzzle gives every number shown', () => {
    const n = clues(armyOf(SAMPLE_PUZZLE));
    for (const [sq, v] of Object.entries(shown)) expect(n[Number(sq)], sq).toBe(v);
    expect(cells(sampleState('sunday-all')).flatMap((c, i) => (c.kind === 'number' ? [[String(i), c.n]] : []))).toEqual(Object.entries(shown));
  });
  test('looks are the ones in the notes, and the taps cost what the rules say', () => {
    expect(sampleState('sunday-woke').looks).toBe(10);
    expect(sampleState('sunday-all').looks).toBe(9);
    expect(check(SAMPLE_PUZZLE, Object.fromEntries(sampleState('sunday-all').placed.map((x) => [x.at, SAMPLE_PUZZLE.pieces[x.slot]])), []).won).toBe(true);
  });
  test('the result samples can really be played', () => {
    const go = (opened: number[], ...first: [number, number][]) => {
      const s = createStore(null);
      s.update((d) => { for (let i = 1; i <= 6; i++) d.daily[String(DAY - i)] = { tries: 1, solved: true, counts: true }; });
      at(DAY);
      let st = open(begin(s), s, ...opened);
      if (first.length) st = checkHunt(put(st, s, ...first), s).state, st = tapSquare(tapSquare(st, 27, s).state, 28, s).state;
      else st = put(st, s, ...RIGHT);
      return { ...foundParams(checkHunt(st, s).state, s), artDay: SAMPLE_ART_DAY };
    };
    expect(go([7, 16, 21, 34, 3, 10, 5, 18, 33])).toEqual(SAMPLE_FOUND);
    expect(go([7, 16, 21, 34, 3, 10, 25, 5, 18, 33, 1, 2], [0, 9], [2, 13], [3, 27])).toEqual(SAMPLE_OVER_PAR);
  });
  test('a sample comes with the store that holds it, so it can be played on', () => {
    const { state, store } = huntSample('sunday-wrong');
    expect(catchUp(state, store)).toBe(state);
    const right = tapSquare(tapSquare(state, 27, store).state, 28, store).state;
    expect(checkHunt(right, store).state).toMatchObject({ solved: true, looks: 10 });
  });
  test('the art is the pictured grid: 1 knight 1, queen 2 rook, 2 1 knight', () => {
    const art = sundayArt(SAMPLE_PUZZLE, SAMPLE_ART_DAY, true), grid: string[] = Array(9).fill('');
    for (const n of art.numbers) grid[(n.x - 65) / 130 + (3 * (n.y - 382)) / 120] = String(n.text);
    for (const p of art.paths) {
      const m = p.tf.match(/^translate\((\d+) (\d+)\)/);
      if (m) grid[(Number(m[1]) - 10) / 130 + (3 * (Number(m[2]) - 290)) / 120] = Object.entries(SHAPES).find(([, d]) => d === p.d)![0];
    }
    expect(grid.join(' ')).toBe('1 n 1 q 2 r 2 1 n');
  });
});

// Done when: four different Sundays can be solved. All of them, through the same functions the screen uses.
test('all 52 Sundays can be solved, with an opened square, a woken piece and a wrong check on the way', () => {
  sundays.puzzles.forEach((_, i) => {
    const day = sundays.firstDay + i * 7, s = createStore(null);
    let st = start(day, s);
    const { at: army, open: free } = st.puzzle, real = clues(armyOf(st.puzzle));
    const empty = [...Array(36).keys()].filter((q) => !army.includes(q) && !free.includes(q));
    st = open(st, s, empty[0]!);
    expect(st.event).toEqual({ kind: 'opened', at: empty[0], n: real[empty[0]!] });
    st = open(st, s, army[0]!);
    expect(st).toMatchObject({ looks: 5, event: { kind: 'woke' } });
    // All but the last piece are put right; the last goes on an empty square first.
    army.slice(1).forEach((sq, k) => { st = put(st, s, [tray(st).findIndex((t) => t.state === 'free' && t.piece === st.puzzle.pieces[k + 1]), k + 2 === army.length ? empty[1]! : sq]); });
    let r = checkHunt(st, s);
    expect(r.outcome, `day ${day}`).toBe('wrong');
    st = tapSquare(tapSquare(r.state, empty[1]!, s).state, army.at(-1)!, s).state;
    r = checkHunt(st, s);
    expect(r.outcome, `day ${day}`).toBe('solved');
    expect(foundParams(r.state, s)).toMatchObject({ looks: 6, wrongChecks: 1, woken: st.puzzle.pieces[0], par: sundays.puzzles[i]!.par });
    expect(start(day, s).solved).toBe(true);
  });
});
