import { afterEach, describe, expect, test, vi } from 'vitest';
import headlines from '../kit/data/headlines.json';
import { allMoves, inCheck, matesNow } from '../kit/src/chess.js';
import { LOOKS, lookOf, PALETTES, rng } from '../kit/src/poster.js';
import { featured, freshDeal } from '../src/game/beat';
import { answer, newGame, play, points, reroll, startBoard, targets, ticket, type End, type Game } from '../src/game/game';
import { createMatch, type Happened } from '../src/game/match';
import type { Cell, Move } from '../src/game/puzzle';
import {
  boardRoute, endView, offerOf, pickView, resignRun, roundView, runAt, runBoardView, runEndShown, runHome, runResult, SAMPLES, saveRun, takeOne, theirPoints,
  type Run, type RunAt, type RunEnd,
} from '../src/game/run';
import { runCard } from '../src/game/share';
import type { Opponent } from '../src/opponent/client';
import { choose } from '../src/opponent/opponent';
import { createStore, KEY, type Store } from '../src/store';

const memory = () => createStore(null);
const storage = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const MEASURED = new Set(Object.keys(headlines));
const sorted = (l: Iterable<string>) => [...l].sort().join('');
const deal = (s: Store, seed: number) => runHome(undefined, s, seed).params as RunAt;
const ended = (g: Game, result: End['result'], piece: End['piece'] = 'q'): Game => ({ ...g, end: { result, piece: result === 'draw' ? null : piece, reason: result === 'draw' ? 'fifty' : 'mate' } });

// Ends the round at once: with this board, if one is given.
function finish(at: RunAt, s: Store, result: End['result'], board?: Cell[]) {
  const run = runAt('run-board', at, s)!, g = ended(board ? { ...run.game!, board } : run.game!, result);
  expect(saveRun(run, g, at, s)).toBe(true);
  return runResult(run, g, at, s);
}
// Puts a run into the store as it stands at "Take one".
const won = (s: Store, army: string, round = 4, seed = 32): RunAt => {
  s.update((d) => { d.run.current = { v: 1, seed, look: { paletteIndex: 3, flip: false, low: false }, round, score: round * (round + 1) / 2, double: false, army, lost: '', game: null }; });
  expect(runAt('run-pick', { seed, round }, s)).not.toBeNull();
  return { seed, round };
};
const board = (rows: string) => [...rows].map((c) => (c === '.' ? null : c)) as Cell[];

