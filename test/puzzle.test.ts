import { afterEach, describe, expect, test, vi } from 'vitest';
import { apply, ending, isWhite } from '../kit/src/chess.js';
import { createStore, upgrade } from '../src/store';
import { FIRST_DAY, isSunday, today } from '../src/game/daily';
import {
  answer, isSolved, play, restart, resultHeadline, sample, SAMPLE_DAY, solvedNote, solvedParams, start, streakNote, streakNow, targets, triesSoFar,
  type Move, type PuzzleState,
} from '../src/game/puzzle';

const mem = () => createStore(null);
const at = (day: number) => { vi.useFakeTimers(); vi.setSystemTime(new Date(day * 864e5 + 12 * 36e5 + new Date().getTimezoneOffset() * 6e4)); };
afterEach(() => vi.useRealTimers());

function someWrong(st: PuzzleState): Move {
  for (let i = 0; i < 64; i++) for (const t of targets(st, i)) if (!(i === st.puzzle.from && t === st.puzzle.to)) return [i, t];
  throw new Error('no wrong move');
}
function aMate(st: PuzzleState): Move {
  for (let i = 0; i < 64; i++) for (const t of targets(st, i)) if (ending(apply(st.board, i, t), false) === 'mate') return [i, t];
  throw new Error('no mate');
}

describe('the sample day, Saturday 9 January 2027', () => {
  test('a wrong first move slides back and counts a try', () => {
    const s = mem(), st = start(SAMPLE_DAY, s), r = play(st, 5, 40, s);
    expect(r.outcome).toBe('wrong');
    expect(r.state.board).toEqual(st.board);
    expect(r.state.wrong).toEqual([5, 40]);
    expect(r.state.tries).toBe(1);
    expect(s.get().daily[String(SAMPLE_DAY)]).toEqual({ tries: 1, solved: false, started: today() });
  });
  test('the right first move, the reply c8 to b8, then a knight mates: "Second try"', () => {
    at(SAMPLE_DAY);
    const s = mem();
    let st = play(start(SAMPLE_DAY, s), 5, 40, s).state;
    const r = play(st, 5, 21, s);
    expect(r.outcome).toBe('right');
    expect(r.state.phase).toBe('reply');
    st = answer(r.state);
    expect(st.phase).toBe('finish');
    expect(st.answer).toEqual([2, 1]);
    const m = play(st, 43, 37, s); // knight d3 to f4
    expect(m.outcome).toBe('mate');
    expect(m.state.tries).toBe(2);
    const p = solvedParams(m.state, s);
    expect(resultHeadline(p.tries)).toEqual(['Second', 'try']);
    expect(solvedNote(p.firstPiece, p.firstTo, p.matePiece)).toBe('Queen to f6, then a knight gives mate.');
    expect(p.streak).toBe(1);
  });
  test('an illegal move changes nothing', () => {
    const s = mem(), st = start(SAMPLE_DAY, s);
    expect(play(st, 0, 1, s)).toEqual({ state: st, outcome: 'illegal' }); // their pawn
    expect(play(st, 5, 6 + 8 * 7, s).outcome).toBe('illegal');
    expect(s.get().daily).toEqual({});
  });
  test('a move that does not mate at the finish slides back and counts', () => {
    const s = mem();
    const st = answer(play(start(SAMPLE_DAY, s), 5, 21, s).state);
    const r = play(st, 41, 35, s); // knight b3 to d4 is not mate
    expect(r.outcome).toBe('wrong');
    expect(r.state.phase).toBe('finish');
    expect(r.state.board).toEqual(st.board);
    expect(r.state.tries).toBe(1);
  });
  test('the samples match the pictures', () => {
    expect(sample('daily-selected').selected).toBe(5);
    expect(sample('daily-wrong').state.wrong).toEqual([5, 40]);
    expect(sample('daily-finish').state.last).toEqual([2, 1]);
  });
});

