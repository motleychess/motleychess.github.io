import { afterEach, describe, expect, test, vi } from 'vitest';
import { allMoves, apply, inCheck, isWhite, parse, points as pointsOf } from '../kit/src/chess.js';
import { decodeDeal, encodeDeal } from '../kit/src/link.js';
import { dealOfTheDay, headline, rng } from '../kit/src/poster.js';
import headlines from '../kit/data/headlines.json';
import { FIRST_DAY } from '../src/game/daily';
import type { Cell, Move } from '../src/game/puzzle';
import { choose, OPPONENT_VERSION } from '../src/opponent/opponent';
import {
  answer, canSend, canUndo, checkOn, lastMove, lastPiece, multiplier, newGame, play, points, reroll, restore, save, startBoard, targets, ticket, undo,
  type Game,
} from '../src/game/game';

const sq = (name: string) => 'abcdefgh'.indexOf(name[0]!) + 8 * (8 - +name[1]!);
// A board from "Ke1 Pa2 ke8": capitals are the player's.
const place = (pieces: string): Cell[] => {
  const b: Cell[] = Array(64).fill(null);
  for (const p of pieces.split(' ')) b[sq(p.slice(1))] = p[0]!;
  return b;
};
const game = (pieces: string, opts?: { undo?: boolean }) => newGame(place(pieces), opts);
// Plays "e2e4" for whoever is to move, and insists that it was accepted.
const move = (g: Game, ...list: string[]): Game => list.reduce((at, m) => {
  const from = sq(m), to = sq(m.slice(2)), next = at.turn === 'you' ? play(at, from, to) : answer(at, ticket(at), [from, to]);
  if (next === at) throw new Error(m + ' was refused');
  return next;
}, g);
const respond = (g: Game) => answer(g, ticket(g), choose(g.board));
const deal = (day = FIRST_DAY) => dealOfTheDay(day).board as Cell[];
const json = (g: Game) => JSON.parse(JSON.stringify(save(g)));

describe('turns', () => {
  test('"The player is always white, at the bottom, and moves first"', () => {
    const g = newGame(deal());
    expect(g).toMatchObject({ turn: 'you', moves: 0, end: null });
    expect(targets(g, 0)).toEqual([]); // theirs
    expect(targets(g, 30)).toEqual([]); // empty
    const next = play(g, ...(allMoves(g.board, true)[0] as Move));
    expect(next.turn).toBe('them');
    for (let i = 0; i < 64; i++) expect(targets(next, i)).toEqual([]);
  });
  test('an illegal move changes nothing, and no game changes in place', () => {
    const g = game('Ke1 Pe2 ke8'), before = structuredClone(g);
    for (const m of [[52, 28], [60, 52], [4, 12], [52, 99], [-1, 0]]) expect(play(g, m[0]!, m[1]!)).toBe(g);
    move(g, 'e2e4', 'e8e7');
    expect(g).toEqual(before);
  });
  test('"A two-square first move is allowed only from the second row"', () => {
    const g = game('Ke1 Pa1 Pc2 ke8');
    expect(targets(g, sq('a1'))).toEqual([sq('a2')]);
    expect(targets(g, sq('c2'))).toEqual([sq('c3'), sq('c4')]);
    expect(targets(move(g, 'a1a2', 'e8e7'), sq('a2'))).toEqual([sq('a3'), sq('a4')]);
  });
  test('"Castling, en passant: not in the game"', () => {
    expect(targets(game('Ke1 Rh1 Ra1 ke8'), sq('e1'))).not.toContain(sq('g1'));
    const g = move(game('Ke1 Pe5 pd7 ke8'), 'e1e2', 'd7d5');
    expect(targets(g, sq('e5'))).toEqual([sq('e6')]);
  });
  test('"Promotion: always to a queen", for both sides', () => {
    const g = move(game('Kc1 Ph7 ka7 pf2'), 'h7h8');
    expect(g.board[sq('h8')]).toBe('Q');
    expect(lastPiece(g)).toBe('q');
    expect(move(g, 'f2f1').board[sq('f1')]).toBe('q');
  });
  test('a board that cannot be played is refused', () => {
    for (const b of [place('Ke1'), place('Ke1 Kd1 ke8'), place('Ke1 Re2 ke8'), deal().slice(1)]) expect(() => newGame(b)).toThrow();
  });
});