describe('the rounds', () => {
  const NEAREST = ['d1', 'f1', 'c1', 'g1', 'b1', 'h1', 'a1', 'e2', 'd2', 'f2', 'c2', 'g2', 'b2', 'h2', 'a2'].map((q) => 'abcdefgh'.indexOf(q[0]!) + (8 - +q[1]!) * 8);
  const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

  // Checks a freshly dealt round.
  function fair(run: Run, mates: boolean) {
    const b = startBoard(run.game!), them = b.slice(0, 16), total = Math.min(75, 20 + 4 * (run.round - 1));
    expect(points(b).them).toBe(total);
    expect(them.filter(Boolean)).toHaveLength(total === 75 ? 16 : 15);
    expect([b[4], b[60], b.slice(16, 48).some(Boolean)]).toEqual(['k', 'K', false]);
    expect(newGame(b).end).toBeNull();
    expect(inCheck(b, true) || inCheck(b, false)).toBe(false);
    if (mates) expect(matesNow(b)).toEqual([]);
    expect(run.game).toMatchObject({ undoAllowed: false, moves: 0, turn: 'you' });
  }

  test('240 runs, round by round: points, counts, legality, formation, what goes on, and the score', () => {
    const reached: number[] = [];
    for (let seed = 1; seed <= 240; seed++) {
      const s = memory(), r = rng(seed), last = seed % 8 ? 1 + Math.floor(r() * 7) : 13 + Math.floor(r() * 6);
      let at = deal(s, seed), score = 0, double = false, army = '', lost = '';
      for (let round = 1; ; round++) {
        const run = runAt(round === 1 ? 'run-start' : 'run-round', at, s)!, b = startBoard(run.game!), mine = b.slice(48).filter((p) => p && p !== 'K').map((p) => p!.toLowerCase());
        expect(run).toMatchObject({ seed, round, score, double });
        expect(runHome(undefined, s)).toEqual({ name: round === 1 ? 'run-start' : 'run-round', params: at });
        fair(run, seed % 8 < 2);
        if (round === 1) {
          const { piece, n } = featured(sorted(mine)), [low, high] = { n: [4, 9], b: [4, 9], p: [8, 12], r: [3, 8], q: [3, 4] }[piece]!;
          expect(mine).toHaveLength(15);
          expect(n >= low! && n <= high!, `${n} ${piece}`).toBe(true);
        } else {
          expect(sorted(mine)).toBe(sorted(army));
          const inOrder = NEAREST.map((q) => b[q]?.toLowerCase());
          expect(inOrder.slice(mine.length).some(Boolean)).toBe(false);
          for (let i = 1; i < mine.length; i++) expect(VALUE[inOrder[i]!]!).toBeLessThanOrEqual(VALUE[inOrder[i - 1]!]!);
        }
        expect(MEASURED).toContain(roundView(run).lines.join('|'));
        const shown = roundView(run).lost;
        expect(sorted(shown).length).toBe(Math.min(lost.length, 15 - mine.length));

        // A few moves by anyone, then the round is won, or at the last one lost or drawn.
        let g = run.game!;
        for (let i = Math.floor(r() * 7); i > 0 && !g.end; i--) {
          const from = g.board.flatMap((_, q) => (targets(g, q).length ? [q] : [])), f = from[Math.floor(r() * from.length)]!, to = targets(g, f);
          const next = play(g, f, to[Math.floor(r() * to.length)]!);
          if (next.end) break;
          g = answer(next, ticket(next), choose(next.board));
          for (const p of [next.board[g.line.at(-1)!.move[1]]]) if (p) lost += p.toLowerCase();
        }
        const alive = g.board.some((p) => p && p !== 'K' && p === p.toUpperCase());
        const stop = round === last || !!g.end || !alive, end = g.end ? g : ended(g, !stop ? 'won' : r() < 0.7 ? 'lost' : 'draw');
        expect(saveRun(run, end, at, s)).toBe(true);
        const to = runResult(run, end, at, s);
        if (stop) {
          expect(to).toMatchObject({ name: 'run-end', params: { round, score, best: round } });
          expect(s.get().run).toEqual({ current: { v: 1, end: to.params }, best: round });
          runEndShown(to.params as RunEnd, s);
          expect(s.get().run).toEqual({ current: null, best: round });
          reached.push(round);
          break;
        }
        expect(to).toEqual({ name: 'run-pick', params: at });
        score += double ? 2 * round : round;
        army = sorted(g.board.filter((p) => p && p !== 'K' && p === p.toUpperCase()).join('').toLowerCase());
        const picked = runAt('run-pick', at, s)!, offers = offerOf(picked);
        expect(sorted(picked.army)).toBe(army);
        expect(sorted(picked.lost)).toBe(sorted(lost));
        expect(new Set(offers).size).toBe(3);
        expect(offers.join('')).toMatch(/^[nbrq]{3}$/);
        const take = [null, ...offers][Math.floor(r() * 4)]!;
        double = !take;
        if (take && army.length < 15) army += take;
        else if (take) { const weakest = [...'pnbrq'].find((p) => army.includes(p))!; army = army.replace(weakest, '') + take; }
        at = takeOne(at, take, s).params as RunAt;
        expect(at).toEqual({ seed, round: round + 1 });
      }
    }
    expect(Math.max(...reached)).toBeGreaterThan(15);
  }, 60_000); // long on purpose: a busy computer needs more than the usual 5 s

  test('"20 points in round one, 4 more each round, capped at 75"', () => {
    expect([1, 2, 5, 14, 15, 16, 40].map(theirPoints)).toEqual([20, 24, 36, 72, 75, 75, 75]);
  });
  test('no mate in one, also for armies nobody should have', () => {
    for (const army of ['q'.repeat(15), 'r'.repeat(15), 'q'.repeat(8), 'q'.repeat(7), 'qrnn', 'p']) {
      for (const round of [1, 13, 14, 30]) for (let seed = 0; seed < 3; seed++) {
        const s = memory(), at = won(s, army, round, seed);
        fair(runAt('run-round', takeOne(at, null, s).params as RunAt, s)!, true);
      }
    }
  });
  test('the opponent’s mix, places and offers vary from run to run and round to round', () => {
    const starts = new Set<string>(), offers = new Set<string>(), mixes = new Set<string>(), looks = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      const s = memory(), run = runAt('run-start', deal(s, seed), s)!;
      starts.add(run.game!.start.slice(0, 16));
      mixes.add(sorted(run.game!.start.slice(0, 16)));
      looks.add(run.look.paletteIndex + ' ' + run.look.flip);
      expect(run.look.low).toBe(false);
      for (const round of [1, 2]) offers.add(offerOf({ seed, round }).join(''));
    }
    expect(starts.size).toBe(40);
    expect(mixes.size).toBeGreaterThan(5);
    expect(offers.size).toBeGreaterThan(15);
    expect(looks.size).toBeGreaterThan(10);
  });
  test('"Survivors are set out again, king on e1, strongest pieces nearest the king, back row first"', () => {
    const s = memory(), at = finish(deal(s, 3), s, 'won', board('k' + '.'.repeat(38) + 'P' + 'N.B...P.' + 'K.RN.B.R' + '........')).params as RunAt;
    const start = runAt('run-round', takeOne(at, null, s).params as RunAt, s)!.game!.start;
    expect(start.slice(48)).toBe('....P...' + 'PNBRKRBN');
    // The first row of run-board.png.
    const four = memory(), five = takeOne(won(four, 'nnnn'), 'r', four).params as RunAt;
    expect(runAt('run-board', five, four)!.game!.start.slice(48)).toBe('........' + '.NNRKNN.');
  });
  test('"Win, and only the surviving pieces go on. A promoted queen stays a queen"', () => {
    const s = memory(), at = finish(deal(s, 3), s, 'won', board('Q..k' + '.'.repeat(44) + 'P.......' + '....K..N')).params as RunAt;
    expect(runAt('run-pick', at, s)!.army).toBe('qnp');
    // One that is taken counts as a lost queen, not as a pawn.
    const t = memory(), start = deal(t, 3), run = runAt('run-board', start, t)!, before = '.Q' + '.'.repeat(62), empty = '.'.repeat(64);
    saveRun(run, ended({ ...run.game!, line: [{ move: [9, 1], position: before, quiet: 0 }, { move: [0, 1], position: empty, quiet: 0 }, { move: [2, 3], position: empty, quiet: 1 }] }, 'won'), start, t);
    expect(runAt('run-pick', start, t)!.lost).toBe('q');
  });
  test('an army of 15 gives up its weakest piece for the new one', () => {
    for (const [army, take, next] of [['qrrbbnnnppppppp', 'r', 'qrrrbbnnnpppppp'], ['qqqqqqqqqqqrrbn', 'q', 'qqqqqqqqqqqqrrb'], ['q'.repeat(15), 'b', 'q'.repeat(14) + 'b'], ['qrrbbnnnpppppp', 'b', 'qrrbbbnnnpppppp']] as const) {
      const s = memory();
      expect(runAt('run-round', takeOne(won(s, army), take, s).params as RunAt, s)!.army).toBe(next);
    }
  });
  test('"Take none and double the next round’s score": that round alone', () => {
    const s = memory();
    let at = deal(s, 5);
    for (const take of [null, 0, null, null] as const) {
      at = finish(at, s, 'won').params as RunAt;
      at = takeOne(at, take === null ? null : offerOf(at)[take]!, s).params as RunAt;
    }
    expect(runAt('run-round', at, s)).toMatchObject({ round: 5, score: 1 + 4 + 3 + 8, double: true });
    expect(finish(at, s, 'lost')).toMatchObject({ name: 'run-end', params: { round: 5, score: 16 } }); // a lost round is worth nothing
  });
  test('best is the highest round reached, updated when a run ends', () => {
    const s = memory();
    s.update((d) => { d.run.best = 9; });
    const at = deal(s, 1);
    expect(finish(at, s, 'draw')).toMatchObject({ params: { best: 9 } });
    const next = takeOne(won(s, 'qrr', 11), null, s).params as RunAt;
    expect(s.get().run.best).toBe(9);
    const to = finish(next, s, 'lost');
    expect(to).toMatchObject({ params: { best: 12 } });
    runEndShown(to.params as RunEnd, s);
    expect(s.get().run).toEqual({ current: null, best: 12 });
  });
});