describe('a reload keeps progress', () => {
  test('tries survive', () => {
    const s = mem();
    play(start(SAMPLE_DAY, s), 5, 40, s);
    expect(start(SAMPLE_DAY, s).tries).toBe(1);
  });
  test('a found first move comes back at the finish', () => {
    const s = mem();
    play(start(SAMPLE_DAY, s), 5, 21, s);
    const st = start(SAMPLE_DAY, s);
    expect(st.phase).toBe('finish');
    expect(st.answer).toEqual([2, 1]);
  });
  test('a solved day comes back solved, with the same mating piece', () => {
    const s = mem();
    const st = answer(play(start(SAMPLE_DAY, s), 5, 21, s).state);
    play(st, 63, 46, s); // knight h1 to g3
    const again = start(SAMPLE_DAY, s);
    expect(again.phase).toBe('solved');
    expect(again.mate).toEqual([63, 46]);
    expect(again.tries).toBe(1);
  });
  test('Start again keeps tries and forgets the found move', () => {
    const s = mem();
    let st = play(start(SAMPLE_DAY, s), 5, 40, s).state;
    st = answer(play(st, 5, 21, s).state);
    st = restart(st, s);
    expect([st.phase, st.tries]).toEqual(['first', 1]);
    expect(start(SAMPLE_DAY, s).phase).toBe('first');
  });
  test('a damaged saved move is ignored', () => {
    expect(upgrade({ v: 1, daily: { 5: { tries: 1, solved: true, mate: [70, 'x'] } } }).daily['5']).toEqual({ tries: 1, solved: true });
  });
});

describe('two tabs on the same day', () => {
  const key = String(SAMPLE_DAY);
  const tabs = () => {
    const m = new Map<string, string>();
    const b = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    return [createStore(b), createStore(b)] as const;
  };
  test('a wrong move in one tab cannot undo a day solved in the other, or its streak', () => {
    at(SAMPLE_DAY);
    const [one, two] = tabs();
    const stale = start(SAMPLE_DAY, one);
    play(answer(play(start(SAMPLE_DAY, two), 5, 21, two).state), 43, 37, two);
    play(stale, 5, 40, one);
    restart(stale, one);
    for (const s of [one, two]) {
      expect(s.get().daily[key]).toEqual({ tries: 1, solved: true, mate: [43, 37], started: SAMPLE_DAY, counts: true });
      expect(s.get().streak).toEqual({ best: 1 });
      expect(streakNow(SAMPLE_DAY, s)).toBe(1);
      expect(start(SAMPLE_DAY, s).phase).toBe('solved');
    }
  });
  test('tries from both tabs count, and a stale tab never lowers them', () => {
    const [one, two] = tabs();
    const stale = start(SAMPLE_DAY, one);
    let st = start(SAMPLE_DAY, two);
    for (let n = 0; n < 3; n++) st = play(st, 5, 40, two).state;
    expect(restart(stale, one).tries).toBe(3);
    expect(two.get().daily[key]!.tries).toBe(3);
    const r = play(stale, 5, 21, one);
    expect(two.get().daily[key]).toEqual({ tries: 3, solved: false, found: true, started: today() });
    expect(play(answer(r.state), 43, 37, one).state.tries).toBe(4);
    expect(two.get().daily[key]).toMatchObject({ tries: 4, solved: true });
  });
  test('a wrong move in one tab keeps the right first move found in the other', () => {
    const [one, two] = tabs();
    const stale = start(SAMPLE_DAY, one);
    play(start(SAMPLE_DAY, two), 5, 21, two);
    play(stale, 5, 40, one);
    expect(start(SAMPLE_DAY, two)).toMatchObject({ phase: 'finish', tries: 1 });
  });
});