describe('replies from the worker', () => {
  test('a repeated reply is ignored', () => {
    const g = play(newGame(deal()), ...(allMoves(deal(), true)[0] as Move)), t = ticket(g), r = choose(g.board);
    const after = answer(g, t, r);
    expect(after).not.toBe(g);
    expect(answer(after, t, r)).toBe(after);
  });
  test('a late reply is ignored after undo, even when the same move is played again', () => {
    const g = move(game('Ke1 Pe2 ke8'), 'e2e4'), t = ticket(g), back = undo(g), again = move(back, 'e2e4');
    expect(answer(back, t, [sq('e8'), sq('e7')])).toBe(back);
    expect(answer(again, t, [sq('e8'), sq('e7')])).toBe(again);
  });
  test('a reply from an earlier game is ignored', () => {
    const old = move(game('Ke1 Pe2 ke8'), 'e2e4'), now = move(game('Ke1 Pe2 ke8'), 'e2e3');
    expect(answer(now, ticket(old), [sq('e8'), sq('e7')])).toBe(now);
  });
  test('a missing or illegal reply is ignored', () => {
    const g = move(game('Ke1 Pe2 ke8'), 'e2e4');
    for (const m of [null, [sq('e8'), sq('e6')], [sq('e4'), sq('e5')], [sq('a1'), sq('a2')]] as (Move | null)[]) expect(answer(g, ticket(g), m)).toBe(g);
    expect(answer(g, null, [sq('e8'), sq('e7')])).toBe(g);
  });
});

describe('"Undoing does not refund the move count"', () => {
  test('undo takes back the last move and its reply, and replaying adds to the count', () => {
    const g0 = game('Ke1 Pe2 ke8'), g1 = move(g0, 'e2e4', 'e8e7'), back = undo(g1);
    expect(back).toEqual({ ...g0, moves: 1 });
    expect(move(back, 'e2e3').moves).toBe(2);
  });
  test('undo while waiting takes back only the unanswered move', () => {
    const g1 = move(game('Ke1 Pe2 ke8'), 'e2e4', 'e8e7'), waiting = move(g1, 'e4e5');
    expect(undo(waiting)).toEqual({ ...g1, moves: 2 });
  });
  test('undo repeats to the start, then does nothing', () => {
    const g0 = game('Ke1 Pe2 ke8');
    let g = move(g0, 'e2e4', 'e8e7', 'e4e5', 'e7e8', 'e1e2');
    g = undo(undo(undo(g)));
    expect(g).toEqual({ ...g0, moves: 3 });
    expect(canUndo(g)).toBe(false);
    expect(undo(g)).toBe(g);
  });
  test('"Undo is off when answering a dare"', () => {
    const g = move(game('Ke1 Pe2 ke8', { undo: false }), 'e2e4', 'e8e7');
    expect(canUndo(g)).toBe(false);
    expect(undo(g)).toBe(g);
    expect(canUndo(restore(json(g))!)).toBe(false);
  });
});

describe('endings', () => {
  test('"Win: checkmate", with the mating piece', () => {
    const g = move(game('Kg6 Ra1 kh8'), 'a1a8');
    expect(g.end).toEqual({ result: 'won', reason: 'mate', piece: 'r' });
    expect(checkOn(g)).toBe('them');
    expect(ticket(g)).toBeNull();
    expect(canUndo(g)).toBe(false);
  });
  test('a pawn that promotes and mates counts as a queen', () => {
    expect(move(game('Kg6 Pa7 kh8'), 'a7a8').end).toEqual({ result: 'won', reason: 'mate', piece: 'q' });
  });
  test('"Lost to a pawn"', () => {
    const g = move(game('Ka1 Pa2 Nb1 Ph2 kc2 pb3'), 'h2h3', 'b3b2');
    expect(g.end).toEqual({ result: 'lost', reason: 'mate', piece: 'p' });
    expect(checkOn(g)).toBe('you');
    for (let i = 0; i < 64; i++) expect(targets(g, i)).toEqual([]);
  });
  test('"Draw: no legal move while not in check", for either side', () => {
    const draw = { result: 'draw', reason: 'stalemate', piece: null };
    expect(move(game('Kf7 Qg1 kh8'), 'g1g6').end).toEqual(draw);
    expect(move(game('Kh2 kf2 qa3'), 'h2h1', 'a3g3').end).toEqual(draw);
  });
  test('check on the player is reported while the game goes on', () => {
    const g = move(game('Ke1 Pa2 ke8 rh8'), 'a2a3', 'h8h1');
    expect(checkOn(g)).toBe('you');
    expect(g.end).toBeNull();
    expect(targets(g, sq('a3'))).toEqual([]);
  });
});