describe('resigning', () => {
  test('ends the run as a loss on the run end screen, with the best round saved', () => {
    const s = memory();
    s.update((d) => { d.run.best = 3; });
    const at = takeOne(won(s, 'qrrnn', 6), 'b', s).params as RunAt; // round 7, score 21
    const to = resignRun(at, s)!;
    expect(to).toMatchObject({ name: 'run-end', params: { round: 7, score: 21, best: 7, piece: 'k', resigned: true, moves: 0, left: { piece: 'r', n: 2 } } });
    expect(s.get().run).toEqual({ current: null, best: 7 });
    expect(endView(to.params as RunEnd)).toMatchObject({ lines: ['Fell at', 'seven'], right: 'Best: seven', note: ['Score 21. You resigned, with two rooks still standing.'] });
    expect(runHome(undefined, s, 5)).toMatchObject({ name: 'run-start' }); // a new run
  });
  test('keeps a higher best, and changes nothing for a round that is over or another run', () => {
    const s = memory();
    s.update((d) => { d.run.best = 9; });
    const at = deal(s, 1);
    expect(resignRun({ ...at, round: 2 }, s)).toBeNull();
    expect(resignRun({ ...at, seed: at.seed + 1 }, s)).toBeNull();
    expect(runAt('run-start', at, s)).not.toBeNull();
    expect(resignRun(at, s)).toMatchObject({ params: { round: 1, best: 9, resigned: true } });
    expect(resignRun(at, s)).toBeNull(); // twice: the run is gone already
    expect(s.get().run).toEqual({ current: null, best: 9 });
    const pick = won(s, 'qrr', 4); // at "Take one" there is no round to resign
    expect(resignRun(pick, s)).toBeNull();
    expect(runAt('run-pick', pick, s)).not.toBeNull();
  });
  test('works on a run read back from storage, as after a reload', () => {
    const st = storage(), first = createStore(st);
    const at = deal(first, 7);
    expect(st.m.get(KEY)).toBeTruthy();
    const again = createStore(st);
    expect(resignRun(at, again)).toMatchObject({ name: 'run-end', params: { round: 1, best: 1 } });
    expect(JSON.parse(st.m.get(KEY)!).run).toEqual({ current: null, best: 1 });
  });
});