describe('the streak', () => {
  const solve = (day: number, s = mem()) => {
    let st = start(day, s);
    st = answer(play(st, st.puzzle.from, st.puzzle.to, s).state);
    return play(st, ...aMate(st), s).state;
  };
  test('counts days solved on their date, in a row', () => {
    const s = mem();
    at(20826); solve(20826, s);
    at(20827); solve(20827, s);
    expect(s.get().streak).toEqual({ best: 2 });
    expect(streakNow(20827, s)).toBe(2);
    expect(streakNow(20828, s)).toBe(2);
    expect(streakNow(20829, s)).toBe(0);
  });
  test('a past day solved later does not count', () => {
    const s = mem();
    at(20827); solve(20826, s);
    expect(streakNow(20827, s)).toBe(0);
  });
  test('a past day solved during a streak leaves it alone, and can be reopened', () => {
    const s = mem();
    at(20826); solve(20826, s);
    at(20827); solve(20827, s);
    const before = { ...s.get().streak };
    expect(isSolved(20824, s)).toBe(false);
    const st = solve(20824, s);
    expect(s.get().streak).toEqual(before);
    expect(isSolved(20824, s)).toBe(true);
    expect(solvedParams(start(20824, s), s)).toEqual(solvedParams(st, s));
    expect(solvedParams(st, s)).toMatchObject({ day: 20824, tries: 1 });
  });
  test('a gap starts again at one, and best is kept', () => {
    const s = mem();
    at(20825); solve(20825, s);
    at(20826); solve(20826, s);
    at(20829); solve(20829, s);
    expect(s.get().streak).toEqual({ best: 2 });
    expect(streakNow(20829, s)).toBe(1);
  });
  test('a solved day reopens solved and does not count twice', () => {
    const s = mem();
    at(20827); solve(20827, s);
    const st = start(20827, s);
    expect(st.phase).toBe('solved');
    expect(play(st, st.mate![0], st.mate![1], s).outcome).toBe('illegal');
    expect(streakNow(20827, s)).toBe(1);
  });
});

describe('words', () => {
  test('the result headline is the number of tries, "Got there" from six', () => {
    expect([1, 2, 5, 6, 40].map((n) => resultHeadline(n).join(' '))).toEqual(['First try', 'Second try', 'Fifth try', 'Got there', 'Got there']);
  });
  test('notes', () => {
    expect(triesSoFar(1)).toBe('One try so far.');
    expect(triesSoFar(3)).toBe('Three tries so far.');
    expect(streakNote(6)).toBe('Streak: six days.');
    expect(streakNote(1)).toBe('Streak: one day.');
    expect(streakNote(0)).toBe('');
    expect([triesSoFar(17), triesSoFar(21)]).toEqual(['Seventeen tries so far.', '21 tries so far.']);
    expect([streakNote(20), streakNote(21)]).toEqual(['Streak: twenty days.', 'Streak: 21 days.']);
  });
  test('the solved note says "a" piece, except "the king"', () => {
    expect(solvedNote('q', 21, 'n')).toBe('Queen to f6, then a knight gives mate.');
    expect(solvedNote('b', 8, 'b')).toBe('Bishop to a7, then a bishop gives mate.');
    expect(solvedNote('r', 0, 'r')).toBe('Rook to a8, then a rook gives mate.');
    expect(solvedNote('k', 12, 'k')).toBe('King to e7, then the king gives mate.');
    expect(solvedNote('q', 21, 'k')).toBe('Queen to f6, then the king gives mate.');
  });
});

// Done when: Monday to Saturday can be solved. Every weekday of 2027, through the same flow the screen uses.
test('every Monday to Saturday puzzle of 2027 can be solved after a wrong try', () => {
  for (let day = FIRST_DAY; day < FIRST_DAY + 365; day++) {
    if (isSunday(day)) continue;
    const s = mem();
    let st = start(day, s);
    const w = play(st, ...someWrong(st), s);
    expect(w.outcome, `day ${day}`).toBe('wrong');
    const r = play(w.state, st.puzzle.from, st.puzzle.to, s);
    expect(r.outcome, `day ${day}`).toBe('right');
    st = answer(r.state);
    expect(st.phase).toBe('finish');
    // every own move is legal for its piece and the answer is the opponent's
    expect(isWhite(st.board[st.answer![1]]!)).toBe(false);
    const m = play(st, ...aMate(st), s);
    expect(m.outcome, `day ${day}`).toBe('mate');
    expect(m.state.tries).toBe(2);
  }
});