// The white rook walks 30 squares and back while the black king steps between h8 and g8, so nothing repeats three times.
const SNAKE = ['a1', 'b1', 'c1', 'd1', 'e1', 'e2', 'd2', 'c2', 'b2', 'a2', 'a3', 'b3', 'c3', 'd3', 'e3', 'e4', 'd4', 'c4', 'b4', 'a4', 'a5', 'b5', 'c5', 'd5', 'e5', 'e6', 'd6', 'c6', 'b6', 'a6'];
const path = [...SNAKE, ...SNAKE.slice(0, -1).reverse()];
function walk(g: Game, plies: number): Game {
  let k = 'h8', step = 0;
  for (let i = 0; i < plies; i++) {
    if (g.turn === 'you') g = move(g, path[step]! + path[++step]!);
    else { const to = k === 'h8' ? 'g8' : 'h8'; g = move(g, k + to); k = to; }
  }
  return g;
}

describe('"a draw after 50 moves each without a capture or pawn move"', () => {
  test('it comes on the hundredth quiet move and not before', () => {
    const g = walk(game('Kg6 Ra1 kh8'), 99);
    expect(g.end).toBeNull();
    const last = walk(game('Kg6 Ra1 kh8'), 100);
    expect(last.end).toEqual({ result: 'draw', reason: 'fifty', piece: null });
    expect(last.moves).toBe(50);
  });
  test('a pawn move and a capture each start the count again', () => {
    const pawn = move(walk(game('Kg6 Ra1 Ph2 kh8'), 20), 'h2h3');
    expect(pawn.line.at(-1)!.quiet).toBe(0);
    const capture = move(game('Kg6 Ra1 kh8 nb1'), 'a1a2', 'b1c3', 'a2a3', 'h8g8', 'a3c3');
    expect(capture.line.map((p) => p.quiet)).toEqual([1, 2, 3, 4, 0]);
  });
  test('checkmate on the hundredth move wins: it comes before the draw', () => {
    const start = move(game('Kg6 Ra1 Ph2 kh8'), 'h2h3', 'h8g8');
    // 1 quiet move so far; the black king is on g8, so it steps to h8 first.
    let g = start, k = 'g8', step = 0;
    while (g.line.at(-1)!.quiet < 99) {
      if (g.turn === 'you') g = move(g, path[step]! + path[++step]!);
      else { const to = k === 'h8' ? 'g8' : 'h8'; g = move(g, k + to); k = to; }
    }
    expect(g).toMatchObject({ turn: 'you', end: null });
    const at = path[step]!;
    expect(move(g, at + at[0] + '8').end).toEqual({ result: 'won', reason: 'mate', piece: 'r' });
    expect(move(g, at + path[step + 1]!).end?.reason).toBe('fifty');
  });
  test('undo and saving keep the count exactly', () => {
    const g = walk(game('Kg6 Ra1 kh8'), 98), back = undo(g);
    expect(back.line.at(-1)!.quiet).toBe(96);
    const again = move(restore(json(back))!, path[48]! + path[49]!);
    expect(again.line.at(-1)!.quiet).toBe(97);
  });
});