describe('saving', () => {
  afterEach(() => vi.restoreAllMocks());
  // A match whose wait ends when the test says so. Its opponent takes the quick level, and notes which one was asked for.
  function table(at: RunAt, s: Store) {
    const seen: Happened[] = [], waits: (() => void)[] = [], levels: unknown[] = [];
    const opponent: Opponent = { ask: async (b, { signal, level } = {}) => { levels.push(level); return signal?.aborted ? null : choose(b); }, close: vi.fn() };
    const match = createMatch(at, { on: (w) => seen.push(w), store: s, opponent, wait: (then) => waits.push(then) });
    const pass = async () => { for (const w of waits.splice(0)) w(); await new Promise((r) => setTimeout(r)); };
    return { match, seen, pass, levels };
  }
  const first = (g: Game) => allMoves(g.board, true)[0] as Move;

  test('"The run is saved after every move, so closing the page never loses it": the same after every ply, and no free rerolls', async () => {
    const b = storage(), again = () => createStore(b);
    let at = deal(again(), 13);
    expect(runHome(undefined, again(), 14)).toEqual({ name: 'run-start', params: at });
    for (const round of [1, 2]) {
      let plies = 0;
      for (let i = 0; i < 12; i++) {
        const { match, seen, pass, levels } = table(at, again()); // the page opens again before every move
        if (match.game.end) break;
        const all = allMoves(match.game.board, true) as Move[];
        expect(match.play(...all[(i * 7) % all.length]!)).toBe(true);
        expect(runAt('run-board', at, again())!.game).toEqual(match.game);
        match.leave(); // closed while the opponent thinks
        await pass();
        expect(seen).toHaveLength(1);
        const back = table(at, again());
        expect(back.match.game).toEqual(match.game);
        await back.pass();
        expect(back.seen).toMatchObject([{ kind: 'reply', move: choose(match.game.board), result: null }]);
        expect([...levels, ...back.levels]).toEqual(['run', 'run']);
        expect(runAt('run-board', at, again())!.game).toEqual(back.match.game);
        expect(roundView(runAt(round === 1 ? 'run-start' : 'run-round', at, again())!).main).toBe('Carry on');
        expect(back.match.undo()).toBe(false); // "Undo is off"
        plies += 2;
      }
      expect(plies).toBeGreaterThan(8);
      const before = again();
      expect(finish(at, before, 'won').name).toBe('run-pick');
      expect(runHome(undefined, again())).toEqual({ name: 'run-pick', params: at });
      expect(offerOf(runAt('run-pick', at, again())!)).toEqual(offerOf(at));
      const to = takeOne(at, null, before);
      expect(runHome(undefined, again())).toEqual(to);
      expect(runAt('run-round', to.params as RunAt, again())).toEqual(runAt('run-round', to.params as RunAt, before));
      at = to.params as RunAt;
    }
  });
  test('a win and "Take one" are one write, and so are the end of a run and its best round', () => {
    for (const result of ['won', 'lost', 'draw'] as const) {
      const b = storage(), s = createStore(b), at = deal(s, 2), write = vi.spyOn(b, 'setItem');
      const to = finish(at, s, result);
      expect(write).toHaveBeenCalledTimes(1);
      const { run } = JSON.parse(b.m.get(KEY)!);
      if (result === 'won') expect([run.current.game, run.best]).toEqual([null, 0]);
      else expect(run).toEqual({ current: { v: 1, end: to.params }, best: 1 });
    }
  });
  test('the match says when the round ends, and where to go', async () => {
    const s = memory(), at = deal(s, 2);
    const { match, seen, pass } = table(at, s);
    for (let i = 0; i < 300 && !match.game.end; i++) {
      const all = allMoves(match.game.board, true) as Move[];
      match.play(...all[(i * 7) % all.length]!);
      await pass();
    }
    const end = seen.at(-1)!;
    expect(end.game.end).not.toBeNull();
    expect(end.result).toMatchObject({ name: end.game.end!.result === 'won' ? 'run-pick' : 'run-end', params: { round: 1 } });
    expect(seen.slice(0, -1).every((x) => x.result === null)).toBe(true);
    expect(runAt('run-board', at, s)).toBeNull();
  });
  test('the site still works when storage is blocked', () => {
    const no = () => { throw new Error('SecurityError'); }, s = createStore({ getItem: no, setItem: no }), at = deal(s, 4);
    const { match } = table(at, s);
    match.play(...first(match.game));
    expect(runAt('run-board', at, s)!.game).toEqual(match.game);
    const to = takeOne(finish(at, s, 'won').params as RunAt, null, s);
    expect(runHome(undefined, s)).toEqual(to);
  });
  test('a damaged save counts as no run', () => {
    const s = memory(), at = deal(s, 6), { match } = table(at, s);
    match.play(...first(match.game));
    const one = structuredClone(s.get().run.current) as Record<string, any>, t = memory(), next = takeOne(won(t, 'rnnnn'), null, t).params as RunAt;
    const five = structuredClone(t.get().run.current) as Record<string, any>, pick = { ...five, round: 4, double: false, game: null };
    const start = one.game.start as string, moved = (x: string) => ({ ...one, game: { ...one.game, line: [], moves: 0, start: x } });
    const bad: unknown[] = [undefined, 7, 'x', [], {}, { ...one, v: 2 }, { ...one, seed: -1 }, { ...one, seed: 1.5 }, { ...one, seed: 2 ** 32 }, { ...one, round: 0 }, { ...one, round: 2 }, { ...one, round: '1' },
      { ...one, look: null }, { ...one, look: { paletteIndex: 99, flip: true } }, { ...one, look: { paletteIndex: 1 } }, { ...one, look: { paletteIndex: 'length', flip: true } }, { ...one, score: 1 }, { ...one, double: true }, { ...one, double: 'no' },
      { ...one, army: one.army.slice(1) }, { ...one, army: 5 }, { ...one, army: '' }, { ...one, lost: 'p' }, { ...one, lost: null }, { ...one, game: undefined }, { ...one, game: 5 }, { ...one, game: { ...one.game, undo: true } },
      { ...one, game: { ...one.game, line: [0] } }, { ...one, game: { ...one.game, moves: 3 } }, moved(start.slice(0, 20) + 'p' + start.slice(21)), moved(start.replace('.', 'Q')), moved(start.slice(0, 48) + start.slice(48).replace('K', 'x').replace(/[QRBNP]/, 'K').replace('x', 'P')),
      { ...five, score: 9 }, { ...five, score: 20 }, { ...five, army: 'nnnnr' }, { ...five, game: { ...five.game, start: five.game.start.replace('.NNRKNN.', 'N.NRKNN.') } },
      { ...pick, army: '' }, { ...pick, army: 'nr' }, { ...pick, army: 'k' }, { ...pick, double: true }, { ...pick, score: 9 }, { ...pick, round: 1e9 }];
    for (const current of bad) {
      const u = memory();
      u.update((d) => { d.run.current = current; });
      for (const [name, p] of [['run-start', at], ['run-board', at], ['run-round', next], ['run-pick', { seed: 32, round: 4 }]] as const) expect(runAt(name, p, u), JSON.stringify(current)).toBeNull();
      expect(runHome(undefined, u, 8)).toEqual({ name: 'run-start', params: { seed: 8, round: 1 } });
      expect(runAt('run-start', { seed: 8, round: 1 }, u)).not.toBeNull();
    }
    for (const [good, name] of [[one, 'run-start'], [five, 'run-round'], [pick, 'run-pick']] as const) {
      const u = memory();
      u.update((d) => { d.run.current = good; });
      expect(runHome(undefined, u).name).toBe(name);
    }
  });
  test('a choice or a move for a stage or round that is over changes nothing', async () => {
    const s = memory(), at = deal(s, 9), board1 = table(at, s), late = table(at, s);
    late.match.play(...first(late.match.game)); // its reply is still on its way when the round is won elsewhere
    expect(takeOne(at, null, s)).toEqual({ name: 'run-start', params: at }); // not won yet
    expect(finish(at, s, 'won').name).toBe('run-pick');
    const same = (does: () => void) => { const before = structuredClone(s.get()); does(); expect(s.get()).toEqual(before); };
    same(() => expect(board1.match.play(...first(board1.match.game))).toBe(false));
    expect(board1.seen).toEqual([]);
    const before = structuredClone(s.get());
    await late.pass();
    expect(late.seen.map((x) => x.kind)).toEqual(['move']);
    expect(s.get()).toEqual(before);
    for (const name of ['run-start', 'run-round', 'run-board'] as const) expect(runAt(name, at, s)).toBeNull();
    expect(runHome(at, s)).toEqual({ name: 'run-pick', params: at });
    const missing = (['n', 'b', 'r', 'q'] as const).find((p) => !offerOf(at).includes(p))!;
    same(() => expect(takeOne(at, missing, s).name).toBe('run-pick')); // not offered
    const two = takeOne(at, offerOf(at)[0]!, s);
    expect(two).toEqual({ name: 'run-round', params: { seed: 9, round: 2 } });
    same(() => expect(takeOne(at, offerOf(at)[1]!, s)).toEqual(two)); // Back, or a second tap
    same(() => expect(takeOne(at, null, s)).toEqual(two));
    same(() => expect(board1.match.play(...first(board1.match.game))).toBe(false));
    expect(() => table(at, s)).toThrow();
    const end = finish(two.params as RunAt, s, 'lost');
    same(() => expect(board1.match.play(...first(board1.match.game))).toBe(false));
    same(() => expect(runAt('run-pick', at, s)).toBeNull());
    runEndShown(end.params as RunEnd, s);
    expect(runHome(at, s, 10)).toEqual({ name: 'run-start', params: { seed: 10, round: 1 } });
  });
  test('"New run" on an old result never throws away a run in progress', () => {
    const s = memory(), at = deal(s, 1);
    expect(runHome(undefined, s, 2)).toEqual({ name: 'run-start', params: at });
    runEndShown(finish(at, s, 'lost').params as RunEnd, s);
    expect(runHome(undefined, s, 2)).toEqual({ name: 'run-start', params: { seed: 2, round: 1 } });
  });
  // e2e land-mate-playtest: Back or a reload between their mate and "Fell at five" must still show "Fell at five".
  test('a run lost on the board leads to its run end until that has shown, then a new run is dealt', () => {
    for (const result of ['lost', 'draw'] as const) {
      const b = storage(), s = createStore(b), at = deal(s, 3), to = finish(at, s, result);
      expect(to.name).toBe('run-end');
      const again = createStore(b); // as after a reload
      expect(runHome(undefined, again, 4)).toEqual(to); // the Run tab
      expect(runHome(at, again, 4)).toEqual(to); // the round's poster, after Back
      for (const name of ['run-start', 'run-board', 'run-pick'] as const) expect(runAt(name, at, again)).toBeNull();
      expect(resignRun(at, again)).toBeNull();
      runEndShown({ ...(to.params as RunEnd), round: 9 }, again); // another result: changes nothing
      expect(runHome(undefined, again, 4)).toEqual(to);
      runEndShown(structuredClone(to.params as RunEnd), again); // as it comes back from history
      expect(again.get().run).toEqual({ current: null, best: 1 });
      expect(runHome(undefined, again, 4)).toEqual({ name: 'run-start', params: { seed: 4, round: 1 } });
    }
  });
  test('a damaged ended run counts as none', () => {
    const s = memory(), to = finish(deal(s, 3), s, 'lost'), end = to.params as RunEnd;
    for (const bad of [{ ...end, round: 0 }, { ...end, best: 0 }, { ...end, look: { paletteIndex: 99, flip: true } }, { ...end, piece: 'x' }, { ...end, left: { piece: 'k', n: 1 } }, { ...end, moves: -1 }, null, 5]) {
      const u = memory();
      u.update((d) => { d.run.current = { v: 1, end: bad }; });
      expect(runHome(undefined, u, 8), JSON.stringify(bad)).toEqual({ name: 'run-start', params: { seed: 8, round: 1 } });
    }
  });
});