describe('"and on threefold repetition"', () => {
  const round = ['a1a2', 'h8g8', 'a2a1', 'g8h8'];
  test('the starting position counts as the first time', () => {
    const g = move(game('Kg6 Ra1 kh8'), ...round, ...round.slice(0, 3));
    expect(g.end).toBeNull();
    expect(move(g, 'g8h8').end).toEqual({ result: 'draw', reason: 'repetition', piece: null });
  });
  test('the same board with the other side to move is a different position', () => {
    // White takes three moves to come back and black two, so the first board returns with black to move.
    const other = move(game('Kg6 Ra1 kh8'), 'a1b1', 'h8g8', 'b1c1', 'g8h8', 'c1a1');
    expect(other.board).toEqual(place('Kg6 Ra1 kh8'));
    const round2 = ['h8g8', 'a1a2', 'g8h8', 'a2a1'];
    const thirdBoard = move(other, ...round2);
    expect(thirdBoard.board).toEqual(other.board);
    expect(thirdBoard.end).toBeNull();
    expect(move(thirdBoard, ...round2).end?.reason).toBe('repetition');
  });
  test('undone positions are forgotten', () => {
    let g = move(game('Kg6 Ra1 kh8'), ...round);
    for (let i = 0; i < 4; i++) g = undo(move(g, 'a1a2', 'h8g8'));
    g = move(g, ...round.slice(0, 3));
    expect(g.end).toBeNull();
    expect(move(g, 'g8h8').end?.reason).toBe('repetition');
  });
});

describe('what the screens show', () => {
  test('"53 against 31 is 0.6×; 25 against 57 is 2.3×"', () => {
    const b = (you: string, them: string) => { const x: Cell[] = Array(64).fill(null); [...them].forEach((p, i) => (x[i] = p)); [...you].forEach((p, i) => (x[48 + i] = p)); return x; };
    expect(multiplier(b('QQQQQRNK', 'qqqbpk'))).toBe('0.6'); // 53 and 31
    expect(multiplier(b('QQRPPK', 'qqqqqqnk'))).toBe('2.3'); // 25 and 57
    expect(multiplier(b('QK', 'qk'))).toBe('1.0');
    expect(multiplier(b('QQPPK', 'qqrk'))).toBe('1.2'); // 23 / 20 = 1.15 exactly, a half
  });
  test('points follow the board, and the multiplier stays with the start', () => {
    const g0 = newGame(place('Ke1 Qa1 ra8 ke8 pb7')), g = move(g0, 'a1a8');
    expect(points(g0.board)).toEqual({ you: 9, them: 6 });
    expect(points(g.board)).toEqual({ you: 9, them: 1 });
    expect(multiplier(startBoard(g))).toBe('0.7');
  });
  test('the last move is there for the rings', () => {
    const g = game('Ke1 Pe2 ke8');
    expect(lastMove(g)).toBeNull();
    expect(lastPiece(g)).toBeNull();
    expect(lastMove(move(g, 'e2e4'))).toEqual([sq('e2'), sq('e4')]);
    expect(lastMove(undo(move(g, 'e2e4', 'e8e7', 'e1f1')))).toEqual([sq('e8'), sq('e7')]);
  });
});