describe('words', () => {
  const run = (over: Partial<Run> = {}): Run => ({ ...runAt('run-round', SAMPLES['run-round'])!, ...over });
  const end = (over: Partial<RunEnd> = {}) => endView({ ...SAMPLES['run-end'], ...over });

  test('posters, as in the pictures', () => {
    const one = roundView(runAt('run-start', SAMPLES['run-start'])!);
    expect(one).toMatchObject({ lines: ['Round', 'one'], main: 'Start the run', piece: 'n', n: 9, lost: [], style: { palette: { name: 'Vermilion' }, flip: false, low: false } });
    expect([points(one.board), sorted(one.board.slice(0, 16).join('')), sorted(one.board.slice(48).join(''))]).toEqual([{ you: 41, them: 20 }, sorted('kbnnppppppppppp'), sorted('KRBBNNNNNNNNNPPP')]);
    const five = roundView(run());
    expect(five).toMatchObject({ lines: ['Four', 'left'], left: 'The Run', right: 'Round five', main: 'Play round five', piece: 'n', n: 4, lost: [...'bbnnnnnppp'] });
    expect([points(five.board), sorted(five.board.slice(0, 16).join('')), sorted(five.board.slice(48).join(''))]).toEqual([{ you: 17, them: 36 }, sorted('kqrrbbnpppppppp'), sorted('KRNNNN')]);
    expect(roundView(run({ double: true })).right).toBe('Round five, double');
    expect(roundView(run({ round: 16 }))).toMatchObject({ right: 'Round 16', main: 'Play round 16' });
    expect(roundView(run({ army: 'q' })).lines).toEqual(['One', 'left']);
  });
  test('living and lost pieces take 16 places at most: the strongest lost ones, strongest first', () => {
    expect(roundView(run({ army: 'qrbbnnnnpppp', lost: 'pnpqr' })).lost).toEqual(['q', 'r', 'n']);
    expect(roundView(run({ army: 'q'.repeat(15), lost: 'ppp' })).lost).toEqual([]);
  });
  test('Take one, as in the picture', () => {
    expect(pickView(runAt('run-pick', SAMPLES['run-pick'])!)).toMatchObject({
      lines: ['Take', 'one'], left: 'The Run', right: 'Round four won', note: 'It joins your four knights for round five.', none: 'Take none, score double',
      offers: [{ piece: 'r', name: 'Rook' }, { piece: 'b', name: 'Bishop' }, { piece: 'q', name: 'Queen' }],
    });
  });
  test('the note of Take one reads correctly for one and for many', () => {
    const note = (army: string, round = 4) => pickView(run({ army, round, game: null })).note;
    expect(note('nnnnp')).toBe('It joins your four knights for round five.');
    expect(note('qpp', 1)).toBe('It joins your queen for round two.');
    expect(note('pp', 15)).toBe('It joins your two pawns for round 16.');
    expect(note('qrrrrrrrrrrrrpp')).toBe('It takes a pawn’s place for round five.');
    expect(note('qrrrrrrrrrrrrrp')).toBe('It takes your pawn’s place for round five.');
    expect(note('rrrrrrrrrrrrbnn')).toBe('It takes a knight’s place for round five.');
  });
  test('the board, as in the picture', () => {
    const at = SAMPLES['run-board'], r = runAt('run-board', at)!, m = createMatch(at, { on() {}, opponent: { ask: async () => null, close() {} } });
    expect(m.game.board.map((p) => p ?? '.').join('')).toBe('rnbqkb.r' + 'pppppppp' + '.'.repeat(40) + '.NNRKNN.');
    expect(targets(m.game, m.selected!).sort()).toEqual([40, 42, 51]);
    expect(runBoardView(m.game, m.selected, r)).toEqual({ lines: ['Knight', 'to move'], note: ['Round five', '17 to 36'], art: { piece: 'n', fill: '#ffd3de' } });
    expect(runBoardView(m.game, null, r)).toMatchObject({ lines: ['Your', 'move'], art: { piece: 'n' } });
    const mine = play(m.game, 57, 42), theirs = answer(mine, ticket(mine), [8, 16]);
    expect(runBoardView(mine, null, r).lines).toEqual(['Their', 'turn']);
    expect(runBoardView(theirs, null, r).art).toEqual({ piece: 'p', fill: '#2a0a12' });
    expect(runBoardView(theirs, null, { ...r, look: { ...r.look, paletteIndex: 5 } }).art.fill).toBe('#ff5a36'); // Black
  });
  test('the end, as in the picture', () => {
    expect(end()).toMatchObject({
      lines: ['Fell at', 'seven'], left: 'The Run', right: 'Best: nine', note: ['Score 26. A rook finished it, with two knights still standing.'],
      style: { palette: { bg: '#2a0a12', ink: '#ffffff', btn: '#ff5a36' }, low: true }, art: { piece: 'r', fill: '#ff5a36', king: '#ffffff' }, draw: null, main: 'New run', second: 'Share',
    });
  });
  test('the note of the end reads correctly for one, for many, for none, for a draw and after round fifteen', () => {
    const note = (over: Partial<RunEnd>) => end(over).note[0];
    expect(note({ left: { piece: 'q', n: 1 } })).toBe('Score 26. A rook finished it, with one queen still standing.');
    expect(note({ left: null, piece: 'k', score: 0 })).toBe('Score 0. The king finished it, with only your king standing.');
    expect(note({ piece: null })).toBe('Score 26. A draw ended it, with two knights still standing.');
    expect(note({ piece: null, left: null })).toBe('Score 26. A draw ended it, with only your king standing.');
    expect(end({ round: 16, best: 16, score: 142 })).toMatchObject({ lines: ['Got', 'there'], right: 'Best: 16', note: ['Round 16, score 142.', 'A rook finished it.'] });
    expect(end({ round: 16, piece: null, score: 142 }).note).toEqual(['Round 16, score 142.', 'A draw ended it.']);
  });
  test('a draw has the two kings’ colours and the number of moves, and no mating piece', () => {
    const v = end({ piece: null, moves: 40 });
    expect(v.art).toBeNull();
    expect(v.draw).toEqual(['#ffffff', '#ff5a36', 40]);
  });
  test('who still stands is the featured piece among the survivors', () => {
    const s = memory(), at = deal(s, 1);
    expect(finish(at, s, 'lost', board('k' + '.'.repeat(47) + 'NN.R.PPP' + '....K...'))).toMatchObject({ params: { left: { piece: 'n', n: 2 }, piece: 'q' } });
    const t = memory();
    expect(finish(deal(t, 1), t, 'draw', board('k' + '.'.repeat(59) + 'K...'))).toMatchObject({ params: { left: null, piece: null } });
  });
  test('every headline has been measured', () => {
    for (let round = 1; round <= 40; round++) expect(MEASURED).toContain(end({ round }).lines.join('|'));
    for (let n = 1; n <= 15; n++) expect(MEASURED).toContain(roundView(run({ army: 'q'.repeat(n) })).lines.join('|'));
    expect(MEASURED).toContain('Take|one');
    expect(MEASURED).toContain('Round|one');
  });
  test('the shared card', () => {
    const href = 'https://motleychess.github.io/?screen=run-end', v = end();
    expect(runCard(v, href)).toEqual({
      lines: ['Fell at', 'seven'], art: { kind: 'run', palette: v.style.palette, art: v.art, draw: null },
      foot: { left: 'The Run. Score 26.', right: 'Best: nine', below: 'Motley Chess, motleychess.github.io' },
      text: 'Motley Chess, The Run: fell at round seven. Score 26.', url: 'https://motleychess.github.io/', file: 'motley-chess-round-seven.png',
    });
    expect(runCard(end({ round: 16, best: 16, score: 142 }), href)).toMatchObject({ lines: ['Got', 'there'], foot: { left: 'The Run, round 16. Score 142.' }, text: 'Motley Chess, The Run: fell at round 16. Score 142.', file: 'motley-chess-round-16.png' });
  });
  test('samples are played like any run, in memory, and never touch saved progress', async () => {
    const s = memory(), before = structuredClone(s.get()), start = SAMPLES['run-start'];
    const m = createMatch(boardRoute(start).params as RunAt, { on() {}, store: s, opponent: { ask: async () => null, close() {} } });
    m.play(...(allMoves(m.game.board, true)[0] as Move));
    expect(roundView(runAt('run-start', start, s)!).main).toBe('Carry on');
    const to = takeOne(SAMPLES['run-pick'], 'r', s);
    expect(to).toEqual({ name: 'run-round', params: { seed: 32, round: 5, sample: true } });
    expect(roundView(runAt('run-round', to.params as RunAt, s)!)).toMatchObject({ lines: ['Four', 'left'], right: 'Round five' });
    expect(finish(to.params as RunAt, s, 'lost')).toMatchObject({ params: { round: 5, best: 9 } });
    expect(runHome(to.params as RunAt, s)).toEqual({ name: 'run-pick', params: SAMPLES['run-pick'] }); // it starts again
    expect(s.get()).toEqual(before);
    for (const p of Object.values(SAMPLES)) expect(structuredClone(p)).toEqual(p); // history can hold them
  });
  test('the run’s own colours and direction, in every set', () => {
    for (let paletteIndex = 0; paletteIndex < PALETTES.length; paletteIndex++) for (const art of LOOKS) {
      expect(roundView(run({ look: { paletteIndex, flip: true, low: false, art } })).style).toEqual({ palette: PALETTES[paletteIndex], flip: true, low: false, look: art, tiles: art === 'tiles' });
    }
  });
  test('"The Run may now use every look": one look and one set last the whole run, and are saved with it', () => {
    const arts = new Map<string, number>(), sets = new Set<number>();
    for (let seed = 0; seed < 240; seed++) {
      const s = memory(), at = deal(s, seed), one = runAt('run-start', at, s)!, { look } = one;
      // The look of a reroll of the same seed, by the day rule.
      expect(look.art).toBe(freshDeal(seed).look.art);
      expect((s.get().run.current as { look: object }).look).toEqual(look);
      arts.set(look.art!, (arts.get(look.art!) ?? 0) + 1);
      sets.add(look.paletteIndex);
      if (seed < 4) {
        finish(at, s, 'won');
        const to = takeOne(at, null, s), next = runAt('run-round', to.params as RunAt, s)!;
        expect(next.round).toBe(2);
        expect(next.look).toEqual(look);
      }
    }
    expect([...arts.keys()].sort()).toEqual([...LOOKS].sort());
    for (const n of arts.values()) expect(n).toBeGreaterThan(240 / 6 / 2);
    expect(sets.size).toBe(PALETTES.length);
  });
  test('an old saved run, from before there were looks, still loads, with stripes (tiles for rooks, as the kit draws them)', () => {
    const s = memory(), at = deal(s, 7), was = runAt('run-start', at, s)!;
    s.update((d) => { const r = d.run.current as { look: { art?: string } }; delete r.look.art; });
    const old = runAt('run-start', at, s)!;
    expect(old).toEqual({ ...was, look: { ...was.look, art: 'stripes' } });
    expect(roundView(old).style).toMatchObject({ look: 'stripes', tiles: false });
    expect(lookOf('r', roundView(old).style)).toBe('tiles');
    s.update((d) => { const r = d.run.current as { look: object }; r.look = { ...r.look, tiles: true }; }); // nothing the site ever saved
    expect(runAt('run-start', at, s)!.look.art).toBe('stripes');
    s.update((d) => { const r = d.run.current as { look: object }; r.look = { ...r.look, art: 'mosaic' }; });
    expect(runAt('run-start', at, s)!.look.art).toBe('stripes');
  });
});