describe('saving', () => {
  test('undone moves still count after a restore, and undo still works', () => {
    const g = undo(move(game('Ke1 Pe2 ke8'), 'e2e4', 'e8e7', 'e4e5', 'e7e8')), r = restore(json(g))!;
    expect(r).toEqual(g);
    expect(r.moves).toBe(2);
    expect(undo(r)).toEqual(undo(g));
  });
  test('a game waiting for a reply, and a finished one, come back as they were', () => {
    const waiting = move(game('Ke1 Pe2 ke8'), 'e2e4'), won = move(game('Kg6 Ra1 kh8'), 'a1a8');
    expect(restore(json(waiting))).toEqual(waiting);
    expect(ticket(restore(json(waiting))!)).toBe(ticket(waiting));
    expect(restore(json(won))).toEqual(won);
  });
  test('anything damaged or inconsistent gives null and never throws', () => {
    const good = json(move(game('Ke1 Pe2 ke8'), 'e2e4', 'e8e7')), c = (a: string, b: string) => sq(a) * 64 + sq(b);
    expect(restore(good)).not.toBeNull();
    const bad: unknown[] = [null, undefined, 7, 'x', [], {},
      ...[{ v: 2 }, { opponent: 0 }, { opponent: -1 }, { opponent: 1.5 }, { opponent: '1' }, { opponent: null }, { opponent: OPPONENT_VERSION + 1 }, { opponent: undefined }, { start: null }, { start: good.start.slice(1) }, { start: good.start.replace('k', '.') },
        { start: good.start.replace('P', 'K') }, { start: good.start.replace('P', 'x') }, { undo: 1 }, { undo: undefined },
        { line: null }, { line: 'e2e4' }, { line: { length: 1 } }, { line: [null] }, { line: [1.5] }, { line: [-1] }, { line: [4096] }, { line: ['3364'] },
        { line: [c('e2', 'e5')] }, { line: [c('e8', 'e7')] }, { line: [c('e2', 'e4'), c('e4', 'e5')] },
        { moves: 0 }, { moves: -1 }, { moves: 1.5 }, { moves: '1' }, { moves: null }, { moves: 1e300 }, { undo: false, moves: 2 },
      ].map((x) => ({ ...good, ...x }))];
    for (const b of bad) expect(restore(b), JSON.stringify(b)).toBeNull();
  });
  test('a saved game cannot go on after it ended', () => {
    const won = json(move(game('Kg6 Ra1 kh8'), 'a1a8'));
    expect(restore({ ...won, line: [...won.line, sq('h8') * 64 + sq('g8')] })).toBeNull();
    const drawn = json(walk(game('Kg6 Ra1 kh8'), 100));
    expect(restore(drawn)!.end!.reason).toBe('fifty');
    expect(restore({ ...drawn, line: [...drawn.line, sq(path[50]!) * 64 + sq(path[51]!)], moves: 51 })).toBeNull();
  });
});

describe('a saved game from an older opponent version', () => {
  afterEach(() => { vi.doUnmock('../src/opponent/opponent'); vi.resetModules(); });
  test('it can be finished and sent, and is saved with the current version from then on', async () => {
    const old = json(move(game('Kg6 Ra1 kh8'), 'a1b1', 'h8g8'));
    vi.resetModules();
    vi.doMock('../src/opponent/opponent', () => ({ OPPONENT_VERSION: 3, choose }));
    const later = await import('../src/game/game');
    for (const opponent of [1, 2, 3]) {
      const g = later.restore({ ...old, opponent })!;
      expect(later.save(g)).toEqual({ ...old, opponent: 3 });
      const won = later.play(g, sq('b1'), sq('b8'));
      expect(won.end?.result).toBe('won');
      expect(later.canSend(won)).toBe(true);
    }
    expect(later.restore({ ...old, opponent: 4 })).toBeNull();
  });
});

describe('"Only wins can be sent"', () => {
  test('a win in up to 99 moves can be sent, and a longer one cannot', () => {
    const ready = json(game('Kg6 Ra1 kh8')), wonIn = (n: number) => move(restore({ ...ready, moves: n - 1 })!, 'a1a8');
    expect(wonIn(1).moves).toBe(1);
    expect([1, 99, 100].map((n) => canSend(wonIn(n)))).toEqual([true, true, false]);
  });
  test('a loss, a draw or an unfinished game cannot', () => {
    expect(canSend(move(game('Ka1 Pa2 Nb1 Ph2 kc2 pb3'), 'h2h3', 'b3b2'))).toBe(false);
    expect(canSend(move(game('Kf7 Qg1 kh8'), 'g1g6'))).toBe(false);
    expect(canSend(game('Kg6 Ra1 kh8'))).toBe(false);
  });
});

describe('Reroll gives a fresh random deal', () => {
  test('the same seed gives the same deal, and it is one that can be played and sent', () => {
    for (let s = 0; s < 150; s++) {
      const seed = Math.floor(rng(s)() * 2 ** 32), d = reroll(seed);
      expect(reroll(seed)).toEqual(d);
      expect(newGame(d.board).end).toBeNull();
      expect(Object.keys(headlines)).toContain(headline(d.piece, d.n).join('|'));
      const dare = { board: d.board, moves: 24, paletteIndex: 0, flip: false, low: false, tiles: s % 2 > 0, name: '' };
      expect(decodeDeal(encodeDeal(dare))).toEqual(dare);
    }
  }, 60_000);
});

// The player here takes whatever rng says, or plays the opponent's own rule from the other side of the board.
const swap = (p: Cell) => p && (isWhite(p) ? p.toLowerCase() : p.toUpperCase());
const flip = (b: Cell[]) => b.map((_, i) => swap(b[63 - i]!));
function pick(g: Game, r: () => number, clever: boolean): Move {
  const all = allMoves(g.board, true) as Move[];
  if (!clever || r() < 0.05) return all[Math.floor(r() * all.length)]!;
  const [f, t] = choose(flip(g.board))!;
  return [63 - f, 63 - t];
}

describe('whole games from the deals of the day', () => {
  const played = new Map<number, Game>();
  function playOut(day: number, clever: boolean, check: boolean): Game {
    const r = rng(day * 7 + 1), start = deal(day), seen = new Map<string, number>();
    let g = newGame(start), quiet = 0, moves = 0;
    const note = () => { const k = g.board.map((p) => p ?? '.').join('') + g.turn; seen.set(k, (seen.get(k) ?? 0) + 1); return seen.get(k)!; };
    note();
    while (!g.end) {
      const before = g, yours = g.turn === 'you', m = yours ? pick(g, r, clever) : choose(g.board)!;
      g = yours ? play(g, ...m) : answer(g, ticket(g), m);
      if (yours) moves++;
      if (!check) continue;
      quiet = before.board[m[1]] || before.board[m[0]]!.toLowerCase() === 'p' ? 0 : quiet + 1;
      const times = note(), stuck = allMoves(g.board, g.turn === 'you').length === 0, attacked = inCheck(g.board, g.turn === 'you');
      expect(g.board).toEqual(apply(before.board, ...m));
      expect(g.board.filter((p) => p === 'K' || p === 'k')).toHaveLength(2);
      expect(g).toMatchObject({ moves, turn: yours ? 'them' : 'you' });
      expect(inCheck(g.board, yours)).toBe(false); // nobody leaves their own king attacked
      expect(points(g.board)).toEqual({ you: pointsOf(g.board, true), them: pointsOf(g.board, false) });
      expect(g.end?.reason ?? null).toBe(stuck ? (attacked ? 'mate' : 'stalemate') : quiet >= 100 ? 'fifty' : times >= 3 ? 'repetition' : null);
      if (g.end) expect(g.end.result).toBe(g.end.reason !== 'mate' ? 'draw' : yours ? 'won' : 'lost');
      else expect(undo(g)).toEqual({ ...(yours ? before : undo({ ...before })), moves });
    }
    return g;
  }
  test.each(Array.from({ length: 14 }, (_, i) => [i]))('day %i keeps every rule to the end', (i) => {
    const g = playOut(FIRST_DAY + i * 9, i % 2 === 0, true);
    played.set(i, g);
    expect(restore(json(g))).toEqual(g);
  }, 60_000);
  test('those games ended in wins and in losses', () => {
    const results = new Set([...played.values()].map((g) => g.end!.result));
    expect(results).toContain('won');
    expect(results).toContain('lost');
  });
  test('"The opponent must always answer the same position with the same move": the same moves give the same game', () => {
    for (const i of [0, 1, 2, 3]) expect(playOut(FIRST_DAY + i * 9, i % 2 === 0, false)).toEqual(played.get(i));
  }, 60_000);
  test('closing the page after every move, and undoing on the way, changes nothing but the count', () => {
    for (const i of [0, 1]) {
      const full = played.get(i)!, r = rng(i);
      let g = newGame(parse(full.start) as Cell[]), wasted = 0;
      while (!g.end) {
        g = restore(json(g))!;
        if (g.turn === 'them') { g = respond(g); continue; }
        if (g.line.length && r() < 0.2) { // take one back and play it again
          const back = undo(g), m = full.line[back.line.length]!.move;
          wasted++;
          g = respond(restore(json(play(back, ...m)))!);
        }
        if (!g.end) g = play(g, ...full.line[g.line.length]!.move);
      }
      expect(wasted).toBeGreaterThan(0);
      expect(g).toEqual({ ...full, moves: full.moves + wasted });
    }
  }, 60_000);
});
